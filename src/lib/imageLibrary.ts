import { db } from "./firebase/client";
import { collection, getDocs, doc, setDoc, deleteDoc } from "firebase/firestore";

export interface ImageAsset {
  id: string;
  name: string; // tag e.g. "krishna", "rama", "vishnu", "temple", "gita", "bhakti-vaibhava"
  title: string;
  url: string;
  category: "Deity" | "Philosophy" | "Temple" | "Course";
  targetType?: "banner" | "question"; // banner (1200x675) or individual question (600x400)
}

// Zero hardcoded images: 100% database-driven from Firestore
export const DEFAULT_IMAGE_LIBRARY: ImageAsset[] = [];

const IDB_NAME = "sr_image_library_db";
const IDB_STORE = "images";

// In-memory cache so resolveImageUrlByTag works even when localStorage exceeds 5MB quota
let memoryImageCache: ImageAsset[] | null = null;
let imageLibraryHydrated = false;
const imageLibraryListeners = new Set<(list: ImageAsset[]) => void>();

function notifyImageLibraryListeners(list: ImageAsset[]) {
  imageLibraryListeners.forEach((cb) => {
    try {
      cb(list);
    } catch (e) {}
  });
}

export function isImageLibraryHydrated(): boolean {
  if (imageLibraryHydrated) return true;
  if (typeof window !== "undefined") {
    try {
      if (localStorage.getItem("sr_image_library") !== null) {
        return true;
      }
    } catch (e) {}
  }
  return false;
}

export function subscribeImageLibrary(cb: (list: ImageAsset[]) => void): () => void {
  imageLibraryListeners.add(cb);
  return () => {
    imageLibraryListeners.delete(cb);
  };
}

function saveImageListToLocalStorageSafely(list: ImageAsset[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem("sr_image_library", JSON.stringify(list));
  } catch (e) {
    // Ignore QuotaExceededError — IndexedDB + Firestore + memoryImageCache hold full library
  }
}

function openImageDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(IDB_STORE)) {
        idb.createObjectStore(IDB_STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB open error"));
  });
}

async function idbGetAllImages(): Promise<ImageAsset[]> {
  try {
    const idb = await openImageDb();
    return await new Promise((resolve) => {
      const tx = idb.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => {
        const res = Array.isArray(req.result) ? req.result : [];
        idb.close();
        resolve(res);
      };
      req.onerror = () => {
        idb.close();
        resolve([]);
      };
    });
  } catch (e) {
    return [];
  }
}

async function idbReplaceAllImages(list: ImageAsset[]): Promise<void> {
  try {
    const idb = await openImageDb();
    await new Promise<void>((resolve) => {
      const tx = idb.transaction(IDB_STORE, "readwrite");
      const store = tx.objectStore(IDB_STORE);
      store.clear();
      list.forEach((item) => store.put(item));
      tx.oncomplete = () => {
        idb.close();
        resolve();
      };
      tx.onerror = () => {
        idb.close();
        resolve();
      };
    });
  } catch (e) {}
}

export function getStoredImageLibrary(): ImageAsset[] {
  if (memoryImageCache && memoryImageCache.length > 0) {
    return memoryImageCache;
  }
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem("sr_image_library");
    if (raw !== null) {
      const parsed: ImageAsset[] = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryImageCache = parsed;
        return parsed;
      }
    }
    return [];
  } catch (e) {
    return [];
  }
}

export async function fetchImageLibraryFromFirestore(): Promise<ImageAsset[]> {
  try {
    // 1. Hydrate fast from IndexedDB first so thumbnails show immediately if cached locally
    const idbPreload = await idbGetAllImages();
    if (idbPreload.length > 0 && (!memoryImageCache || memoryImageCache.length === 0)) {
      memoryImageCache = idbPreload;
      imageLibraryHydrated = true;
      notifyImageLibraryListeners(idbPreload);
    }

    const snap = await getDocs(collection(db, "images"));
    const list: ImageAsset[] = [];
    snap.forEach((d) => {
      const data = d.data();
      list.push({ id: d.id, ...data } as ImageAsset);
    });

    // Also include any IndexedDB-cached items not yet synced to Firestore
    const idbList = idbPreload.length > 0 ? idbPreload : await idbGetAllImages();
    idbList.forEach((item) => {
      if (item?.id && !list.some((x) => x.id === item.id || x.name.toLowerCase() === item.name?.toLowerCase())) {
        list.push(item);
      }
    });

    memoryImageCache = list;
    imageLibraryHydrated = true;
    await idbReplaceAllImages(list);
    saveImageListToLocalStorageSafely(list);
    notifyImageLibraryListeners(list);
    return list;
  } catch (e) {
    console.warn("Could not fetch image library from Firestore:", e);
    const idbList = await idbGetAllImages();
    imageLibraryHydrated = true;
    if (idbList.length > 0) {
      memoryImageCache = idbList;
      notifyImageLibraryListeners(idbList);
      return idbList;
    }
    const local = getStoredImageLibrary();
    notifyImageLibraryListeners(local);
    return local;
  }
}

