import { db, storage } from "./firebase/client";
import { collection, getDocs, doc, setDoc, deleteDoc, getDoc } from "firebase/firestore";
import { ref as storageRef, uploadBytes, getDownloadURL } from "firebase/storage";

export interface AudioTrack {
  id: string;
  name: string; // identifier e.g. "divine-flute", "serene-sitar"
  title: string; // readable title
  url: string; // file path or data URL or remote HTTPS URL
  type: "bg" | "correct" | "wrong";
}

export interface AudioLibraryBundle {
  bgTracks: AudioTrack[];
  correctSounds: AudioTrack[];
  wrongSounds: AudioTrack[];
}

export const AUDIO_REF_PREFIX = "sr_audio_ref:";

const IDB_NAME = "sr_audio_library_db";
const IDB_STORE = "tracks";
const CHUNK_SIZE = 650_000; // < 1 MiB Firestore doc limit
const MAX_LOCAL_JSON_BYTES = 1_500_000;

export const DEFAULT_BG_MUSIC: AudioTrack[] = [
  {
    id: "bg-flute",
    name: "divine-flute",
    title: "Divine Flute (Default)",
    url: "/audio/bg-music.mp3",
    type: "bg",
  },
  {
    id: "bg-sitar",
    name: "sacred-sitar",
    title: "Sacred Sitar & Bells",
    url: "https://assets.mixkit.co/music/preview/mixkit-serene-view-443.mp3",
    type: "bg",
  },
  {
    id: "bg-ambient",
    name: "ambient-flute",
    title: "Ambient Meditation Flute",
    url: "https://assets.mixkit.co/music/preview/mixkit-meditation-flute-247.mp3",
    type: "bg",
  },
];

export const DEFAULT_CORRECT_SOUNDS: AudioTrack[] = [
  {
    id: "sfx-chime",
    name: "harinam-chime",
    title: "Harinam Chime (Default)",
    url: "/audio/correct.mp3",
    type: "correct",
  },
  {
    id: "sfx-bell",
    name: "temple-bell",
    title: "Temple Bell Ding",
    url: "https://assets.mixkit.co/active_storage/sfx/2019/2019-preview.mp3",
    type: "correct",
  },
  {
    id: "sfx-flute-note",
    name: "celestial-flute",
    title: "Celestial Flute Note",
    url: "https://assets.mixkit.co/active_storage/sfx/1435/1435-preview.mp3",
    type: "correct",
  },
];

export const DEFAULT_WRONG_SOUNDS: AudioTrack[] = [
  {
    id: "sfx-gong",
    name: "temple-gong",
    title: "Soft Temple Gong (Default)",
    url: "/audio/wrong.mp3",
    type: "wrong",
  },
  {
    id: "sfx-deep-bell",
    name: "deep-bell",
    title: "Deep Resonance Bell",
    url: "https://assets.mixkit.co/active_storage/sfx/2955/2955-preview.mp3",
    type: "wrong",
  },
  {
    id: "sfx-low-tone",
    name: "low-tone",
    title: "Low Meditation Tone",
    url: "https://assets.mixkit.co/active_storage/sfx/2578/2578-preview.mp3",
    type: "wrong",
  },
];

function getStorageKeyForType(type: "bg" | "correct" | "wrong"): string {
  return type === "bg"
    ? "sr_audio_bg_tracks"
    : type === "correct"
    ? "sr_audio_correct_sounds"
    : "sr_audio_wrong_sounds";
}

const DELETED_AUDIO_META_DOC_ID = "_deleted_defaults";

function getDeletedIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem("sr_deleted_audio_ids");
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function setDeletedIds(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem("sr_deleted_audio_ids", JSON.stringify(Array.from(new Set(ids))));
  } catch (e) {}
}

