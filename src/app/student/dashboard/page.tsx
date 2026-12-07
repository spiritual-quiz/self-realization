"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import { 
  BookOpen, 
  PlayCircle, 
  Award, 
  Clock, 
  CheckCircle2, 
  LogOut, 
  User, 
  Sparkles, 
  ArrowRight,
  RotateCcw
} from "lucide-react";
import LotusAccent from "@/components/devotional/LotusAccent";
import { LMS_COURSES } from "@/lib/coursesData";
import { resolveImageUrlByTag, fetchImageLibraryFromFirestore } from "@/lib/imageLibrary";
import { db } from "@/lib/firebase/client";
import { collection, getDocs, limit, query, onSnapshot } from "firebase/firestore";
import { getDeletedQuizIds, subscribeToCatalogSync } from "@/lib/catalogSync";
import { getCardAccent, getLocalizedQuizText } from "@/lib/cardAccents";
import {
  fetchEnrollmentsByEmail,
  fetchCourseProgress,
  subscribeEnrollmentsByEmail,
  LMSEnrollmentRecord,
} from "@/lib/lmsEnrollments";
import { getStoredLmsLanguages, fetchLmsLanguagesFromFirestore } from "@/lib/lmsLanguages";

export default function StudentDashboardPage() {
  const { language } = useLanguage();
  const router = useRouter();
  const [studentSession, setStudentSession] = useState<{ name: string; email: string } | null>(null);
  const [enrolledCourses, setEnrolledCourses] = useState<any[]>([]);
  const [studentQuizzes, setStudentQuizzes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [lmsLanguages, setLmsLanguages] = useState<string[]>(() => getStoredLmsLanguages());
  const [selectedCourseLang, setSelectedCourseLang] = useState<string>("English");

  useEffect(() => {
    const sessionStr = localStorage.getItem("sr_student_session");
    if (!sessionStr) {
      router.push("/login");
      return;
    }

    let parsedSession: { name: string; email: string } | null = null;
    try {
      parsedSession = JSON.parse(sessionStr);
      setStudentSession(parsedSession);
    } catch (e) {
      router.push("/login");
      return;
    }

    if (!parsedSession?.email) {
      router.push("/login");
      return;
    }

    async function loadStudentDashboard(email: string) {
      setLoading(true);
      try {
        await fetchImageLibraryFromFirestore().catch(() => {});
        fetchLmsLanguagesFromFirestore().then(setLmsLanguages).catch(() => {});
        const enrollments: LMSEnrollmentRecord[] = await fetchEnrollmentsByEmail(email);

        // Fetch courses from Firestore first, fallback to localStorage
        let availableCourses: any[] = [];
        const deletedList: string[] = JSON.parse(localStorage.getItem("sr_deleted_courses") || "[]");
        try {
          const snap = await getDocs(query(collection(db, "courses"), limit(50)));
          snap.forEach((d) => {
            if (!deletedList.includes(d.id)) availableCourses.push({ id: d.id, ...d.data() });
          });
        } catch (e) {}

        if (availableCourses.length === 0) {
          const customC = localStorage.getItem("sr_custom_courses") || localStorage.getItem("sr_lms_courses");
          if (customC) {
            try {
              const parsedCustom: any[] = JSON.parse(customC);
              availableCourses = parsedCustom.filter((c) => !deletedList.includes(c.id));
            } catch (e) {}
          } else {
            availableCourses = LMS_COURSES.filter((c) => !deletedList.includes(c.id));
          }
        }

        // Only display courses this student registered for (approved / pending / rejected)
        const enriched: any[] = [];
        for (const enr of enrollments) {
          const matchedCourse = availableCourses.find((c) => c.id === enr.courseId) || {
            id: enr.courseId,
            courseLanguage: enr.courseLanguage || "English",
            title: { en: enr.courseTitle, hi: enr.courseTitle },
            desc: { en: "", hi: "" },
            price: "Free Access",
            duration: "Self-Paced",
          };
          const progress = await fetchCourseProgress(email, enr.courseId);
          const totalLessons = matchedCourse.lessons
            ? matchedCourse.lessons.length
            : matchedCourse.modules
            ? matchedCourse.modules.length
            : 1;
          const passedCount = progress.passedSessionIds.length;
          const percent = totalLessons > 0 ? Math.min(100, Math.round((passedCount / totalLessons) * 100)) : 0;

          enriched.push({
            ...matchedCourse,
            enrollmentStatus: enr.status,
            completedCount: passedCount,
            totalLessons,
            progressPercent: percent,
          });
        }

        setEnrolledCourses(enriched);
        if (enriched.length > 0) {
          setSelectedCourseLang(enriched[0].courseLanguage || "English");
        }
      } finally {
        setLoading(false);
      }
    }

    loadStudentDashboard(parsedSession.email);
    const unsub = subscribeEnrollmentsByEmail(parsedSession.email, () => {
      loadStudentDashboard(parsedSession!.email);
    });

    // Subscribe to published Quizzes so newly uploaded quizzes are visible in Student Dashboard
    let unsubQuizzes: (() => void) | null = null;
    try {
      const qQuery = query(collection(db, "quizzes"), limit(100));
      unsubQuizzes = onSnapshot(
        qQuery,
        (snap) => {
          const deletedQuizIds = getDeletedQuizIds();
          const list: any[] = [];
          snap.forEach((d) => {
            const data = d.data();
            if (!deletedQuizIds.includes(d.id) && !deletedQuizIds.includes(data.id)) {
              list.push({ ...data, id: d.id });
            }
          });
          try {
            const rawSaved = localStorage.getItem("sr_custom_quizzes");
            if (rawSaved) {
              const parsed = JSON.parse(rawSaved);
              if (Array.isArray(parsed)) {
                parsed.forEach((lq: any) => {
                  if (!deletedQuizIds.includes(lq.id) && !list.some((q) => q.id === lq.id)) {
                    list.push(lq);
                  }
                });
              }
            }
          } catch (e) {}
          list.sort((a, b) => {
            const ta = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : new Date(a.createdAt || 0).getTime();
            const tb = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : new Date(b.createdAt || 0).getTime();
            return tb - ta;
          });
          setStudentQuizzes(list);
        },
        () => {}
      );
    } catch (e) {}

    const unsubCatalog = subscribeToCatalogSync(() => {
      loadStudentDashboard(parsedSession!.email);
    });

    return () => {
      unsub();
      if (unsubQuizzes) unsubQuizzes();
      unsubCatalog();
    };
  }, [router]);

  // Only expose language tabs for languages this student actually registered for
  const registeredLanguages = useMemo(() => {
    const seen = new Map<string, string>();
    enrolledCourses.forEach((c) => {
      const lang = (c.courseLanguage || "English").trim() || "English";
      const key = lang.toLowerCase();
      if (!seen.has(key)) seen.set(key, lang);
    });
    const ordered = lmsLanguages.filter((l) => seen.has(l.toLowerCase()));
    seen.forEach((origLang, key) => {
      if (!ordered.some((o) => o.toLowerCase() === key)) {
        ordered.push(origLang);
      }
    });
    return ordered;
  }, [enrolledCourses, lmsLanguages]);

  useEffect(() => {
    if (registeredLanguages.length === 0) return;
    const stillValid = registeredLanguages.some(
      (l) => l.toLowerCase() === selectedCourseLang.toLowerCase()
    );
    if (!stillValid) {
      setSelectedCourseLang(registeredLanguages[0]);
    }
  }, [registeredLanguages, selectedCourseLang]);

  const handleLogout = () => {
    localStorage.removeItem("sr_student_session");
    router.push("/login");
  };

  if (!studentSession) return null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-10">
      
      {/* Top Banner / Welcome Bar */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-emerald-500/30 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400/20 to-emerald-500/20 border border-emerald-400/60 flex items-center justify-center text-emerald-800 text-2xl font-black shadow-inner">
            <User className="w-7 h-7 text-emerald-700" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                {language === "hi" ? "विद्यार्थी डैशबोर्ड" : "Active Student"}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900">
              {language === "hi" ? `हरे कृष्ण, ${studentSession.name}!` : `Hare Krishna, ${studentSession.name}!`}
            </h1>
            <p className="text-xs text-slate-500 font-mono mt-0.5">
              {studentSession.email}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <Link
            href="/courses"
            className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 transition-colors flex items-center gap-1.5"
          >
            <BookOpen className="w-4 h-4 text-emerald-700" />
            <span>{language === "hi" ? "सभी पाठ्यक्रम" : "Course Catalog"}</span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold text-slate-600 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{language === "hi" ? "लॉगआउट" : "Sign Out"}</span>
          </button>
        </div>
      </div>

      {/* Enrolled Courses Progress Grid */}
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h2 className="text-lg sm:text-xl font-black text-slate-900 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-emerald-600" />
            <span>{language === "hi" ? "मेरे अध्ययनरत पाठ्यक्रम" : "My Enrolled Courses & Progress"}</span>
          </h2>

          {/* Horizontal Language Filter Menu — restricted strictly to registered course language(s) */}
          {registeredLanguages.length > 0 && (
            <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-white border border-emerald-500/30 shadow-xs">
              {registeredLanguages.map((langOpt) => {
                const langCount = enrolledCourses.filter(
                  (c) => (c.courseLanguage || "English").toLowerCase() === langOpt.toLowerCase()
                ).length;
                const isSelected = selectedCourseLang.toLowerCase() === langOpt.toLowerCase();
                return (
                  <button
                    key={langOpt}
                    type="button"
                    onClick={() => setSelectedCourseLang(langOpt)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                      isSelected
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "text-slate-700 hover:bg-emerald-50 hover:text-emerald-800"
                    }`}
                  >
                    <span>{langOpt}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                        isSelected ? "bg-white/20 text-white" : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {langCount}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {loading ? (
          <div className="bg-white rounded-3xl p-10 border border-slate-200 text-center text-sm font-bold text-slate-600">
            Loading your approved course...
          </div>
        ) : enrolledCourses.filter((c) => (c.courseLanguage || "English").toLowerCase() === selectedCourseLang.toLowerCase()).length === 0 ? (
          <div className="bg-white rounded-3xl p-10 border border-slate-200 text-center space-y-4">
            <p className="text-sm font-bold text-slate-700">
              {enrolledCourses.length === 0
                ? (language === "hi"
                    ? "आपने अभी तक किसी ई-लर्निंग पाठ्यक्रम में नामांकन नहीं किया है।"
                    : "You have not enrolled in an E-Learning LMS course yet.")
                : `No ${selectedCourseLang} course found in your enrollments.`}
            </p>
            <Link
              href="/courses"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-black hover:bg-emerald-700"
            >
              <span>Browse E-Learning Courses</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {enrolledCourses
            .filter((c) => (c.courseLanguage || "English").toLowerCase() === selectedCourseLang.toLowerCase())
            .map((c, idx) => {
            const thumbUrl =
              resolveImageUrlByTag(c.thumbnail || c.image) ||
              c.thumbnail ||
              c.image ||
              "https://www.iskconpune.com/wp-content/uploads/2026/06/1-1024x683.png";
            const accent = getCardAccent(idx);
            return (
            <div
              key={c.id}
              style={accent.cardStyle}
              className={`bg-white rounded-2xl overflow-hidden ${accent.cardBorder} ${accent.cardAura} transition-all flex flex-col justify-between group`}
            >
              <div>
                <div className={`p-1.5 ${accent.thumbFrame}`}>
                  <div className="relative w-full aspect-video rounded-xl bg-slate-900 overflow-hidden ring-1 ring-white/50">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={thumbUrl}
                      alt={typeof c.title === "object" ? (c.title[language] || c.title.en || c.title.hi) : c.title}
                      className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent pointer-events-none" />
                    {c.enrollmentStatus !== "approved" && (
                      <span
                        className={`absolute top-2 left-2 text-[10px] font-bold px-2 py-0.5 rounded-full border shadow-xs ${
                          c.enrollmentStatus === "rejected"
                            ? "bg-rose-600 text-white border-rose-400"
                            : "bg-amber-500 text-white border-amber-300"
                        }`}
                      >
                        {c.enrollmentStatus === "rejected"
                          ? "❌ Declined"
                          : "⏳ Pending Approval"}
                      </span>
                    )}
                    <span className="absolute bottom-2 right-2 text-[10px] font-bold text-white bg-black/65 px-2 py-0.5 rounded-md flex items-center gap-1">
                      <Clock className="w-3 h-3 text-emerald-300" />
                      {c.duration || "Self-Paced"}
                    </span>
                  </div>
                </div>

                <div className="p-4 pb-3 space-y-2">
                <h3 className={`text-base font-black line-clamp-2 transition-colors ${accent.titleColor}`}>
                  {typeof c.title === "object" ? (c.title[language] || c.title.en || c.title.hi) : c.title}
                </h3>

                <p className="text-xs text-slate-600 line-clamp-2 leading-snug">
                  {typeof c.desc === "object" ? (c.desc[language] || c.desc.en || c.desc.hi) : c.desc}
                </p>

                {/* Progress Bar */}
                <div className="pt-1 space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                    <span>{language === "hi" ? "प्रगति:" : "Progress:"}</span>
                    <span className="text-emerald-700 font-black">{c.progressPercent}%</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all duration-500"
                      style={{ width: `${c.progressPercent}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-slate-500">
                    {c.completedCount} of {c.totalLessons} {language === "hi" ? "सत्र उत्तीर्ण (70%+)" : "Sessions Passed (70%+)"}
                  </p>
                </div>
                </div>
              </div>

              {/* Action Button */}
              <div className="px-4 pb-4 pt-2 border-t border-slate-100">
                {c.enrollmentStatus === "approved" ? (
                  <Link
                    href={`/courses/${c.id}`}
                    className="w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-black text-white bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 shadow-md shadow-emerald-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <PlayCircle className="w-4 h-4 text-emerald-200" />
                    <span>{c.progressPercent > 0 ? (language === "hi" ? "अध्ययन जारी रखें ▶" : "Resume Learning ▶") : (language === "hi" ? "प्रारंभ करें ▶" : "Start Course ▶")}</span>
                  </Link>
                ) : (
                  <div className="w-full py-2 px-3 rounded-xl text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 text-center">
                    {c.enrollmentStatus === "rejected"
                      ? "Access Not Approved"
                      : "Waiting for Admin Approval"}
                  </div>
                )}
              </div>
            </div>
          )})}
        </div>
        )}
      </div>

      {/* Published Quizzes Section (Visible Directly in Student Dashboard) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg sm:text-xl font-black text-slate-900 flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-600" />
            <span>{language === "hi" ? "उपलब्ध वैदिक प्रश्नोत्तरी" : "Available Vedic Quizzes"}</span>
          </h2>
          <Link
            href="/quiz"
            className="text-xs font-bold text-amber-700 hover:text-amber-900 flex items-center gap-1"
          >
            <span>{language === "hi" ? "सभी क्विज़ देखें" : "View All Quizzes"}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {studentQuizzes.length === 0 ? (
          <div className="bg-white rounded-2xl p-6 border border-slate-200 text-center text-xs text-slate-500">
            {language === "hi" ? "वर्तमान में कोई क्विज़ उपलब्ध नहीं है।" : "No quizzes uploaded yet."}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {studentQuizzes.map((q, idx) => {
              const titleStr = getLocalizedQuizText(
                q.title,
                language,
                language === "hi" ? "वैदिक प्रश्नोत्तरी" : "Vedic Quiz"
              );
              const descStr = getLocalizedQuizText(
                q.description,
                language,
                language === "hi"
                  ? "अपने आध्यात्मिक ज्ञान का परीक्षण करें और तुरंत सत्यापित प्रमाण-पत्र प्राप्त करें।"
                  : "Test your spiritual knowledge and earn an instant verifiable certificate."
              );
              const questionsCount = q.questionCount || q.questions?.length || 10;
              const imgUrl = resolveImageUrlByTag(q.image || q.imageUrl || "krishna");
              const accent = getCardAccent(idx);

              return (
                <div
                  key={q.id}
                  style={accent.cardStyle}
                  className={`bg-white rounded-2xl overflow-hidden ${accent.cardBorder} ${accent.cardAura} transition-all flex flex-col justify-between group`}
                >
                  <div>
                    <div className={`p-1.5 ${accent.thumbFrame}`}>
                      <div className="relative w-full aspect-video rounded-xl bg-slate-900 overflow-hidden ring-1 ring-white/50">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={imgUrl}
                          alt={titleStr}
                          className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent pointer-events-none" />
                        <span className="absolute bottom-2 right-2 text-[10px] font-bold text-amber-200 bg-black/65 px-2 py-0.5 rounded-md border border-amber-400/30">
                          {q.category || (language === "hi" ? "वैदिक क्विज़" : "Vedic Quiz")}
                        </span>
                      </div>
                    </div>

                    <div className="p-4 pb-3 space-y-1.5">
                      <h3 className={`text-base font-black line-clamp-2 transition-colors ${accent.titleColor}`}>
                        {titleStr}
                      </h3>
                      <p className="text-xs text-slate-600 leading-snug line-clamp-2">
                        {descStr}
                      </p>
                      <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-100 text-slate-600 font-semibold">
                        <span>{questionsCount} {language === "hi" ? "प्रश्न" : "Questions"}</span>
                        <span className="text-emerald-700 font-bold">
                          {language === "hi"
                            ? `कुल अंक: ${q.totalMarks || questionsCount * 10}`
                            : `Total Marks: ${q.totalMarks || questionsCount * 10}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="px-4 pb-4 pt-2 border-t border-slate-100">
                    <Link
                      href={`/quiz/play?id=${q.id}`}
                      className="w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-black text-white bg-gradient-to-r from-amber-600 via-orange-500 to-amber-600 hover:from-emerald-600 hover:to-teal-600 shadow-md shadow-amber-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>{language === "hi" ? "क्विज़ खेलें" : "Start Quiz Play"}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
}
