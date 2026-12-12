import { db } from "./firebase/client";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  setDoc,
  deleteDoc,
  onSnapshot,
} from "firebase/firestore";

export interface LMSEnrollmentRecord {
  id: string;
  uid?: string;
  name: string;
  email: string;
  whatsapp: string;
  gender: string;
  age: string;
  language?: string;
  classMode?: string;
  occupation: string;
  currentLocation: string;
  nativePlace: string;
  courseId: string;
  courseTitle: string;
  courseLanguage?: string;
  whatsappGroupUrl?: string;
  paymentAmount?: string;
  paymentUtr?: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  approvedAt?: string;
}

export interface SessionQuizAttempt {
  score: number;
  total: number;
  percentage: number;
  passed: boolean;
  updatedAt: string;
}

export interface SessionWatchState {
  watchedSeconds: number;
  durationSeconds: number;
  maxWatchedTime: number;
  completed: boolean;
  updatedAt: string;
}

export interface LMSCourseProgress {
  passedSessionIds: string[];
  completedSessionIds?: string[];
  watchedSessions?: Record<string, SessionWatchState>;
  sessionScores: Record<string, SessionQuizAttempt>;
  completedAt?: string;
}

const LOCAL_ENROLLMENTS_KEY = "sr_lms_enrollments";

export function makeEnrollmentDocId(email: string, courseId: string): string {
  const safeEmail = email.trim().toLowerCase().replace(/[^a-z0-9]/g, "_");
  const safeCourse = courseId.trim().replace(/[^a-zA-Z0-9_-]/g, "_");
  return `${safeEmail}__${safeCourse}`;
}

export function getLocalEnrollments(): LMSEnrollmentRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_ENROLLMENTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch (e) {}
  return [];
}

function setLocalEnrollments(list: LMSEnrollmentRecord[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_ENROLLMENTS_KEY, JSON.stringify(list));
  } catch (e) {}
}

export async function saveLMSEnrollment(record: LMSEnrollmentRecord): Promise<LMSEnrollmentRecord> {
  const existing = getLocalEnrollments().filter((e) => e.id !== record.id);
  setLocalEnrollments([record, ...existing]);

  try {
    await setDoc(doc(db, "lmsEnrollments", record.id), record, { merge: true });
  } catch (e) {
    console.warn("Could not save LMS enrollment to Firestore:", e);
  }
  return record;
}

export async function fetchEnrollmentsByEmail(email: string): Promise<LMSEnrollmentRecord[]> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return [];

  try {
    const q = query(collection(db, "lmsEnrollments"), where("email", "==", normalized));
    const snap = await getDocs(q);
    const list: LMSEnrollmentRecord[] = [];
    snap.forEach((d) => {
      list.push({ id: d.id, ...(d.data() as any) } as LMSEnrollmentRecord);
    });
    if (list.length > 0) {
      const others = getLocalEnrollments().filter((e) => e.email.toLowerCase() !== normalized);
      setLocalEnrollments([...list, ...others]);
      return list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    }
  } catch (e) {
    console.warn("Firestore fetchEnrollmentsByEmail fallback:", e);
  }

  return getLocalEnrollments().filter((e) => e.email.toLowerCase() === normalized);
}

export function subscribeEnrollmentsByEmail(
  email: string,
  onUpdate: (list: LMSEnrollmentRecord[]) => void
): () => void {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return () => {};
  try {
    const q = query(collection(db, "lmsEnrollments"), where("email", "==", normalized));
    return onSnapshot(
      q,
      (snap) => {
        const list: LMSEnrollmentRecord[] = [];
        snap.forEach((d) => {
          list.push({ id: d.id, ...(d.data() as any) } as LMSEnrollmentRecord);
        });
        list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
        const others = getLocalEnrollments().filter((e) => e.email.toLowerCase() !== normalized);
        setLocalEnrollments([...list, ...others]);
        onUpdate(list);
      },
      () => {}
    );
  } catch (e) {
    return () => {};
  }
}

export async function fetchAllLMSEnrollments(): Promise<LMSEnrollmentRecord[]> {
  try {
    const snap = await getDocs(collection(db, "lmsEnrollments"));
    const list: LMSEnrollmentRecord[] = [];
    snap.forEach((d) => {
      list.push({ id: d.id, ...(d.data() as any) } as LMSEnrollmentRecord);
    });
    list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    setLocalEnrollments(list);
    return list;
  } catch (e) {
    console.warn("Firestore fetchAllLMSEnrollments fallback:", e);
    return getLocalEnrollments();
  }
}

export function subscribeAllLMSEnrollments(
  onUpdate: (list: LMSEnrollmentRecord[]) => void
): () => void {
  try {
    return onSnapshot(
      collection(db, "lmsEnrollments"),
      (snap) => {
        const list: LMSEnrollmentRecord[] = [];
        snap.forEach((d) => {
          list.push({ id: d.id, ...(d.data() as any) } as LMSEnrollmentRecord);
        });
        list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
        setLocalEnrollments(list);
        onUpdate(list);
      },
      () => {}
    );
  } catch (e) {
    return () => {};
  }
}

