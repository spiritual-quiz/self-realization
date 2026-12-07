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
import { collection, getDocs, limit, query } from "firebase/firestore";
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
    return () => unsub();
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {enrolledCourses
            .filter((c) => (c.courseLanguage || "English").toLowerCase() === selectedCourseLang.toLowerCase())
            .map((c) => {
            const thumbUrl =
              resolveImageUrlByTag(c.thumbnail || c.image) ||
              c.thumbnail ||
              c.image ||
              "https://www.iskconpune.com/wp-content/uploads/2026/06/1-1024x683.png";
            return (
            <div
              key={c.id}
              className="bg-white rounded-3xl overflow-hidden border-2 border-emerald-500/75 ring-1 ring-amber-400/40 shadow-lg shadow-emerald-950/10 hover:border-amber-500 hover:shadow-xl transition-all flex flex-col justify-between"
            >
              <div>
                <div className="p-1.5 bg-gradient-to-r from-emerald-600 via-amber-400 to-teal-600">
                  <div className="relative w-full h-44 rounded-2xl bg-slate-900 overflow-hidden ring-1 ring-white/40">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={thumbUrl}
                      alt={typeof c.title === "object" ? (c.title[language] || c.title.en || c.title.hi) : c.title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />
                    {c.enrollmentStatus !== "approved" && (
                      <span
                        className={`absolute top-3 left-3 text-[11px] font-bold px-2.5 py-0.5 rounded-full border shadow-xs ${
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
                    <span className="absolute bottom-2.5 right-3 text-[11px] font-bold text-white bg-black/65 px-2.5 py-0.5 rounded-md flex items-center gap-1">
                      <Clock className="w-3 h-3 text-emerald-300" />
                      {c.duration || "Self-Paced"}
                    </span>
                  </div>
                </div>

                <div className="p-6 pb-4 space-y-3">
                <h3 className="text-base sm:text-lg font-black text-slate-900 line-clamp-2">
                  {typeof c.title === "object" ? (c.title[language] || c.title.en || c.title.hi) : c.title}
                </h3>

                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                  {typeof c.desc === "object" ? (c.desc[language] || c.desc.en || c.desc.hi) : c.desc}
                </p>

                {/* Progress Bar */}
                <div className="pt-2 space-y-1.5">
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
              <div className="px-6 pb-6 pt-3 border-t border-slate-100">
                {c.enrollmentStatus === "approved" ? (
                  <Link
                    href={`/courses/${c.id}`}
                    className="w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-black text-white bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 shadow-md shadow-emerald-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <PlayCircle className="w-4 h-4 text-emerald-200" />
                    <span>{c.progressPercent > 0 ? (language === "hi" ? "अध्ययन जारी रखें ▶" : "Resume Learning ▶") : (language === "hi" ? "प्रारंभ करें ▶" : "Start Course ▶")}</span>
                  </Link>
                ) : (
                  <div className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 text-center">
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

    </div>
  );
}
