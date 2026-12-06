import { db } from "./firebase/client";
import { doc, getDoc, setDoc } from "firebase/firestore";

export const DEFAULT_LMS_LANGUAGES = ["English", "Hindi"];
const LOCAL_KEY = "sr_lms_languages";
const LOCAL_TS_KEY = "sr_lms_languages_ts";

export function sanitizeLmsLanguages(languages: string[]): string[] {
  const seen = new Map<string, string>();
  DEFAULT_LMS_LANGUAGES.forEach((d) => seen.set(d.toLowerCase(), d));
  languages.forEach((raw) => {
    const clean = String(raw || "").trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, clean.charAt(0).toUpperCase() + clean.slice(1));
    }
  });
  return Array.from(seen.values());
}

export function getStoredLmsLanguages(): string[] {
  if (typeof window === "undefined") return [...DEFAULT_LMS_LANGUAGES];
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return sanitizeLmsLanguages(parsed);
      }
    }
  } catch (e) {}
  return [...DEFAULT_LMS_LANGUAGES];
}

export async function fetchLmsLanguagesFromFirestore(): Promise<string[]> {
  try {
    const snap = await Promise.race([
      getDoc(doc(db, "systemConfig", "lms_languages")),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
    ]);
    if (snap && snap.exists()) {
      const data = snap.data();
      const arr = data?.languages;
      const remoteTs = Number(data?.updatedAt || 0);
      const localTs = typeof window !== "undefined" ? Number(localStorage.getItem(LOCAL_TS_KEY) || 0) : 0;
      if (Array.isArray(arr) && arr.length > 0 && remoteTs >= localTs) {
        const merged = sanitizeLmsLanguages(arr);
        if (typeof window !== "undefined") {
          localStorage.setItem(LOCAL_KEY, JSON.stringify(merged));
        }
        return merged;
      }
    }
  } catch (e) {
    console.warn("fetchLmsLanguagesFromFirestore fallback:", e);
  }
  return getStoredLmsLanguages();
}

export async function saveLmsLanguages(languages: string[]): Promise<string[]> {
  const sanitized = sanitizeLmsLanguages(languages);
  const nowTs = Date.now();
  if (typeof window !== "undefined") {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(sanitized));
    localStorage.setItem(LOCAL_TS_KEY, String(nowTs));
  }
  try {
    await Promise.race([
      setDoc(doc(db, "systemConfig", "lms_languages"), { languages: sanitized, updatedAt: nowTs }, { merge: true }),
      new Promise<void>((resolve) => setTimeout(resolve, 4000)),
    ]);
  } catch (e) {
    console.warn("saveLmsLanguages Firestore warning:", e);
  }
  return sanitized;
}
