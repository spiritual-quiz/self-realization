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

export interface LMSCourseProgress {
  passedSessionIds: string[];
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
      // Merge into local cache
      const others = getLocalEnrollments().filter((e) => e.email.toLowerCase() !== normalized);
      setLocalEnrollments([...list, ...others]);
      return list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    }
  } catch (e) {
    console.warn("Firestore fetchEnrollmentsByEmail fallback:", e);
  }

  return getLocalEnrollments().filter((e) => e.email.toLowerCase() === normalized);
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

export async function fetchCourseProgress(email: string, courseId: string): Promise<LMSCourseProgress> {
  const key = `sr_lms_progress_${email.trim().toLowerCase()}_${courseId}`;
  const defaultProgress: LMSCourseProgress = { passedSessionIds: [], sessionScores: {} };

  if (email.trim()) {
    try {
      const snap = await getDoc(doc(db, "lmsProgress", progressDocId(email, courseId)));
      if (snap.exists()) {
        const data = snap.data() as LMSCourseProgress;
        if (typeof window !== "undefined") {
          localStorage.setItem(key, JSON.stringify(data));
          localStorage.setItem(`sr_progress_${courseId}`, JSON.stringify(data.passedSessionIds || []));
        }
        return {
          passedSessionIds: Array.isArray(data.passedSessionIds) ? data.passedSessionIds : [],
          sessionScores: data.sessionScores || {},
          completedAt: data.completedAt,
        };
      }
    } catch (e) {
      console.warn("fetchCourseProgress fallback:", e);
    }
  }

  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
  }

  return defaultProgress;
}

export async function saveCourseProgress(
  email: string,
  courseId: string,
  progress: LMSCourseProgress
): Promise<void> {
  const normalized = email.trim().toLowerCase();
  const key = `sr_lms_progress_${normalized}_${courseId}`;
  if (typeof window !== "undefined") {
    localStorage.setItem(key, JSON.stringify(progress));
    localStorage.setItem(`sr_progress_${courseId}`, JSON.stringify(progress.passedSessionIds || []));
  }

  if (normalized) {
    try {
      await setDoc(doc(db, "lmsProgress", progressDocId(normalized, courseId)), {
        email: normalized,
        courseId,
        ...progress,
        updatedAt: new Date().toISOString(),
      });
    } catch (e) {
      console.warn("saveCourseProgress Firestore notice:", e);
    }
  }
}
