import { db } from "./firebase/client";
import { doc, getDoc, setDoc } from "firebase/firestore";

export const DEFAULT_LMS_LANGUAGES = ["English", "Hindi"];
const LOCAL_KEY = "sr_lms_languages";

export function getStoredLmsLanguages(): string[] {
  if (typeof window === "undefined") return [...DEFAULT_LMS_LANGUAGES];
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return Array.from(new Set([...DEFAULT_LMS_LANGUAGES, ...parsed.map((x) => String(x).trim()).filter(Boolean)]));
      }
    }
  } catch (e) {}
  return [...DEFAULT_LMS_LANGUAGES];
}

export async function fetchLmsLanguagesFromFirestore(): Promise<string[]> {
  try {
    const snap = await getDoc(doc(db, "systemConfig", "lms_languages"));
    if (snap.exists()) {
      const arr = snap.data()?.languages;
      if (Array.isArray(arr) && arr.length > 0) {
        const merged = Array.from(
          new Set([...DEFAULT_LMS_LANGUAGES, ...arr.map((x: any) => String(x).trim()).filter(Boolean)])
        );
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
  const sanitized = Array.from(
    new Set([...DEFAULT_LMS_LANGUAGES, ...languages.map((x) => x.trim()).filter(Boolean)])
  );
  if (typeof window !== "undefined") {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(sanitized));
  }
  try {
    await setDoc(doc(db, "systemConfig", "lms_languages"), { languages: sanitized }, { merge: true });
  } catch (e) {
    console.warn("saveLmsLanguages Firestore warning:", e);
  }
  return sanitized;
}