export async function updateLMSEnrollmentStatus(
  id: string,
  status: "pending" | "approved" | "rejected"
): Promise<void> {
  const approvedAt = status === "approved" ? new Date().toISOString() : "";
  const updatedLocal = getLocalEnrollments().map((e) =>
    e.id === id ? { ...e, status, ...(approvedAt ? { approvedAt } : {}) } : e
  );
  setLocalEnrollments(updatedLocal);

  try {
    await setDoc(
      doc(db, "lmsEnrollments", id),
      { status, ...(approvedAt ? { approvedAt } : {}) },
      { merge: true }
    );
  } catch (e) {
    console.warn("Could not update LMS enrollment status in Firestore:", e);
  }
}

export async function deleteLMSEnrollment(id: string): Promise<void> {
  const updatedLocal = getLocalEnrollments().filter((e) => e.id !== id);
  setLocalEnrollments(updatedLocal);

  try {
    await deleteDoc(doc(db, "lmsEnrollments", id));
  } catch (e) {
    console.warn("Could not delete LMS enrollment from Firestore:", e);
  }
}

function progressDocId(email: string, courseId: string): string {
  return `${makeEnrollmentDocId(email, courseId)}__progress`;
}

function normalizeProgress(raw: any): LMSCourseProgress {
  return {
    passedSessionIds: Array.isArray(raw?.passedSessionIds) ? raw.passedSessionIds : [],
    completedSessionIds: Array.isArray(raw?.completedSessionIds) ? raw.completedSessionIds : [],
    watchedSessions: raw?.watchedSessions || {},
    sessionScores: raw?.sessionScores || {},
    ...(raw?.completedAt ? { completedAt: raw.completedAt } : {}),
  };
}

export async function fetchCourseProgress(email: string, courseId: string): Promise<LMSCourseProgress> {
  const normalized = email.trim().toLowerCase();
  const key = `sr_lms_progress_${normalized}_${courseId}`;
  const defaultProgress: LMSCourseProgress = {
    passedSessionIds: [],
    completedSessionIds: [],
    watchedSessions: {},
    sessionScores: {},
  };

  if (normalized) {
    try {
      const snap = await getDoc(doc(db, "lmsProgress", progressDocId(normalized, courseId)));
      if (snap.exists()) {
        const data = normalizeProgress(snap.data());
        if (typeof window !== "undefined") {
          localStorage.setItem(key, JSON.stringify(data));
          localStorage.setItem(`sr_progress_${courseId}`, JSON.stringify(data.passedSessionIds || []));
        }
        return data;
      }
    } catch (e) {
      console.warn("fetchCourseProgress fallback:", e);
    }
  }

  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(key);
      if (raw) return normalizeProgress(JSON.parse(raw));
    } catch (e) {}
  }

  return defaultProgress;
}

export function subscribeCourseProgress(
  email: string,
  courseId: string,
  onUpdate: (progress: LMSCourseProgress) => void
): () => void {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !courseId) return () => {};
  try {
    return onSnapshot(
      doc(db, "lmsProgress", progressDocId(normalized, courseId)),
      (snap) => {
        if (snap.exists()) {
          const data = normalizeProgress(snap.data());
          if (typeof window !== "undefined") {
            localStorage.setItem(`sr_lms_progress_${normalized}_${courseId}`, JSON.stringify(data));
            localStorage.setItem(`sr_progress_${courseId}`, JSON.stringify(data.passedSessionIds || []));
          }
          onUpdate(data);
        }
      },
      () => {}
    );
  } catch (e) {
    return () => {};
  }
}

export function subscribeAllLMSProgress(
  onUpdate: (byEnrollmentId: Record<string, LMSCourseProgress>) => void
): () => void {
  try {
    return onSnapshot(
      collection(db, "lmsProgress"),
      (snap) => {
        const map: Record<string, LMSCourseProgress> = {};
        snap.forEach((d) => {
          const raw = d.data() as any;
          const key =
            raw?.email && raw?.courseId
              ? makeEnrollmentDocId(raw.email, raw.courseId)
              : d.id.replace(/__progress$/, "");
          map[key] = normalizeProgress(raw);
        });
        onUpdate(map);
      },
      () => {}
    );
  } catch (e) {
    return () => {};
  }
}

export async function saveCourseProgress(
  email: string,
  courseId: string,
  progress: LMSCourseProgress
): Promise<void> {
  const normalized = email.trim().toLowerCase();
  const key = `sr_lms_progress_${normalized}_${courseId}`;
  const clean = normalizeProgress(progress);

  if (typeof window !== "undefined") {
    localStorage.setItem(key, JSON.stringify(clean));
    localStorage.setItem(`sr_progress_${courseId}`, JSON.stringify(clean.passedSessionIds || []));
  }

  if (normalized) {
    try {
      await setDoc(
        doc(db, "lmsProgress", progressDocId(normalized, courseId)),
        {
          email: normalized,
          courseId,
          ...clean,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (e) {
      console.warn("saveCourseProgress Firestore notice:", e);
    }
  }
}