export async function saveImageToLibrary(
  asset: ImageAsset,
  currentAssetsOverride?: ImageAsset[]
): Promise<ImageAsset[]> {
  let current =
    currentAssetsOverride && currentAssetsOverride.length > 0
      ? currentAssetsOverride
      : getStoredImageLibrary();
  if (current.length === 0) {
    const idbList = await idbGetAllImages();
    if (idbList.length > 0) current = idbList;
  }

  const normalizedName = asset.name.trim().toLowerCase();
  const normalizedUrl = (asset.url || "").trim();

  // Match by id, same tag name, OR exact same image data/URL so renaming never leaves duplicate copies
  const matchedEntries = current.filter(
    (a) =>
      a.id === asset.id ||
      a.name.trim().toLowerCase() === normalizedName ||
      (normalizedUrl && (a.url || "").trim() === normalizedUrl)
  );

  // Preserve the existing primary ID when renaming an existing image
  const primaryId = matchedEntries[0]?.id || asset.id;
  const finalAsset: ImageAsset = {
    ...asset,
    id: primaryId,
    name: normalizedName,
    url: normalizedUrl,
  };

  const remaining = current.filter(
    (a) =>
      a.id !== asset.id &&
      a.id !== primaryId &&
      a.name.trim().toLowerCase() !== normalizedName &&
      !(normalizedUrl && (a.url || "").trim() === normalizedUrl)
  );

  const updated =
    matchedEntries.length > 0
      ? current
          .map((a) => (a.id === primaryId ? finalAsset : a))
          .filter(
            (a) =>
              a.id === primaryId ||
              (a.name.trim().toLowerCase() !== normalizedName &&
                !(normalizedUrl && (a.url || "").trim() === normalizedUrl))
          )
      : [finalAsset, ...remaining];

  memoryImageCache = updated;
  await idbReplaceAllImages(updated);
  saveImageListToLocalStorageSafely(updated);

  // Persist primary doc cleanly and delete any extra stale duplicate docs in Firestore
  await setDoc(doc(db, "images", finalAsset.id), finalAsset);
  const staleIds = matchedEntries
    .map((m) => m.id)
    .filter((id) => id && id !== finalAsset.id);
  if (asset.id && asset.id !== finalAsset.id && !staleIds.includes(asset.id)) {
    staleIds.push(asset.id);
  }
  if (staleIds.length > 0) {
    await Promise.allSettled(
      staleIds.map((staleId) => deleteDoc(doc(db, "images", staleId)))
    );
  }

  return updated;
}

export async function deleteImageFromLibrary(
  idOrName: string,
  currentAssetsOverride?: ImageAsset[]
): Promise<ImageAsset[]> {
  const target = idOrName.trim().toLowerCase();

  let current =
    currentAssetsOverride && currentAssetsOverride.length > 0
      ? currentAssetsOverride
      : getStoredImageLibrary();
  if (current.length === 0) {
    const idbList = await idbGetAllImages();
    if (idbList.length > 0) current = idbList;
  }

  const targetAsset = current.find(
    (a) => a.id === idOrName || a.name.toLowerCase() === target
  );
  const updated = current.filter(
    (a) => a.id !== idOrName && a.name.toLowerCase() !== target
  );

  memoryImageCache = updated;
  await idbReplaceAllImages(updated);
  saveImageListToLocalStorageSafely(updated);

  try {
    const docId = targetAsset?.id || idOrName;
    await deleteDoc(doc(db, "images", docId));
  } catch (e) {
    console.warn("Could not delete image from Firestore:", e);
  }

  return updated;
}

export function resolveImageUrlByTag(tagName?: string, fallbackUrl?: string): string {
  const DEFAULT_FALLBACK = "https://www.iskconpune.com/wp-content/uploads/2026/06/1-1024x683.png";
  const resolvedFallback = fallbackUrl !== undefined ? fallbackUrl : DEFAULT_FALLBACK;
  if (!tagName) return resolvedFallback;
  const clean = tagName.trim().toLowerCase();

  // Direct URL provided
  if (
    clean.startsWith("http://") ||
    clean.startsWith("https://") ||
    clean.startsWith("/") ||
    clean.startsWith("data:")
  ) {
    return tagName.trim();
  }

  // Check stored active images from memory/localStorage
  if (typeof window !== "undefined") {
    try {
      const library = getStoredImageLibrary();
      const match = library.find(
        (img) => img.name.toLowerCase() === clean || img.id === clean
      );
      if (match) return match.url;
    } catch (e) {}
  }

  return resolvedFallback;
}

/**
 * Automatically resize & convert an image to optimal dimensions
 * For Banners: 1200 x 675 (16:9)
 * For Question Illustrations: 600 x 400 (3:2)
 */
export async function scaleAndOptimizeImageFile(
  file: File,
  targetWidth = 800,
  targetHeight = 500,
  quality = 0.85
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.onload = (e) => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("Failed to load image"));
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }

        // Fill background
        ctx.fillStyle = "#1E293B";
        ctx.fillRect(0, 0, targetWidth, targetHeight);

        // Aspect fit / cover
        const hRatio = targetWidth / img.width;
        const vRatio = targetHeight / img.height;
        const ratio = Math.max(hRatio, vRatio);
        const centerShiftX = (targetWidth - img.width * ratio) / 2;
        const centerShiftY = (targetHeight - img.height * ratio) / 2;

        ctx.drawImage(
          img,
          0,
          0,
          img.width,
          img.height,
          centerShiftX,
          centerShiftY,
          img.width * ratio,
          img.height * ratio
        );

        let dataUrl = canvas.toDataURL("image/jpeg", quality);
        // Ensure Firestore document stays comfortably below 1 MiB
        if (dataUrl.length > 750_000) {
          dataUrl = canvas.toDataURL("image/jpeg", 0.72);
        }
        resolve(dataUrl);
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export async function scaleBannerImage(file: File): Promise<string> {
  return scaleAndOptimizeImageFile(file, 1200, 675, 0.85);
}

export async function scaleQuestionImage(file: File): Promise<string> {
  return scaleAndOptimizeImageFile(file, 600, 400, 0.85);
}
