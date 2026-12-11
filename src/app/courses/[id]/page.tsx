"use client";

import React, { useState, useEffect, use } from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { getCourseById, CourseLesson, LMSCourse } from "@/lib/coursesData";
import { ParsedQuizQuestion } from "@/lib/csvQuizHelper";
import { db } from "@/lib/firebase/client";
import { doc, getDoc } from "firebase/firestore";
import {
  fetchEnrollmentsByEmail,
  fetchCourseProgress,
  saveCourseProgress,
  subscribeCourseProgress,
  LMSCourseProgress,
} from "@/lib/lmsEnrollments";
import ProtectedVideoPlayer, { WatchProgressPayload } from "@/components/lms/ProtectedVideoPlayer";
import {
  ArrowLeft,
  PlayCircle,
  CheckCircle2,
  Clock,
  Award,
  BookOpen,
  FileText,
  HelpCircle,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  Download,
  Check,
  RotateCcw,
  Menu,
  MessageCircle,
  Lock,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import confetti from "canvas-confetti";

interface PageProps {
  params: Promise<{ id: string }>;
}

const PASSING_PERCENTAGE = 70;

function toEmbedUrl(url?: string): string {
  if (!url || !url.trim()) return "";
  const trimmed = url.trim();
  if (trimmed.startsWith("enc_v1:")) return trimmed;
  if (trimmed.includes("/embed/")) return trimmed;
  const watchMatch = trimmed.match(/[?&]v=([^&]+)/);
  if (watchMatch?.[1]) return `https://www.youtube-nocookie.com/embed/${watchMatch[1]}`;
  const shortMatch = trimmed.match(/youtu\.be\/([^?&]+)/);
  if (shortMatch?.[1]) return `https://www.youtube-nocookie.com/embed/${shortMatch[1]}`;
  return trimmed;
}

function normalizeRawCourseToLMS(raw: any): LMSCourse {
  const modules: any[] = Array.isArray(raw.modules) ? raw.modules : [];
  const lessonsList: CourseLesson[] =
    raw.lessonsList ||
    (modules.length > 0
      ? modules.map((m: any, idx: number) => ({
          id: `${raw.id}-lesson-${idx + 1}`,
          title: m.title || {
            en: m.titleEn || `Session ${idx + 1}`,
            hi: m.titleHi || `सत्र ${idx + 1}`,
          },
          duration: m.length || "30 mins",
          videoUrl: toEmbedUrl(m.videoUrl),
          summary: {
            en:
              raw.desc?.en ||
              "Systematic exploration of Vedic philosophy, devotional lifestyle, and Bhagavad-gita wisdom.",
            hi:
              raw.desc?.hi ||
              "वैदिक दर्शन, भक्तिमय जीवनशैली और भगवद्गीता के अमर संदेश का व्यवस्थित अध्ययन।",
          },
          keyTakeaways: {
            en: [
              "Understand the distinction between material body and eternal soul.",
              "Learn practical devotion in daily work and life.",
            ],
            hi: [
              "शरीर और शाश्वत आत्मा के वास्तविक अंतर को समझें।",
              "दैनिक जीवन में व्यावहारिक भक्ति का अभ्यास करें।",
            ],
          },
          verseRef: "Bhagavad-gītā",
          quizQuestions: Array.isArray(m.quizQuestions) ? m.quizQuestions : [],
        }))
      : [
          {
            id: `${raw.id}-lesson-1`,
            title: raw.title || { en: "Session 1: Introduction", hi: "सत्र 1: प्रस्तावना" },
            duration: "30 mins",
            videoUrl: "https://www.youtube-nocookie.com/embed/fDcfkZ5y6oA",
            summary: {
              en: raw.desc?.en || "Foundation of spiritual understanding.",
              hi: raw.desc?.hi || "आध्यात्मिक ज्ञान के मूलभूत सिद्धांत।",
            },
            keyTakeaways: {
              en: ["Mind control and spiritual focus."],
              hi: ["मन पर नियंत्रण और आत्म-साक्षात्कार।"],
            },
            verseRef: "Bhagavad-gītā 2.13",
            quizQuestions: [],
          },
        ]);

  return {
    id: raw.id,
    courseLanguage: raw.courseLanguage || "English",
    title: raw.title || { en: "Course", hi: "पाठ्यक्रम" },
    desc: raw.desc || { en: "", hi: "" },
    level: raw.level || "Beginner",
    lessonsCount:
      typeof raw.lessons === "string" ? raw.lessons : `${lessonsList.length} Lessons`,
    duration: raw.duration || "4 Hours",
    price: raw.price || "Free Access",
    isPaid: Boolean(raw.isPaid),
    isCertificate: raw.isCertificate !== false,
    instructor: raw.instructor || "ISKCON NVCC Scholars",
    thumbnail: raw.thumbnail || raw.image || "",
    whatsappGroupUrl: raw.whatsappGroupUrl || "",
    lessons: lessonsList,
    assessment: raw.assessment || [
      {
        question: {
          en: "What is the primary foundation of Bhagavad-gītā wisdom?",
          hi: "श्रीमद्भगवद्गीता के ज्ञान का मूल आधार क्या है?",
        },
        options: {
          en: [
            "Physical sensory enjoyment",
            "We are eternal spiritual souls, distinct from the temporary body",
            "Blind material speculation",
            "Abandoning worldly work entirely",
          ],
          hi: [
            "शारीरिक इंद्रिय सुख",
            "हम नश्वर शरीर नहीं, अपितु शाश्वत जीवात्मा हैं",
            "अंधविश्वास और तर्कहीन कल्पना",
            "बिना उद्देश्य के कर्म का त्याग",
          ],
        },
        correctIndex: 1,
        explanation: {
          en: "Lord Kṛṣṇa begins His instruction by explaining the distinction between the mortal body and immortal soul.",
          hi: "भगवान श्रीकृष्ण ने अपने उपदेश का प्रारंभ देह और देही (आत्मा) के अंतर को समझाकर किया।",
        },
      },
    ],
  };
}

export default function CourseLearningRoomPage({ params }: PageProps) {
  const { id } = use(params);
  const { language } = useLanguage();

  const [course, setCourse] = useState<LMSCourse | null>(null);
  const [loadingPage, setLoadingPage] = useState(true);
  const [accessState, setAccessState] = useState<
    "checking" | "approved" | "admin_preview" | "pending" | "rejected" | "unauthenticated"
  >("checking");
  const [studentEmail, setStudentEmail] = useState("");
  const [studentName, setStudentName] = useState("Vedic Seeker");

  // Active Lesson & Progress State
  const [activeLessonIndex, setActiveLessonIndex] = useState(0);
  const [progress, setProgress] = useState<LMSCourseProgress>({
    passedSessionIds: [],
    sessionScores: {},
  });
  const [activeTab, setActiveTab] = useState<"notes" | "assessment" | "certificate">("notes");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [studentNotes, setStudentNotes] = useState("");
  const [notesSaved, setNotesSaved] = useState(false);
  const [lockToast, setLockToast] = useState<string | null>(null);
  const [quizUnlockToast, setQuizUnlockToast] = useState<string | null>(null);

  // Per-Session Quiz State
  const [quizAnswers, setQuizAnswers] = useState<Record<number, "A" | "B" | "C" | "D">>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizResult, setQuizResult] = useState<{
    correct: number;
    total: number;
    percentage: number;
    passed: boolean;
  } | null>(null);

  // Load course from Firestore/localStorage + verify student approval
  useEffect(() => {
    let active = true;

    async function initRoom() {
      setLoadingPage(true);

      // 1. Load course from Firestore first (so cross-device students always see latest CSV quizzes & sessions)
      let loadedCourse: LMSCourse | undefined = getCourseById(id);
      try {
        const snap = await getDoc(doc(db, "courses", id));
        if (snap.exists()) {
          loadedCourse = normalizeRawCourseToLMS({ id: snap.id, ...snap.data() });
        }
      } catch (e) {}

      if (!active) return;
      setCourse(loadedCourse || null);

      if (!loadedCourse) {
        setLoadingPage(false);
        return;
      }

      // 2. Check Admin session (allows Admin to preview course & quizzes)
      const adminSession = localStorage.getItem("sr_admin_session");
      const studentSessionRaw = localStorage.getItem("sr_student_session");

      if (studentSessionRaw) {
        try {
          const parsedStudent = JSON.parse(studentSessionRaw);
          if (parsedStudent?.email) {
            const normEmail = parsedStudent.email.trim().toLowerCase();
            setStudentEmail(normEmail);
            if (parsedStudent.name) setStudentName(parsedStudent.name);

            const enrollments = await fetchEnrollmentsByEmail(normEmail);
            const match = enrollments.find((e) => e.courseId === id);

            if (!active) return;

            if (match?.status === "approved") {
              if (match.name) setStudentName(match.name);
              setAccessState("approved");
              const prog = await fetchCourseProgress(normEmail, id);
              if (!active) return;
              setProgress(prog);

              const savedNotes = localStorage.getItem(`sr_notes_${normEmail}_${id}`);
              if (savedNotes) setStudentNotes(savedNotes);

              setLoadingPage(false);
              return;
            } else if (match?.status === "pending") {
              setAccessState("pending");
              setLoadingPage(false);
              return;
            } else if (match?.status === "rejected") {
              setAccessState("rejected");
              setLoadingPage(false);
              return;
            }
          }
        } catch (e) {}
      }

      if (adminSession) {
        try {
          const parsedAdmin = JSON.parse(adminSession);
          setStudentEmail(parsedAdmin?.email || "admin");
          setStudentName("Administrator (Preview)");
          setAccessState("admin_preview");
          const prog = await fetchCourseProgress("admin_preview", id);
          if (active) setProgress(prog);
          setLoadingPage(false);
          return;
        } catch (e) {}
      }

      if (active) {
        setAccessState("unauthenticated");
        setLoadingPage(false);
      }
    }

    initRoom();
    return () => {
      active = false;
    };
  }, [id]);

  // Real-Time Firestore Subscription to Student Course Progress
  useEffect(() => {
    if (!studentEmail || (accessState !== "approved" && accessState !== "admin_preview")) return;
    const targetEmail = accessState === "admin_preview" ? "admin_preview" : studentEmail;
    return subscribeCourseProgress(targetEmail, id, (liveProg) => {
      setProgress(liveProg);
    });
  }, [studentEmail, accessState, id]);

  // Disable right-click context menu strictly on this eLearning course video page
  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };
    document.addEventListener("contextmenu", handleContextMenu);
    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
    };
  }, []);

  // Reset temporary quiz inputs when switching sessions
  useEffect(() => {
    setQuizAnswers({});
    setQuizSubmitted(false);
    setQuizResult(null);
  }, [activeLessonIndex]);

  if (loadingPage) {
    return (
      <div className="min-h-screen bg-[#F6EFE3] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-amber-950 font-bold">
          <Loader2 className="w-6 h-6 animate-spin text-amber-600" />
          <span>Loading LMS Course Classroom...</span>
        </div>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="min-h-screen bg-[#F6EFE3] flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl p-8 border border-amber-200 shadow-lg max-w-md w-full text-center space-y-4">
          <h1 className="text-xl font-black text-gray-900">Course Not Found</h1>
          <p className="text-sm text-gray-600">
            This course may have been removed or is not available right now.
          </p>
          <Link
            href="/courses"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-600 text-white font-bold text-xs sm:text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to E-Learning Courses</span>
          </Link>
        </div>
      </div>
    );
  }

  // Gate: Unauthenticated, Pending Admin Approval, or Rejected
  if (accessState !== "approved" && accessState !== "admin_preview") {
    return (
      <div className="min-h-[85vh] bg-[#F6EFE3] flex items-center justify-center p-4 sm:p-6">
        <div className="bg-white rounded-3xl p-8 sm:p-10 border-2 border-amber-300 shadow-xl max-w-lg w-full text-center space-y-5">
          <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center mx-auto shadow-inner">
            {accessState === "pending" ? (
              <Clock className="w-8 h-8 text-amber-600" />
            ) : (
              <Lock className="w-8 h-8 text-amber-700" />
            )}
          </div>

          <div className="space-y-2">
            <span className="inline-block px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300">
              {accessState === "pending"
                ? "⏳ Pending Admin Approval"
                : accessState === "rejected"
                ? "❌ Registration Not Approved"
                : "🔒 Signup & Admin Approval Required"}
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-gray-900">
              {course.title[language] || course.title.en}
            </h1>
            <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
              {accessState === "pending"
                ? "Your registration for this course is currently pending review by the Administrator. Once approved, you will be able to access all video sessions and quizzes."
                : accessState === "rejected"
                ? "Your registration request for this course was declined. Please contact the Administrator for assistance."
                : "To begin this Self-Paced LMS course, you must first complete the registration form and receive approval from the Administrator."}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            {accessState === "unauthenticated" && (
              <Link
                href={`/courses/register?courseId=${course.id}`}
                className="w-full sm:w-auto px-6 py-3 rounded-xl font-black text-xs sm:text-sm text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-md flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Sign Up / Register Now</span>
              </Link>
            )}
            <Link
              href="/login"
              className="w-full sm:w-auto px-6 py-3 rounded-xl font-bold text-xs sm:text-sm text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 flex items-center justify-center gap-2"
            >
              <span>Student Login</span>
            </Link>
            <Link
              href="/courses"
              className="w-full sm:w-auto px-5 py-3 rounded-xl font-bold text-xs sm:text-sm text-gray-700 bg-gray-100 hover:bg-gray-200"
            >
              Back to Courses
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const activeLesson: CourseLesson = course.lessons[activeLessonIndex] || course.lessons[0];

  // Build effective quiz questions for the current session (from Admin CSV or default fallback)
  const sessionQuestions: ParsedQuizQuestion[] = (() => {
    if (activeLesson.quizQuestions && activeLesson.quizQuestions.length > 0) {
      return activeLesson.quizQuestions;
    }
    const letters = ["A", "B", "C", "D"] as const;
    return course.assessment.map((q, idx) => ({
      id: idx + 1,
      question: q.question,
      options: {
        A: { en: q.options.en[0] || "", hi: q.options.hi[0] || q.options.en[0] || "" },
        B: { en: q.options.en[1] || "", hi: q.options.hi[1] || q.options.en[1] || "" },
        C: { en: q.options.en[2] || "", hi: q.options.hi[2] || q.options.en[2] || "" },
        D: { en: q.options.en[3] || "", hi: q.options.hi[3] || q.options.en[3] || "" },
      },
      correctAnswer: letters[q.correctIndex] || "A",
      explanation: q.explanation,
      points: 10,
    }));
  })();

  const isSessionUnlocked = (idx: number): boolean => {
    if (accessState === "admin_preview") return true;
    if (idx === 0) return true;
    const prevLesson = course.lessons[idx - 1];
    return prevLesson ? progress.passedSessionIds.includes(prevLesson.id) : true;
  };

  const handleSelectSession = (idx: number) => {
    if (!isSessionUnlocked(idx)) {
      setLockToast(
        language === "hi"
          ? `सत्र ${idx + 1} अनलॉक करने के लिए कृपया सत्र ${idx} की क्विज़ में कम से कम ${PASSING_PERCENTAGE}% अंक प्राप्त करें।`
          : `Complete & pass Session ${idx} Quiz with at least ${PASSING_PERCENTAGE}% marks to unlock Session ${idx + 1}.`
      );
      setTimeout(() => setLockToast(null), 4000);
      return;
    }
    setActiveLessonIndex(idx);
    setActiveTab("notes");
    setMobileSidebarOpen(false);
  };

  const handleSaveNotes = () => {
    localStorage.setItem(`sr_notes_${studentEmail}_${course.id}`, studentNotes);
    setNotesSaved(true);
    setTimeout(() => setNotesSaved(false), 2000);
  };

  const handleSubmitSessionQuiz = async () => {
    let correct = 0;
    sessionQuestions.forEach((q, idx) => {
      if (quizAnswers[idx] === q.correctAnswer) {
        correct++;
      }
    });

    const total = sessionQuestions.length;
    const percentage = total > 0 ? Math.round((correct / total) * 100) : 100;
    const passed = percentage >= PASSING_PERCENTAGE;

    setQuizResult({ correct, total, percentage, passed });
    setQuizSubmitted(true);

    if (passed) {
      const nextPassedIds = progress.passedSessionIds.includes(activeLesson.id)
        ? progress.passedSessionIds
        : [...progress.passedSessionIds, activeLesson.id];

      const allNowPassed = course.lessons.every((l) => nextPassedIds.includes(l.id));
      const nextCompletedVideoIds = Array.from(
        new Set([...(progress.completedSessionIds || []), activeLesson.id])
      );
      const updatedProgress: LMSCourseProgress = {
        ...progress,
        passedSessionIds: nextPassedIds,
        completedSessionIds: nextCompletedVideoIds,
        sessionScores: {
          ...progress.sessionScores,
          [activeLesson.id]: {
            score: correct,
            total,
            percentage,
            passed: true,
            updatedAt: new Date().toISOString(),
          },
        },
        ...(allNowPassed ? { completedAt: progress.completedAt || new Date().toISOString() } : {}),
      };

      setProgress(updatedProgress);
      await saveCourseProgress(studentEmail, course.id, updatedProgress);

      confetti({
        particleCount: allNowPassed ? 130 : 70,
        spread: 75,
        origin: { y: 0.6 },
        colors: ["#059669", "#10B981", "#F59E0B", "#D97706"],
      });
    } else {
      // Save failed attempt percentage for display without unlocking next session
      const updatedProgress: LMSCourseProgress = {
        ...progress,
        sessionScores: {
          ...progress.sessionScores,
          [activeLesson.id]: {
            score: correct,
            total,
            percentage,
            passed: progress.passedSessionIds.includes(activeLesson.id),
            updatedAt: new Date().toISOString(),
          },
        },
      };
      setProgress(updatedProgress);
      await saveCourseProgress(studentEmail, course.id, updatedProgress);
    }
  };

  const passedCount = course.lessons.filter((l) =>
    progress.passedSessionIds.includes(l.id)
  ).length;
  const progressPercentage =
    course.lessons.length > 0 ? Math.round((passedCount / course.lessons.length) * 100) : 0;

  // Strictly ONE final certificate — unlocked ONLY when ALL sessions are passed with >= 70%
  const isEligibleForFinalCertificate =
    course.lessons.length > 0 &&
    course.lessons.every((l) => progress.passedSessionIds.includes(l.id));

  const isCurrentSessionPassed = progress.passedSessionIds.includes(activeLesson.id);
  const activeWatchRecord = progress.watchedSessions?.[activeLesson.id];
  const isCurrentSessionVideoCompleted =
    accessState === "admin_preview" ||
    isCurrentSessionPassed ||
    (progress.completedSessionIds || []).includes(activeLesson.id) ||
    Boolean(activeWatchRecord?.completed);

  const activeWatchPercent = isCurrentSessionVideoCompleted
    ? 100
    : activeWatchRecord?.durationSeconds
    ? Math.min(100, Math.round((activeWatchRecord.maxWatchedTime / activeWatchRecord.durationSeconds) * 100))
    : 0;

  const handleOpenSessionQuiz = () => {
    if (!isCurrentSessionVideoCompleted) {
      setLockToast(
        language === "hi"
          ? `सत्र ${activeLessonIndex + 1} क्विज़ अनलॉक करने के लिए कृपया पूरा वीडियो सत्र देखें (${activeWatchPercent}% देखा गया)।`
          : `Watch the complete Session ${activeLessonIndex + 1} video to unlock this quiz (${activeWatchPercent}% watched so far).`
      );
      setTimeout(() => setLockToast(null), 4000);
      setActiveTab("assessment");
      return;
    }
    setActiveTab("assessment");
  };

  const handleWatchProgress = async (data: WatchProgressPayload) => {
    const lessonId = activeLesson.id;
    const prevCompleted = (progress.completedSessionIds || []).includes(lessonId);
    const nextCompletedIds = data.completed
      ? Array.from(new Set([...(progress.completedSessionIds || []), lessonId]))
      : progress.completedSessionIds || [];

    const existingWatch = progress.watchedSessions?.[lessonId];
    const updatedProgress: LMSCourseProgress = {
      ...progress,
      completedSessionIds: nextCompletedIds,
      watchedSessions: {
        ...(progress.watchedSessions || {}),
        [lessonId]: {
          watchedSeconds: Math.max(existingWatch?.watchedSeconds || 0, Math.round(data.currentTime)),
          durationSeconds: Math.max(existingWatch?.durationSeconds || 0, Math.round(data.duration)),
          maxWatchedTime: Math.max(existingWatch?.maxWatchedTime || 0, Math.round(data.maxWatchedTime)),
          completed: Boolean(existingWatch?.completed || data.completed),
          updatedAt: new Date().toISOString(),
        },
      },
    };

    setProgress(updatedProgress);
    const targetEmail = accessState === "admin_preview" ? "admin_preview" : studentEmail;
    await saveCourseProgress(targetEmail, course.id, updatedProgress);

    if (data.completed && !prevCompleted && accessState !== "admin_preview") {
      setQuizUnlockToast(
        `🎉 Session ${activeLessonIndex + 1} Watched Completely! Session Quiz is now Unlocked.`
      );
      setTimeout(() => setQuizUnlockToast(null), 6000);
      confetti({
        particleCount: 55,
        spread: 60,
        origin: { y: 0.7 },
        colors: ["#059669", "#10B981", "#F59E0B"],
      });
    }
  };

  const nextSessionUnlocked =
    activeLessonIndex < course.lessons.length - 1 && isSessionUnlocked(activeLessonIndex + 1);

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="min-h-screen bg-[#F6EFE3] text-gray-900 pb-16 select-none"
    >
      {/* Top Breadcrumb & Course Header Bar */}
      <div className="bg-[#FFFDF8] border-b border-amber-200/90 shadow-2xs sticky top-0 z-40 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/student/dashboard"
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-amber-900 hover:text-amber-700 bg-amber-100/60 hover:bg-amber-100 px-3 py-1.5 rounded-xl transition-all border border-amber-200 shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{language === "hi" ? "डैशबोर्ड" : "Dashboard"}</span>
            </Link>

            <span className="hidden sm:inline-block text-amber-300">•</span>

            <h1 className="text-xs sm:text-sm font-black text-gray-900 truncate max-w-xs sm:max-w-md">
              {course.title[language] || course.title.en}
            </h1>

            {accessState === "admin_preview" && (
              <span className="hidden md:inline-block px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 border border-purple-300 text-[10px] font-black uppercase">
                Admin Preview
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {/* Progress Pill */}
            <div className="hidden sm:flex items-center gap-2 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full text-xs font-bold text-amber-900">
              <span>
                {progressPercentage}% {language === "hi" ? "पूर्ण" : "Passed"}
              </span>
              <div className="w-16 h-2 bg-amber-200/60 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 to-emerald-500 rounded-full transition-all duration-500"
                  style={{ width: `${progressPercentage}%` }}
                />
              </div>
            </div>

            {/* Mobile Sidebar Toggle Button */}
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
              className="lg:hidden p-2 rounded-xl text-amber-900 hover:bg-amber-100 border border-amber-200 flex items-center gap-1 text-xs font-bold cursor-pointer"
            >
              <Menu className="w-4 h-4" />
              <span>{language === "hi" ? "पाठ सूची" : "Curriculum"}</span>
            </button>
          </div>
        </div>
      </div>

      {lockToast && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4">
          <div className="p-3.5 rounded-2xl bg-rose-50 border-2 border-rose-300 text-rose-900 text-xs sm:text-sm font-bold flex items-center gap-2 shadow-sm animate-fade-in">
            <Lock className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{lockToast}</span>
          </div>
        </div>
      )}

      {quizUnlockToast && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4">
          <div className="p-3.5 rounded-2xl bg-emerald-50 border-2 border-emerald-400 text-emerald-950 text-xs sm:text-sm font-black flex items-center justify-between gap-2 shadow-sm animate-fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{quizUnlockToast}</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("assessment")}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shrink-0 cursor-pointer"
            >
              Start Quiz ➔
            </button>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* =========================================================================
              LEFT COLUMN: VIDEO PLAYER & LESSON CONTENT (8 Cols)
              ========================================================================= */}
          <div className="lg:col-span-8 space-y-6">
            {/* Course Information & Official WhatsApp Community Banner */}
            <div className="bg-white rounded-3xl p-5 sm:p-6 border border-emerald-300/80 shadow-md space-y-4 bg-gradient-to-br from-emerald-50/50 via-white to-amber-50/40">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-100">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200">
                    {language === "hi" ? "स्व-गति ई-लर्निंग पाठ्यक्रम" : "Self-Paced E-Learning LMS"}
                  </span>
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 mt-1">
                    {course.title[language] || course.title.en}
                  </h2>
                </div>

                {course.whatsappGroupUrl && (
                  <a
                    href={course.whatsappGroupUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-700 hover:to-green-700 text-white font-black text-xs sm:text-sm shadow-md flex items-center justify-center gap-2 transition-all transform hover:scale-105 shrink-0 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Join WhatsApp Group</span>
                  </a>
                )}
              </div>

              {/* LMS Course Summary: Level, Duration & Certificate Rule */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-700">
                <div className="flex items-center gap-2 bg-white/80 p-2.5 rounded-xl border border-slate-200">
                  <BookOpen className="w-4 h-4 text-sky-600 shrink-0" />
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase">Difficulty Level</p>
                    <p className="font-bold text-slate-900 truncate">{course.level || "Beginner"}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 bg-white/80 p-2.5 rounded-xl border border-slate-200">
                  <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase">Duration &amp; Sessions</p>
                    <p className="font-bold text-slate-900 truncate">
                      {course.duration || "4 Hours"} • {course.lessons.length} Sessions
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 bg-white/80 p-2.5 rounded-xl border border-slate-200">
                  <Award className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase">Passing Rule</p>
                    <p className="font-bold text-slate-900 truncate">70%+ Per Session</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Protected LMS Video Player (Anti-Skip, Auto-Pause, Attendance Check & Link Protection) */}
            <ProtectedVideoPlayer
              courseId={course.id}
              sessionIndex={activeLessonIndex}
              sessionTitle={activeLesson.title[language] || activeLesson.title.en}
              studentEmail={studentEmail}
              isAdminPreview={accessState === "admin_preview"}
              allowSkipAhead={accessState === "admin_preview"}
              fallbackRef={activeLesson.videoUrl}
              initialMaxWatchedTime={activeWatchRecord?.maxWatchedTime || 0}
              initiallyVideoCompleted={isCurrentSessionVideoCompleted}
              onWatchProgress={handleWatchProgress}
            />

            {/* Lesson Title & Quiz Gate Action */}
            <div className="bg-[#FFFDF8] rounded-3xl p-5 sm:p-7 border border-amber-200/90 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-amber-100">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    <span className="text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                      {language === "hi"
                        ? `सत्र ${activeLessonIndex + 1}`
                        : `Session ${activeLessonIndex + 1}`}
                    </span>
                    <span className="text-xs text-gray-500 font-medium flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                      {activeLesson.duration}
                    </span>
                    {isCurrentSessionPassed && (
                      <span className="text-[11px] text-emerald-800 font-black bg-emerald-100 px-2.5 py-0.5 rounded-full border border-emerald-300">
                        ✓ Passed ({progress.sessionScores[activeLesson.id]?.percentage ?? 100}%)
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-gray-900 leading-snug">
                    {activeLesson.title[language] || activeLesson.title.en}
                  </h2>
                </div>

                {/* Action Button: Take Session Quiz or Locked Watch Progress */}
                <button
                  type="button"
                  onClick={handleOpenSessionQuiz}
                  className={`px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all transform active:scale-95 cursor-pointer shadow-sm shrink-0 ${
                    isCurrentSessionPassed
                      ? "bg-emerald-600 text-white hover:bg-emerald-700"
                      : isCurrentSessionVideoCompleted
                      ? "bg-amber-600 hover:bg-amber-700 text-white"
                      : "bg-stone-200 hover:bg-stone-300 text-stone-700 border border-stone-300"
                  }`}
                >
                  {isCurrentSessionPassed ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {language === "hi" ? "सत्र उत्तीर्ण ✓" : "Session Passed ✓"}
                      </span>
                    </>
                  ) : isCurrentSessionVideoCompleted ? (
                    <>
                      <HelpCircle className="w-4 h-4" />
                      <span>
                        {language === "hi"
                          ? "अगला सत्र खोलने हेतु क्विज़ दें (70%+)"
                          : "Take Session Quiz (70% to Unlock Next)"}
                      </span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4 text-amber-700" />
                      <span>
                        {language === "hi"
                          ? `क्विज़ लॉक (${activeWatchPercent}% देखा गया)`
                          : `Quiz Locked (${activeWatchPercent}% Watched)`}
                      </span>
                    </>
                  )}
                </button>
              </div>

              {/* Prev / Next Navigation Controls (Enforces 70% Pass Unlock) */}
              <div className="flex items-center justify-between text-xs sm:text-sm font-bold">
                <button
                  type="button"
                  disabled={activeLessonIndex === 0}
                  onClick={() => handleSelectSession(Math.max(0, activeLessonIndex - 1))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 text-gray-700 hover:bg-amber-50 hover:border-amber-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{language === "hi" ? "पिछला सत्र" : "Previous Session"}</span>
                </button>

                <span className="text-xs text-gray-500">
                  {activeLessonIndex + 1} / {course.lessons.length}
                </span>

                <button
                  type="button"
                  disabled={
                    activeLessonIndex === course.lessons.length - 1 || !nextSessionUnlocked
                  }
                  onClick={() => handleSelectSession(activeLessonIndex + 1)}
                  title={
                    !nextSessionUnlocked && activeLessonIndex < course.lessons.length - 1
                      ? `Pass Session ${activeLessonIndex + 1} Quiz (70%+) to unlock`
                      : ""
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 text-gray-700 hover:bg-amber-50 hover:border-amber-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {!nextSessionUnlocked && activeLessonIndex < course.lessons.length - 1 && (
                    <Lock className="w-3.5 h-3.5 text-amber-700" />
                  )}
                  <span>{language === "hi" ? "अगला सत्र" : "Next Session"}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Interactive Learning Tabs: Notes, Per-Session Quiz, Final Certificate */}
            <div className="bg-[#FFFDF8] rounded-3xl border border-amber-200/90 shadow-sm overflow-hidden">
              <div className="flex items-center border-b border-amber-200/80 bg-amber-50/50 p-2 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("notes")}
                  className={`flex-1 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    activeTab === "notes"
                      ? "bg-amber-600 text-white shadow-sm"
                      : "text-amber-900 hover:bg-amber-100/60"
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  <span>{language === "hi" ? "सत्र नोट्स" : "Lesson Notes"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenSessionQuiz}
                  className={`flex-1 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    activeTab === "assessment"
                      ? "bg-amber-600 text-white shadow-sm"
                      : "text-amber-900 hover:bg-amber-100/60"
                  }`}
                >
                  {isCurrentSessionVideoCompleted ? (
                    <HelpCircle className="w-4 h-4" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {language === "hi"
                      ? `सत्र ${activeLessonIndex + 1} क्विज़`
                      : `Session ${activeLessonIndex + 1} Quiz`}
                  </span>
                </button>

                {course.isCertificate !== false && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("certificate")}
                    className={`flex-1 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      activeTab === "certificate"
                        ? "bg-amber-600 text-white shadow-sm"
                        : "text-amber-900 hover:bg-amber-100/60"
                    }`}
                  >
                    <Award className="w-4 h-4" />
                    <span>{language === "hi" ? "अंतिम प्रमाण-पत्र" : "Final Certificate"}</span>
                  </button>
                )}
              </div>

              <div className="p-6 sm:p-8">
                {/* TAB 1: LESSON NOTES & SUMMARY */}
                {activeTab === "notes" && (
                  <div className="space-y-6">
                    <div className="space-y-2">
                      <h3 className="text-sm font-black text-amber-950 uppercase tracking-wider flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-amber-600" />
                        <span>
                          {language === "hi" ? "सत्र का सार (Summary)" : "Course Overview"}
                        </span>
                      </h3>
                      <p className="text-sm text-gray-700 leading-relaxed bg-amber-50/60 p-4 rounded-2xl border border-amber-200/60">
                        {activeLesson.summary[language] || activeLesson.summary.en}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-sm font-black text-amber-950 uppercase tracking-wider flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-amber-600" />
                        <span>
                          {language === "hi"
                            ? "मुख्य आध्यात्मिक सूत्र (Key Takeaways)"
                            : "Key Vedic Takeaways"}
                        </span>
                      </h3>
                      <ul className="space-y-2.5">
                        {(
                          activeLesson.keyTakeaways[language] ||
                          activeLesson.keyTakeaways.en ||
                          []
                        ).map((point, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2.5 text-xs sm:text-sm text-gray-800"
                          >
                            <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                              ✓
                            </span>
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Student Reflection Notebook */}
                    <div className="space-y-2 pt-4 border-t border-gray-100">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-black text-amber-950 uppercase tracking-wider">
                          {language === "hi"
                            ? "व्यक्तिगत साधना नोट्स / My Reflection Notebook"
                            : "My Personal Study Notes"}
                        </label>
                        {notesSaved && (
                          <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" />
                            {language === "hi" ? "सुरक्षित!" : "Saved locally!"}
                          </span>
                        )}
                      </div>
                      <textarea
                        rows={4}
                        value={studentNotes}
                        onChange={(e) => setStudentNotes(e.target.value)}
                        placeholder={
                          language === "hi"
                            ? "इस व्याख्यान से आपको क्या सीखने को मिला? अपने विचार यहाँ लिखें..."
                            : "Write your reflections, realizations, and questions here..."
                        }
                        className="w-full p-3.5 rounded-2xl border border-amber-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-200 outline-none text-xs sm:text-sm bg-white"
                      />
                      <div className="flex justify-between items-center pt-1">
                        <button
                          type="button"
                          onClick={handleOpenSessionQuiz}
                          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 ${
                            isCurrentSessionVideoCompleted
                              ? "bg-amber-600 hover:bg-amber-700 text-white"
                              : "bg-stone-200 text-stone-700 hover:bg-stone-300"
                          }`}
                        >
                          {!isCurrentSessionVideoCompleted && <Lock className="w-3.5 h-3.5" />}
                          <span>
                            {isCurrentSessionVideoCompleted
                              ? language === "hi"
                                ? `सत्र ${activeLessonIndex + 1} क्विज़ शुरू करें ➔`
                                : `Proceed to Session ${activeLessonIndex + 1} Quiz ➔`
                              : `Watch Complete Video to Unlock Quiz (${activeWatchPercent}%)`}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveNotes}
                          className="px-4 py-2 bg-stone-900 hover:bg-black text-white text-xs font-bold rounded-xl transition-all cursor-pointer"
                        >
                          {language === "hi" ? "नोट्स सहेजें" : "Save Notes"}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: PER-SESSION QUIZ (LOCKED UNTIL FULL SESSION WATCHED, 70% PASS TO UNLOCK NEXT) */}
                {activeTab === "assessment" && !isCurrentSessionVideoCompleted && (
                  <div className="p-6 sm:p-10 rounded-3xl bg-amber-50/70 border-2 border-dashed border-amber-300 text-center space-y-4">
                    <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center mx-auto shadow-inner">
                      <Lock className="w-7 h-7 text-amber-700" />
                    </div>
                    <h3 className="text-lg sm:text-xl font-black text-gray-900">
                      {language === "hi"
                        ? "पहले पूरा वीडियो सत्र देखें"
                        : `Complete Session ${activeLessonIndex + 1} Video to Unlock Quiz`}
                    </h3>
                    <p className="text-xs sm:text-sm text-gray-600 max-w-md mx-auto leading-relaxed">
                      {language === "hi"
                        ? "इस सत्र की क्विज़ तभी खुलेगी जब आप ऊपर दिया गया पूरा वीडियो सत्र ध्यानपूर्वक देख लेंगे। वीडियो को आगे बढ़ाना बंद किया गया है।"
                        : "To ensure genuine attendance, this session quiz unlocks automatically once you finish watching the full session video above."}
                    </p>
                    <div className="max-w-xs mx-auto space-y-1.5">
                      <div className="flex justify-between text-xs font-bold text-amber-900">
                        <span>Video Progress</span>
                        <span>{activeWatchPercent}% / 95% Required</span>
                      </div>
                      <div className="w-full h-2.5 bg-amber-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-amber-500 to-emerald-500 rounded-full transition-all duration-300"
                          style={{ width: `${activeWatchPercent}%` }}
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                      className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-black shadow-sm cursor-pointer"
                    >
                      ▲ Back to Video Player
                    </button>
                  </div>
                )}

                {activeTab === "assessment" && isCurrentSessionVideoCompleted && (
                  <div className="space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-amber-100">
                      <div>
                        <h3 className="text-lg font-black text-gray-900">
                          Session {activeLessonIndex + 1} Quiz:{" "}
                          {activeLesson.title[language] || activeLesson.title.en}
                        </h3>
                        <p className="text-xs text-gray-600 mt-0.5">
                          {language === "hi"
                            ? `अगला सत्र अनलॉक करने के लिए कम से कम ${PASSING_PERCENTAGE}% अंक प्राप्त करना अनिवार्य है। अनुत्तीर्ण होने पर आप पुनः प्रयास कर सकते हैं।`
                            : `Score at least ${PASSING_PERCENTAGE}% to pass this session and unlock the next one. You can retry anytime if you score below ${PASSING_PERCENTAGE}%.`}
                        </p>
                      </div>
                      <span className="text-[11px] font-black px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 shrink-0">
                        {sessionQuestions.length} Questions • Pass: {PASSING_PERCENTAGE}%
                      </span>
                    </div>

                    <div className="space-y-5">
                      {(() => {
                        const isHindiCourse = (course.courseLanguage || "English").toLowerCase() === "hindi";
                        const pickText = (val?: { en?: string; hi?: string }) =>
                          !val ? "" : isHindiCourse ? (val.hi || val.en || "") : (val.en || val.hi || "");

                        return sessionQuestions.map((q, qIdx) => {
                        const selected = quizAnswers[qIdx];
                        const isCorrect = selected === q.correctAnswer;

                        return (
                          <div
                            key={qIdx}
                            className={`p-5 rounded-2xl border transition-all ${
                              quizSubmitted
                                ? isCorrect
                                  ? "bg-emerald-50/60 border-emerald-300"
                                  : "bg-rose-50/60 border-rose-300"
                                : "bg-white border-amber-200/80 shadow-2xs"
                            }`}
                          >
                            <div className="mb-3">
                              <p className="font-bold text-sm text-gray-900">
                                {qIdx + 1}. {pickText(q.question)}
                              </p>
                            </div>

                            <div className="space-y-2">
                              {(["A", "B", "C", "D"] as const).map((optKey) => {
                                const isOptionSelected = selected === optKey;
                                const optObj = q.options[optKey];
                                const optText = pickText(optObj);
                                if (!optText) return null;

                                return (
                                  <label
                                    key={optKey}
                                    className={`flex items-start gap-3 p-3 rounded-xl border text-xs sm:text-sm cursor-pointer transition-all ${
                                      quizSubmitted
                                        ? optKey === q.correctAnswer
                                          ? "bg-emerald-100 text-emerald-950 border-emerald-400 font-bold"
                                          : isOptionSelected
                                          ? "bg-rose-100 text-rose-950 border-rose-300"
                                          : "bg-white/60 border-gray-200 text-gray-600"
                                        : isOptionSelected
                                        ? "bg-amber-100 text-amber-950 border-amber-500 font-bold"
                                        : "bg-white hover:bg-amber-50/60 border-gray-200 text-gray-800"
                                    }`}
                                  >
                                    <input
                                      type="radio"
                                      name={`session-q-${qIdx}`}
                                      checked={isOptionSelected}
                                      disabled={quizSubmitted}
                                      onChange={() =>
                                        setQuizAnswers({ ...quizAnswers, [qIdx]: optKey })
                                      }
                                      className="accent-amber-600 mt-1"
                                    />
                                    <div>
                                      <span className="font-black mr-1.5">{optKey}.</span>
                                      <span>{optText}</span>
                                    </div>
                                  </label>
                                );
                              })}
                            </div>

                            {quizSubmitted && pickText(q.explanation) && (
                              <div className="mt-3 pt-3 border-t border-gray-200/60 text-xs">
                                <span
                                  className={`font-bold ${
                                    isCorrect ? "text-emerald-700" : "text-rose-700"
                                  }`}
                                >
                                  {isCorrect
                                    ? (isHindiCourse ? "✓ सही उत्तर!" : "✓ Correct!")
                                    : (isHindiCourse ? `✗ गलत उत्तर (सही विकल्प: ${q.correctAnswer})` : `✗ Incorrect (Correct: ${q.correctAnswer})`)}
                                </span>
                                <p className="text-gray-700 mt-1">
                                  {pickText(q.explanation)}
                                </p>
                              </div>
                            )}
                          </div>
                        );
                      });
                      })()}
                    </div>

                    <div className="pt-4 border-t border-gray-100 space-y-4">
                      {quizSubmitted && quizResult ? (
                        <div
                          className={`p-4 rounded-2xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                            quizResult.passed
                              ? "bg-emerald-50 border-emerald-400 text-emerald-950"
                              : "bg-rose-50 border-rose-300 text-rose-950"
                          }`}
                        >
                          <div className="space-y-1">
                            <p className="text-sm sm:text-base font-black">
                              {quizResult.passed
                                ? `🎉 Passed! Score: ${quizResult.correct} / ${quizResult.total} (${quizResult.percentage}%)`
                                : `❌ Failed (${quizResult.percentage}% — Need ${PASSING_PERCENTAGE}% to Pass)`}
                            </p>
                            <p className="text-xs">
                              {quizResult.passed
                                ? activeLessonIndex < course.lessons.length - 1
                                  ? `Session ${activeLessonIndex + 2} is now unlocked!`
                                  : isEligibleForFinalCertificate
                                  ? "Congratulations! You have passed ALL sessions. Your Final Certificate is unlocked!"
                                  : "Session passed! Complete all remaining sessions to unlock your final certificate."
                                : `Score ${quizResult.correct}/${quizResult.total} (${quizResult.percentage}%). Review the session and click Retry Quiz below.`}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setQuizSubmitted(false);
                                setQuizAnswers({});
                                setQuizResult(null);
                              }}
                              className="px-4 py-2 rounded-xl border border-amber-300 bg-white hover:bg-amber-50 text-xs font-bold text-amber-900 flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>{quizResult.passed ? "Retake Quiz" : "Retry Quiz"}</span>
                            </button>

                            {quizResult.passed && activeLessonIndex < course.lessons.length - 1 && (
                              <button
                                type="button"
                                onClick={() => handleSelectSession(activeLessonIndex + 1)}
                                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1 cursor-pointer shadow-sm"
                              >
                                <span>Next Session (Session {activeLessonIndex + 2})</span>
                                <ChevronRight className="w-4 h-4" />
                              </button>
                            )}

                            {course.isCertificate !== false && isEligibleForFinalCertificate && (
                              <button
                                type="button"
                                onClick={() => setActiveTab("certificate")}
                                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black flex items-center gap-1 cursor-pointer shadow-sm"
                              >
                                <Award className="w-4 h-4" />
                                <span>View Final Certificate</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={Object.keys(quizAnswers).length < sessionQuestions.length}
                          onClick={handleSubmitSessionQuiz}
                          className="w-full sm:w-auto px-6 py-3 rounded-xl font-black text-xs sm:text-sm text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 transition-all shadow-sm cursor-pointer"
                        >
                          {language === "hi"
                            ? `सत्र ${activeLessonIndex + 1} क्विज़ जमा करें`
                            : `Submit Session ${activeLessonIndex + 1} Quiz`}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 3: SINGLE OFFICIAL COURSE COMPLETION CERTIFICATE */}
                {activeTab === "certificate" && (
                  <div className="space-y-6 text-center max-w-xl mx-auto py-4">
                    {isEligibleForFinalCertificate ? (
                      <div className="space-y-5">
                        <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-3xl mx-auto shadow-md">
                          🎓
                        </div>
                        <div>
                          <span className="text-xs font-black uppercase tracking-wider text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full border border-emerald-300">
                            {language === "hi"
                              ? "अंतिम प्रमाण-पत्र अनलॉक हुआ!"
                              : "Final Certificate Unlocked!"}
                          </span>
                          <h3 className="text-2xl font-black text-gray-900 mt-2">
                            {language === "hi"
                              ? "बधाई हो! आपने सभी सत्र उत्तीर्ण कर लिए हैं।"
                              : "Congratulations! You Passed All Sessions."}
                          </h3>
                          <p className="text-xs sm:text-sm text-gray-600 mt-1 max-w-md mx-auto">
                            Your single official Course Completion Certificate is ready below.
                          </p>
                        </div>

                        {/* Name input */}
                        <div className="max-w-xs mx-auto text-left space-y-1">
                          <label className="text-[11px] font-bold text-amber-950">
                            Name on Certificate:
                          </label>
                          <input
                            type="text"
                            value={studentName}
                            onChange={(e) => setStudentName(e.target.value)}
                            className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-amber-300 focus:border-amber-600 outline-none bg-white font-bold text-center text-gray-900"
                          />
                        </div>

                        {/* Certificate Card Preview */}
                        <div className="p-6 rounded-3xl bg-gradient-to-b from-[#FFFDF8] via-[#FFF9EE] to-[#FFF1D6] border-2 border-amber-400 shadow-xl space-y-3">
                          <div className="text-[10px] font-bold text-amber-800 tracking-widest uppercase">
                            SELFREALIZATION ACADEMY OF VEDIC STUDIES
                          </div>
                          <h4 className="text-lg font-black text-amber-950">
                            CERTIFICATE OF COMPLETION
                          </h4>
                          <p className="text-xs text-gray-600 italic">This is proudly presented to</p>
                          <p className="text-xl font-black text-[#5C2106] border-b border-amber-300 pb-2">
                            {studentName || "Devotee Seeker"}
                          </p>
                          <p className="text-xs text-gray-700">
                            for successfully passing all {course.lessons.length} sessions of{" "}
                            <strong>{course.title.en}</strong>
                          </p>
                          <p className="text-[10px] text-gray-500">
                            Issued on{" "}
                            {new Date().toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "long",
                              year: "numeric",
                            })}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="w-full sm:w-auto px-8 py-3 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white font-black text-sm rounded-xl shadow-lg shadow-amber-500/25 flex items-center justify-center gap-2 mx-auto cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                          <span>
                            {language === "hi"
                              ? "प्रमाण-पत्र डाउनलोड करें (PDF / Print)"
                              : "Download Certificate (PDF)"}
                          </span>
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4 p-6 sm:p-8 rounded-3xl bg-amber-50/50 border border-amber-200">
                        <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center text-2xl mx-auto">
                          🔒
                        </div>
                        <h3 className="text-lg font-black text-gray-900">
                          {language === "hi"
                            ? "अंतिम प्रमाण-पत्र अभी लॉक है"
                            : "Final Course Certificate Locked"}
                        </h3>
                        <p className="text-xs text-gray-600 max-w-sm mx-auto">
                          {language === "hi"
                            ? `इस पाठ्यक्रम का एकमात्र अंतिम प्रमाण-पत्र प्राप्त करने के लिए कृपया सभी ${course.lessons.length} सत्रों की क्विज़ में कम से कम ${PASSING_PERCENTAGE}% अंक प्राप्त करें।`
                            : `Only one final certificate is issued after you pass ALL ${course.lessons.length} sessions with ${PASSING_PERCENTAGE}%+ marks each.`}
                        </p>
                        <div className="text-xs font-black text-amber-900">
                          {passedCount} of {course.lessons.length} Sessions Passed ({progressPercentage}%)
                        </div>

                        {/* Session Pass Checklist */}
                        <div className="text-left space-y-1.5 max-w-sm mx-auto pt-2">
                          {course.lessons.map((l, i) => {
                            const passed = progress.passedSessionIds.includes(l.id);
                            const attempt = progress.sessionScores[l.id];
                            return (
                              <div
                                key={l.id}
                                className="flex items-center justify-between px-3 py-2 rounded-xl bg-white border border-amber-200/80 text-xs"
                              >
                                <span className="font-bold text-gray-800 truncate pr-2">
                                  {i + 1}. {l.title[language] || l.title.en}
                                </span>
                                <span
                                  className={`font-black shrink-0 ${
                                    passed ? "text-emerald-700" : "text-amber-700"
                                  }`}
                                >
                                  {passed
                                    ? `✓ ${attempt?.percentage ?? 100}%`
                                    : attempt
                                    ? `Failed (${attempt.percentage}%)`
                                    : "Pending"}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* =========================================================================
              RIGHT COLUMN: CURRICULUM PLAYLIST SIDEBAR (4 Cols)
              ========================================================================= */}
          <div
            className={`lg:col-span-4 space-y-5 ${
              mobileSidebarOpen ? "block" : "hidden lg:block"
            }`}
          >
            {/* Progress Card */}
            <div className="bg-[#FFFDF8] rounded-3xl p-6 border border-amber-200/90 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-900">
                  {language === "hi" ? "आपकी प्रगति" : "Your Course Progress"}
                </span>
                <span className="text-sm font-black text-emerald-700">
                  {progressPercentage}%
                </span>
              </div>

              <div className="w-full h-3 bg-amber-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 to-emerald-500 rounded-full transition-all duration-500"
                  style={{ width: `${progressPercentage}%` }}
                />
              </div>

              <p className="text-xs text-gray-500">
                {passedCount} of {course.lessons.length}{" "}
                {language === "hi" ? "सत्र उत्तीर्ण (70%+)" : "sessions passed (70%+)"}
              </p>
            </div>

            {/* Course Playlist Card (With Sequential 70% Quiz Locks) */}
            <div className="bg-[#FFFDF8] rounded-3xl p-5 sm:p-6 border border-amber-200/90 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-amber-100">
                <h3 className="text-sm font-black text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                  <PlayCircle className="w-4 h-4 text-amber-600" />
                  <span>{language === "hi" ? "पाठ्यक्रम अनुसूची" : "Course Curriculum"}</span>
                </h3>
                <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                  {course.lessons.length} {language === "hi" ? "सत्र" : "Sessions"}
                </span>
              </div>

              <div className="space-y-2">
                {course.lessons.map((lesson, idx) => {
                  const isCurrent = idx === activeLessonIndex;
                  const isPassed = progress.passedSessionIds.includes(lesson.id);
                  const unlocked = isSessionUnlocked(idx);
                  const attempt = progress.sessionScores[lesson.id];

                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => handleSelectSession(idx)}
                      className={`w-full p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                        !unlocked
                          ? "bg-stone-100/80 border-gray-200 text-gray-400 cursor-not-allowed"
                          : isCurrent
                          ? "bg-amber-100/90 border-amber-400 shadow-sm ring-1 ring-amber-400 cursor-pointer"
                          : isPassed
                          ? "bg-emerald-50/50 hover:bg-emerald-50 border-emerald-200 text-gray-800 cursor-pointer"
                          : "bg-white hover:bg-amber-50/60 border-amber-100 text-gray-700 cursor-pointer"
                      }`}
                    >
                      <div className="shrink-0 mt-0.5">
                        {!unlocked ? (
                          <div className="w-6 h-6 rounded-full bg-gray-200 text-gray-500 flex items-center justify-center text-xs">
                            <Lock className="w-3.5 h-3.5" />
                          </div>
                        ) : isPassed ? (
                          <div className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold shadow-xs">
                            ✓
                          </div>
                        ) : isCurrent ? (
                          <div className="w-6 h-6 rounded-full bg-amber-600 text-white flex items-center justify-center text-xs font-bold animate-pulse shadow-xs">
                            ▶
                          </div>
                        ) : (
                          <div className="w-6 h-6 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center text-xs font-bold">
                            {idx + 1}
                          </div>
                        )}
                      </div>

                      <div className="grow min-w-0">
                        <p
                          className={`text-xs sm:text-sm leading-snug truncate ${
                            !unlocked
                              ? "font-semibold text-gray-400"
                              : isCurrent
                              ? "font-black text-amber-950"
                              : "font-bold text-gray-900"
                          }`}
                        >
                          {lesson.title[language] || lesson.title.en}
                        </p>
                        <div className="flex items-center gap-2 mt-1 text-[11px] text-gray-500">
                          <span>{lesson.duration}</span>
                          {!unlocked && (
                            <span className="text-gray-400">• Locked (Pass Session {idx})</span>
                          )}
                          {unlocked && isPassed && (
                            <span className="font-bold text-emerald-700">
                              • Passed ({attempt?.percentage ?? 100}%)
                            </span>
                          )}
                          {unlocked && !isPassed && isCurrent && (
                            <span className="font-bold text-amber-700">• Playing Now</span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Instructor & Accreditation Info */}
            <div className="bg-[#FFFDF8] rounded-3xl p-5 border border-amber-200/90 shadow-sm space-y-2 text-xs">
              <span className="font-bold text-amber-900 uppercase tracking-wider block text-[10px]">
                {language === "hi" ? "मार्गदर्शक एवं संस्थान" : "Faculty & Academy"}
              </span>
              <p className="font-bold text-gray-900 text-sm">{course.instructor}</p>
              <p className="text-gray-500 leading-relaxed text-xs">
                {language === "hi"
                  ? "इंटरनेशनल सोसाइटी फॉर कृष्णा कॉन्शियसनेस (इस्कॉन) द्वारा प्रामाणिक वैदिक दर्शन अनुसार संचालित।"
                  : "Authentic Vedic philosophy presented according to the disciplic succession of Śrīla Prabhupāda."}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