async function syncDeletedIdsWithFirestore(extraNewIds: string[] = []): Promise<string[]> {
  const local = getDeletedIds();
  const mergedSet = new Set<string>([...local, ...extraNewIds]);
  try {
    const metaRef = doc(db, "audio_library", DELETED_AUDIO_META_DOC_ID);
    const snap = await getDoc(metaRef);
    const remoteIds: string[] = snap.exists() && Array.isArray(snap.data()?.ids) ? snap.data().ids : [];
    remoteIds.forEach((id) => {
      if (id) mergedSet.add(id);
    });
    const merged = Array.from(mergedSet);
    setDeletedIds(merged);
    if (extraNewIds.length > 0 || merged.length !== remoteIds.length) {
      await setDoc(metaRef, { ids: merged, updatedAt: new Date().toISOString() }, { merge: true });
    }
    return merged;
  } catch (e) {
    const fallback = Array.from(mergedSet);
    setDeletedIds(fallback);
    return fallback;
  }
}

// --- IndexedDB Helpers (Stores large MP3/WAV files without localStorage 5MB quota failures) ---
function openAudioDb(): Promise<IDBDatabase> {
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

async function idbGetAllTracks(): Promise<AudioTrack[]> {
  try {
    const idb = await openAudioDb();
    return await new Promise((resolve) => {
      const tx = idb.transaction(IDB_STORE, "readonly");
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAll();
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

async function idbPutTrack(track: AudioTrack): Promise<void> {
  try {
    const idb = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(track);
      tx.oncomplete = () => {
        idb.close();
        resolve();
      };
      tx.onerror = () => {
        idb.close();
        reject(tx.error || new Error("IndexedDB write failed"));
      };
    });
  } catch (e) {
    console.warn("IndexedDB audio put warning:", e);
  }
}

async function idbDeleteTrack(idOrUrl: string): Promise<void> {
  try {
    const all = await idbGetAllTracks();
    const matches = all.filter((t) => t.id === idOrUrl || t.url === idOrUrl);
    if (matches.length === 0) return;
    const idb = await openAudioDb();
    await new Promise<void>((resolve) => {
      const tx = idb.transaction(IDB_STORE, "readwrite");
      const store = tx.objectStore(IDB_STORE);
      matches.forEach((m) => store.delete(m.id));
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

function buildMergedBundle(customTracks: AudioTrack[]): AudioLibraryBundle {
  const deletedIds = getDeletedIds();
  const isAllowed = (t: AudioTrack) =>
    !deletedIds.includes(t.id) && !deletedIds.includes(t.url);

  const bg = DEFAULT_BG_MUSIC.filter(isAllowed);
  const correct = DEFAULT_CORRECT_SOUNDS.filter(isAllowed);
  const wrong = DEFAULT_WRONG_SOUNDS.filter(isAllowed);

  const pushUnique = (target: AudioTrack[], item: AudioTrack) => {
    if (!item || !item.id || !item.url || !isAllowed(item)) return;
    if (!target.some((b) => b.id === item.id || b.url === item.url)) {
      target.push(item);
    }
  };

  customTracks.forEach((p) => {
    if (p.type === "bg") pushUnique(bg, p);
    else if (p.type === "correct") pushUnique(correct, p);
    else if (p.type === "wrong") pushUnique(wrong, p);
  });

  // Also include any small legacy tracks saved in localStorage
  if (typeof window !== "undefined") {
    (["bg", "correct", "wrong"] as const).forEach((type) => {
      try {
        const raw = localStorage.getItem(getStorageKeyForType(type));
        if (!raw) return;
        const parsed: AudioTrack[] = JSON.parse(raw);
        if (!Array.isArray(parsed)) return;
        const target = type === "bg" ? bg : type === "correct" ? correct : wrong;
        parsed.forEach((p) => pushUnique(target, p));
      } catch (e) {}
    });
  }

  return { bgTracks: bg, correctSounds: correct, wrongSounds: wrong };
}

function saveToLocalStorageSafely(track: AudioTrack) {
  if (typeof window === "undefined") return;
  const key = getStorageKeyForType(track.type);
  try {
    const raw = localStorage.getItem(key);
    let list: AudioTrack[] = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) list = [];
    const idx = list.findIndex((l) => l.id === track.id || l.url === track.url);
    if (idx >= 0) list[idx] = track;
    else list.push(track);

    const json = JSON.stringify(list);
    if (json.length <= MAX_LOCAL_JSON_BYTES) {
      localStorage.setItem(key, json);
    }
  } catch (e) {
    // Expected if localStorage is near its 5MB limit; IndexedDB + Firestore hold large files
  }
}

export function getStoredAudioLibrary(): AudioLibraryBundle {
  if (typeof window === "undefined") {
    return {
      bgTracks: DEFAULT_BG_MUSIC,
      correctSounds: DEFAULT_CORRECT_SOUNDS,
      wrongSounds: DEFAULT_WRONG_SOUNDS,
    };
  }
  return buildMergedBundle([]);
}

export async function getStoredAudioLibraryAsync(): Promise<AudioLibraryBundle> {
  const idbTracks = await idbGetAllTracks();
  return buildMergedBundle(idbTracks);
}

// Synchronous helper (preserved for backwards compatibility; prefer saveAudioTrackAsync)
export function saveAudioTrack(track: AudioTrack) {
  if (typeof window === "undefined") return;
  setDeletedIds(getDeletedIds().filter((id) => id !== track.id && id !== track.url));
  saveToLocalStorageSafely(track);
  void idbPutTrack(track);
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const [header, base64] = dataUrl.split(",");
    if (!header || !base64) return null;
    const mimeMatch = header.match(/data:([^;]+)/);
    const mime = mimeMatch?.[1] || "audio/mpeg";
    const binStr = atob(base64);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch (e) {
    return null;
  }
}

async function tryUploadToFirebaseStorage(track: AudioTrack): Promise<string | null> {
  if (!track.url.startsWith("data:")) return null;
  const blob = dataUrlToBlob(track.url);
  if (!blob) return null;

  try {
    const ext = blob.type.includes("wav")
      ? "wav"
      : blob.type.includes("ogg")
      ? "ogg"
      : blob.type.includes("m4a") || blob.type.includes("mp4")
      ? "m4a"
      : "mp3";
    const fileRef = storageRef(storage, `audio-library/${track.id}.${ext}`);
    const uploadPromise = uploadBytes(fileRef, blob, { contentType: blob.type }).then(() =>
      getDownloadURL(fileRef)
    );
    const timeoutPromise = new Promise<null>((resolve) =>
      setTimeout(() => resolve(null), 5000)
    );
    const url = await Promise.race([uploadPromise, timeoutPromise]);
    return url;
  } catch (e) {
    return null;
  }
}

async function syncTrackToFirestore(track: AudioTrack): Promise<boolean> {
  try {
    if (track.url.length <= 750_000) {
      await setDoc(doc(db, "audio_library", track.id), {
        id: track.id,
        name: track.name,
        title: track.title,
        url: track.url,
        type: track.type,
        chunkCount: 0,
        updatedAt: new Date().toISOString(),
      });
      return true;
    }

    // Large audio track (> 750KB base64): split into < 650KB Firestore chunks (up to ~8MB)
    if (track.url.length > 10_500_000) {
      return false;
    }

    const totalChunks = Math.ceil(track.url.length / CHUNK_SIZE);
    for (let i = 0; i < totalChunks; i++) {
      const data = track.url.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
      await setDoc(doc(db, "audio_library", track.id, "chunks", String(i)), {
        index: i,
        data,
      });
    }
    await setDoc(doc(db, "audio_library", track.id), {
      id: track.id,
      name: track.name,
      title: track.title,
      type: track.type,
      chunkCount: totalChunks,
      updatedAt: new Date().toISOString(),
    });
    return true;
  } catch (e) {
    console.warn("Could not sync audio track to Firestore:", e);
    return false;
  }
}

export async function saveAudioTrackAsync(
  track: AudioTrack
): Promise<{ bundle: AudioLibraryBundle; cloudSynced: boolean }> {
  const updatedDeleted = getDeletedIds().filter((id) => id !== track.id && id !== track.url);
  setDeletedIds(updatedDeleted);
  try {
    await setDoc(
      doc(db, "audio_library", DELETED_AUDIO_META_DOC_ID),
      { ids: updatedDeleted, updatedAt: new Date().toISOString() },
      { merge: true }
    );
  } catch (e) {}

  // 1. Always save locally in IndexedDB first so UI updates immediately without quota failure
  let finalTrack = { ...track };
  await idbPutTrack(finalTrack);
  saveToLocalStorageSafely(finalTrack);

  // 2. Try Firebase Storage first for fast CDN HTTPS URL; fall back to chunked Firestore
  let cloudSynced = false;
  const storageUrl = await tryUploadToFirebaseStorage(finalTrack);
  if (storageUrl) {
    finalTrack = { ...finalTrack, url: storageUrl };
    await idbPutTrack(finalTrack);
    saveToLocalStorageSafely(finalTrack);
    cloudSynced = await syncTrackToFirestore(finalTrack);
  } else {
    cloudSynced = await syncTrackToFirestore(finalTrack);
  }

  const bundle = await getStoredAudioLibraryAsync();
  return { bundle, cloudSynced };
}

async function reassembleFirestoreTrack(docData: any, docId: string): Promise<AudioTrack | null> {
  if (!docData) return null;
  if (docData.url) {
    return {
      id: docData.id || docId,
      name: docData.name || docId,
      title: docData.title || docId,
      url: docData.url,
      type: docData.type || "bg",
    };
  }
  const chunkCount = Number(docData.chunkCount || 0);
  if (chunkCount <= 0) return null;

  try {
    const chunkSnaps = await Promise.all(
      Array.from({ length: chunkCount }, (_, i) =>
        getDoc(doc(db, "audio_library", docId, "chunks", String(i)))
      )
    );
    const parts: string[] = [];
    for (const snap of chunkSnaps) {
      const cdata = snap.data();
      if (!cdata?.data) return null;
      parts.push(String(cdata.data));
    }
    return {
      id: docData.id || docId,
      name: docData.name || docId,
      title: docData.title || docId,
      url: parts.join(""),
      type: docData.type || "bg",
    };
  } catch (e) {
    return null;
  }
}

export async function fetchAudioLibraryFromFirestore(): Promise<AudioLibraryBundle> {
  const deletedIds = await syncDeletedIdsWithFirestore();
  const idbTracks = await idbGetAllTracks();
  const mergedCustom: AudioTrack[] = idbTracks.filter(
    (t) => !deletedIds.includes(t.id) && !deletedIds.includes(t.url)
  );

  try {
    const snap = await getDocs(collection(db, "audio_library"));
    const tasks: Promise<void>[] = [];
    snap.forEach((d) => {
      if (d.id === DELETED_AUDIO_META_DOC_ID) return;
      const data = d.data();
      const id = data?.id || d.id;
      if (deletedIds.includes(id) || (data?.url && deletedIds.includes(data.url))) return;
      const existing = mergedCustom.find((t) => t.id === id && t.url);
      if (existing) return;

      tasks.push(
        reassembleFirestoreTrack(data, d.id).then(async (trk) => {
          if (trk && trk.url && !deletedIds.includes(trk.id) && !deletedIds.includes(trk.url)) {
            mergedCustom.push(trk);
            await idbPutTrack(trk);
          }
        })
      );
    });
    await Promise.allSettled(tasks);
  } catch (e) {
    console.warn("Could not fetch audio library from Firestore:", e);
  }

  return buildMergedBundle(mergedCustom);
}

export function deleteAudioTrack(idOrUrl: string, type: "bg" | "correct" | "wrong") {
  if (typeof window === "undefined") return;
  const deletedIds = getDeletedIds();
  if (!deletedIds.includes(idOrUrl)) {
    deletedIds.push(idOrUrl);
    setDeletedIds(deletedIds);
  }
  try {
    const storageKey = getStorageKeyForType(type);
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const list: AudioTrack[] = JSON.parse(raw);
      const filtered = list.filter((l) => l.id !== idOrUrl && l.url !== idOrUrl);
      localStorage.setItem(storageKey, JSON.stringify(filtered));
    }
  } catch (e) {}
  void idbDeleteTrack(idOrUrl);
}

export async function deleteAudioTrackAsync(
  idOrUrl: string,
  type: "bg" | "correct" | "wrong"
): Promise<AudioLibraryBundle> {
  const idbTracks = await idbGetAllTracks();
  const matchedLocal = idbTracks.filter((t) => t.id === idOrUrl || t.url === idOrUrl);
  const newDeleted = [
    idOrUrl,
    ...matchedLocal.map((m) => m.id),
    ...matchedLocal.map((m) => m.url),
  ].filter(Boolean);

  newDeleted.forEach((item) => deleteAudioTrack(item, type));
  await Promise.allSettled(newDeleted.map((item) => idbDeleteTrack(item)));
  await syncDeletedIdsWithFirestore(newDeleted);

  try {
    const snap = await getDocs(collection(db, "audio_library"));
    const deleteOps: Promise<void>[] = [];
    snap.forEach((d) => {
      if (d.id === DELETED_AUDIO_META_DOC_ID) return;
      const data = d.data();
      if (
        d.id === idOrUrl ||
        data?.id === idOrUrl ||
        data?.url === idOrUrl ||
        newDeleted.includes(d.id) ||
        (data?.url && newDeleted.includes(data.url))
      ) {
        deleteOps.push(
          (async () => {
            const chunksSnap = await getDocs(collection(db, "audio_library", d.id, "chunks"));
            await Promise.allSettled(chunksSnap.docs.map((c) => deleteDoc(c.ref)));
            await deleteDoc(doc(db, "audio_library", d.id));
          })()
        );
      }
    });
    await Promise.allSettled(deleteOps);
  } catch (e) {
    console.warn("Could not delete audio track from Firestore:", e);
  }

  return await getStoredAudioLibraryAsync();
}

/**
 * Ensures quiz documents stay under Firestore's 1 MiB limit by replacing large
 * inline data URLs with `sr_audio_ref:<trackId>`, backed by `audio_library`.
 */
export async function toFirestoreSafeAudioRef(
  url: string,
  type: "bg" | "correct" | "wrong",
  knownTracks: AudioTrack[]
): Promise<string> {
  if (!url) return "";
  if (!url.startsWith("data:") || url.length <= 350_000) return url;

  const matched = knownTracks.find((t) => t.url === url);
  if (matched) {
    await syncTrackToFirestore(matched);
    return `${AUDIO_REF_PREFIX}${matched.id}`;
  }

  const newTrack: AudioTrack = {
    id: `audio-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    name: `${type}-custom-track`,
    title: `${type === "bg" ? "Background Music" : type === "correct" ? "Right Answer" : "Wrong Answer"} Custom Track`,
    url,
    type,
  };
  const { bundle } = await saveAudioTrackAsync(newTrack);
  const saved = [...bundle.bgTracks, ...bundle.correctSounds, ...bundle.wrongSounds].find(
    (t) => t.id === newTrack.id
  );
  if (saved && !saved.url.startsWith("data:")) {
    return saved.url;
  }
  return `${AUDIO_REF_PREFIX}${newTrack.id}`;
}

export async function resolveAudioUrlAsync(urlOrRef?: string): Promise<string> {
  if (!urlOrRef) return "";
  if (!urlOrRef.startsWith(AUDIO_REF_PREFIX)) return urlOrRef;

  const trackId = urlOrRef.slice(AUDIO_REF_PREFIX.length);
  if (!trackId) return "";

  // 1. Check local IndexedDB first
  const localTracks = await idbGetAllTracks();
  const localHit = localTracks.find((t) => t.id === trackId);
  if (localHit?.url) return localHit.url;

  // 2. Fallback to Firestore audio_library (supports chunked audio)
  try {
    const snap = await getDoc(doc(db, "audio_library", trackId));
    if (snap.exists()) {
      const reassembled = await reassembleFirestoreTrack(snap.data(), snap.id);
      if (reassembled?.url) {
        await idbPutTrack(reassembled);
        return reassembled.url;
      }
    }
  } catch (e) {}

  return "";
}
