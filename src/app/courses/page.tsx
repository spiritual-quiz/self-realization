"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { 
  BookOpen, 
  PlayCircle, 
  Clock, 
  Award, 
  CheckCircle, 
  Search, 
  ChevronDown, 
  ChevronUp, 
  Sparkles,
  FileText,
  Lock,
  ArrowRight,
  MessageCircle
} from "lucide-react";
import LotusAccent from "@/components/devotional/LotusAccent";
import { db } from "@/lib/firebase/client";
import { collection, query, limit, onSnapshot } from "firebase/firestore";
import { subscribeToCatalogSync, getDeletedCourseIds } from "@/lib/catalogSync";
import {
  resolveImageUrlByTag,
  fetchImageLibraryFromFirestore,
  subscribeImageLibrary,
} from "@/lib/imageLibrary";
import { fetchEnrollmentsByEmail, LMSEnrollmentRecord } from "@/lib/lmsEnrollments";
import { getStoredLmsLanguages, fetchLmsLanguagesFromFirestore } from "@/lib/lmsLanguages";
import { getCardAccent } from "@/lib/cardAccents";

// Zero hardcoded courses: 100% database-driven from Firestore
const DEFAULT_COURSES: any[] = [];

export default function CoursesCataloguePage() {
  const { t, language } = useLanguage();
  const [, setImageLibTick] = useState(0);
  const [courses, setCourses] = useState<any[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const deletedList = getDeletedCourseIds();
        const localC = localStorage.getItem("sr_custom_courses") || localStorage.getItem("sr_lms_courses");
        if (localC !== null) {
          const parsed = JSON.parse(localC);
          if (Array.isArray(parsed)) {
            return parsed.filter((c: any) => !deletedList.includes(c.id));
          }
        }
      } catch (e) {}
    }
    return [];
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | "free" | "paid">("all");
  const [expandedCourse, setExpandedCourse] = useState<string | null>(null);
  const [studentEnrollments, setStudentEnrollments] = useState<LMSEnrollmentRecord[]>([]);
  const [lmsLanguages, setLmsLanguages] = useState<string[]>(() => getStoredLmsLanguages());
  const [selectedCourseLang, setSelectedCourseLang] = useState<string>("English");

  useEffect(() => {
    const unsubImages = subscribeImageLibrary(() => setImageLibTick((n) => n + 1));
    fetchImageLibraryFromFirestore()
      .then(() => setImageLibTick((n) => n + 1))
      .catch(() => {});
    fetchLmsLanguagesFromFirestore().then(setLmsLanguages).catch(() => {});
    try {
      const sessionRaw = localStorage.getItem("sr_student_session");
      if (sessionRaw) {
        const parsed = JSON.parse(sessionRaw);
        if (parsed?.email) {
          fetchEnrollmentsByEmail(parsed.email).then(setStudentEnrollments);
        }
      }
    } catch (e) {}
    return () => {
      unsubImages();
    };
  }, []);

  useEffect(() => {
    let unsubSnapshot: (() => void) | null = null;

    try {
      const q = query(collection(db, "courses"), limit(50));
      unsubSnapshot = onSnapshot(q, (snap) => {
        const deletedList = getDeletedCourseIds();
        const list: any[] = [];
        snap.forEach((d) => {
          if (!deletedList.includes(d.id)) {
            list.push({ id: d.id, ...d.data() });
          }
        });

        if (list.length > 0) {
          setCourses(list);
          localStorage.setItem("sr_custom_courses", JSON.stringify(list));
          localStorage.setItem("sr_lms_courses", JSON.stringify(list));
        } else {
          setCourses([]);
          localStorage.setItem("sr_custom_courses", JSON.stringify([]));
          localStorage.setItem("sr_lms_courses", JSON.stringify([]));
        }
      }, (err) => {
        console.warn("Firestore courses onSnapshot notice:", err);
      });
    } catch (e) {
      console.warn("courses onSnapshot error:", e);
    }

    // Instant cross-tab and intra-window synchronization
    const unsubSync = subscribeToCatalogSync(() => {
      try {
        const deletedList = getDeletedCourseIds();
        const localC = localStorage.getItem("sr_custom_courses") || localStorage.getItem("sr_lms_courses");
        if (localC !== null) {
          const parsed = JSON.parse(localC);
          if (Array.isArray(parsed)) {
            setCourses(parsed.filter((c: any) => !deletedList.includes(c.id)));
          }
        }
      } catch (e) {}
    });

    return () => {
      if (unsubSnapshot) unsubSnapshot();
      unsubSync();
    };
  }, []);

  const getLocalized = (val: any, courseLang?: string) => {
    if (!val) return "";
    if (typeof val === "string") return val;
    if (courseLang) {
      if (courseLang.toLowerCase() === "hindi") return val.hi || val.en || "";
      return val.en || val.hi || "";
    }
    return val[language] || val.en || val.hi || "";
  };

  // Restrict visible language options:
  // - If student is logged in and registered for courses, show ONLY their registered language(s)
  // - Otherwise (visitor browsing), show ONLY languages that have at least one published course
  const visibleCourseLanguages = useMemo(() => {
    if (studentEnrollments.length > 0) {
      const regMap = new Map<string, string>();
      studentEnrollments.forEach((enr) => {
        const matched = courses.find((c) => c.id === enr.courseId);
        const lang = (enr.courseLanguage || matched?.courseLanguage || "English").trim() || "English";
        const key = lang.toLowerCase();
        if (!regMap.has(key)) regMap.set(key, lang);
      });
      const ordered = lmsLanguages.filter((l) => regMap.has(l.toLowerCase()));
      regMap.forEach((origLang, key) => {
        if (!ordered.some((o) => o.toLowerCase() === key)) ordered.push(origLang);
      });
      return ordered;
    }

    const availableSet = new Set(
      courses.map((c) => (c.courseLanguage || "English").trim().toLowerCase())
    );
    return lmsLanguages.filter((l) => availableSet.has(l.toLowerCase()));
  }, [studentEnrollments, courses, lmsLanguages]);

  useEffect(() => {
    if (visibleCourseLanguages.length === 0) return;
    const stillValid = visibleCourseLanguages.some(
      (l) => l.toLowerCase() === selectedCourseLang.toLowerCase()
    );
    if (!stillValid) {
      setSelectedCourseLang(visibleCourseLanguages[0]);
    }
  }, [visibleCourseLanguages, selectedCourseLang]);

  const coursesInSelectedLang = courses.filter(
    (c) => (c.courseLanguage || "English").toLowerCase() === selectedCourseLang.toLowerCase()
  );

  const filteredCourses = coursesInSelectedLang.filter((c) => {
    const matchesCategory = 
      categoryFilter === "all" ? true :
      categoryFilter === "free" ? !c.isPaid :
      c.isPaid;

    const titleStr = getLocalized(c.title, c.courseLanguage).toLowerCase();
    const descStr = getLocalized(c.desc, c.courseLanguage).toLowerCase();
    const matchesSearch = titleStr.includes(searchQuery.toLowerCase()) || descStr.includes(searchQuery.toLowerCase());

    return matchesCategory && matchesSearch;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
      
      {/* Title & Banner */}
      <div className="text-center max-w-3xl mx-auto space-y-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 bg-amber-100/80 px-3 py-0.5 rounded-full border border-amber-300">
          {language === "hi" ? "व्यवस्थित ऑनलाइन शिक्षा" : "Self-Paced E-Learning LMS"}
        </span>
        <h1 className="text-2xl sm:text-4xl font-black text-gray-900 tracking-tight">
          {t.nav.courses}
        </h1>
        <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
          {language === "hi"
            ? "प्रमाणित वीडियो व्याख्यान, अध्यायवार मूल्यांकन और तुरंत डाउनलोड होने वाले प्रमाण-पत्रों के साथ अपनी गति से सीखें।"
            : "Study systematic Vedic knowledge at your own pace with structured video modules, lesson assessments, and verifiable certificates."}
        </p>
      </div>

      {/* Horizontal Course Language Menu — shows only registered / active course languages */}
      {visibleCourseLanguages.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2 max-w-4xl mx-auto">
          <div className="inline-flex flex-wrap items-center justify-center gap-1.5 p-1.5 rounded-2xl bg-white border-2 border-amber-300 shadow-sm">
            {visibleCourseLanguages.map((langOption) => {
              const langCount = courses.filter(
                (c) => (c.courseLanguage || "English").toLowerCase() === langOption.toLowerCase()
              ).length;
              const isSelected = selectedCourseLang.toLowerCase() === langOption.toLowerCase();
              return (
                <button
                  key={langOption}
                  type="button"
                  onClick={() => setSelectedCourseLang(langOption)}
                  className={`px-5 py-2 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer flex items-center gap-2 ${
                    isSelected
                      ? "bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-md"
                      : "text-slate-700 hover:bg-amber-50 hover:text-amber-900"
                  }`}
                >
                  <span>{langOption}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${
                      isSelected ? "bg-white/25 text-white" : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {langCount}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Search and Category Filter Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 max-w-4xl mx-auto">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={language === "hi" ? "पाठ्यक्रम खोजें..." : "Search courses..."}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-200 outline-hidden text-sm bg-white"
          />
        </div>

        <div className="inline-flex p-1.5 rounded-2xl bg-white border border-emerald-500/30 w-full sm:w-auto justify-center shadow-xs">
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              categoryFilter === "all" ? "bg-emerald-600 text-white shadow-sm" : "text-slate-700 hover:text-emerald-700"
            }`}
          >
            {language === "hi" ? "सभी" : "All"} ({coursesInSelectedLang.length})
          </button>
          <button
            type="button"
            onClick={() => setCategoryFilter("free")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              categoryFilter === "free" ? "bg-emerald-600 text-white shadow-sm" : "text-slate-700 hover:text-emerald-700"
            }`}
          >
            {language === "hi" ? "निःशुल्क पाठ्यक्रम" : "Free Courses"}
          </button>
          <button
            type="button"
            onClick={() => setCategoryFilter("paid")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              categoryFilter === "paid" ? "bg-emerald-600 text-white shadow-sm" : "text-slate-700 hover:text-emerald-700"
            }`}
          >
            {language === "hi" ? "सर्टिफाइड सेमिनार" : "Certified"}
          </button>
        </div>
      </div>

      {/* Courses Cards Grid (Matching Exact Uploaded Reference Design) */}
      {filteredCourses.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 border border-amber-200/70 text-center max-w-xl mx-auto shadow-sm space-y-4">
          <BookOpen className="w-12 h-12 text-amber-600 mx-auto opacity-70" />
          <h3 className="text-xl font-bold text-gray-900">
            {language === "hi" ? "कोई पाठ्यक्रम उपलब्ध नहीं है" : "No Courses Available"}
          </h3>
          <p className="text-sm text-gray-600">
            {language === "hi"
              ? "वर्तमान में कोई ई-लर्निंग पाठ्यक्रम सक्रिय नहीं है। नए पाठ्यक्रम शीघ्र जोड़े जाएंगे।"
              : "No e-learning courses are currently active. Please check back soon or explore our live ongoing classes."}
          </p>
          <div className="pt-2">
            <Link
              href="/live-classes"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-all shadow-md shadow-emerald-600/20"
            >
              <Sparkles className="w-4 h-4" />
              <span>{language === "hi" ? "लाइव कक्षाएं देखें" : "Explore Live Classes"}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 sm:gap-8 max-w-7xl mx-auto">
        {filteredCourses.map((c, idx) => {
          const isExpanded = expandedCourse === c.id;
          const accent = getCardAccent(idx);

          return (
            <div
              key={c.id}
              style={accent.cardStyle}
              className={`bg-white rounded-2xl ${accent.cardBorder} ${accent.cardAura} transition-all duration-300 flex flex-col justify-between overflow-hidden group`}
            >
              <div>
                {/* 1. Auto-Adjusted 16:9 Thumbnail Banner with Distinct Aura Frame */}
                <div className={`p-1.5 ${accent.thumbFrame}`}>
                  <div className="relative w-full aspect-video rounded-xl bg-gradient-to-br from-slate-950 via-indigo-950 to-stone-900 overflow-hidden ring-1 ring-white/50">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveImageUrlByTag(c.thumbnail || c.image) || "https://www.iskconpune.com/wp-content/uploads/2026/06/1-1024x683.png"}
                      alt={getLocalized(c.title)}
                      className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500 opacity-95 group-hover:opacity-100"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/15 pointer-events-none" />
                    <div className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-xs text-[10px] font-bold text-amber-300 border border-amber-400/30 uppercase tracking-wider shadow-sm">
                      {c.courseLanguage || "English"} • LMS
                    </div>
                    <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-xs text-[10px] font-bold text-white/90">
                      {c.duration || "4 Hours"}
                    </div>
                  </div>
                </div>

                {/* 2. Compact Card Content Body */}
                <div className="p-3.5 sm:p-4 space-y-2">
                  
                  {/* Course Title */}
                  <h3 className={`text-base font-black leading-snug transition-colors line-clamp-2 ${accent.titleColor}`}>
                    {getLocalized(c.title, c.courseLanguage)}
                  </h3>

                  {/* Short Description */}
                  <p className="text-xs text-slate-600 line-clamp-2 leading-snug">
                    {getLocalized(c.desc, c.courseLanguage)}
                  </p>

                  {/* Speaker & Paid/Free Badge */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <p className="text-xs font-bold text-slate-800 truncate">
                      By {c.instructor || "ISKCON NVCC Scholars"}
                    </p>
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded uppercase tracking-wider shrink-0 ${
                        c.isPaid
                          ? "bg-amber-500 text-white"
                          : "bg-emerald-600 text-white"
                      }`}
                    >
                      {c.isPaid ? (c.price || "PAID") : "FREE"}
                    </span>
                  </div>

                  {/* Self-Paced LMS Meta: Duration & Access */}
                  <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-100">
                    <span className="flex items-center gap-1 text-slate-600 font-semibold">
                      <Clock className="w-3 h-3 text-amber-600 shrink-0" />
                      <span>{c.duration || "4 Hours"}</span>
                    </span>
                    <span className="text-emerald-700 font-bold">
                      {language === "hi" ? "स्व-गति (Self-Paced)" : "Self-Paced Access"}
                    </span>
                  </div>

                  {/* Certificate Badge (only when enabled in Admin) */}
                  {c.isCertificate !== false && (
                    <div className="flex items-center gap-1.5 text-[11px] text-amber-600 font-semibold">
                      <Award className="w-3.5 h-3.5 text-amber-500" />
                      <span>Certificate Course</span>
                    </div>
                  )}

                  {/* Module Count */}
                  <div className="p-2 bg-slate-50 rounded-xl border border-slate-200/70 text-[11px] text-slate-700 flex items-center justify-between">
                    <span className="flex items-center gap-1 font-bold text-emerald-800">
                      <PlayCircle className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{c.lessons || (c.modules ? `${c.modules.length} Lessons` : "6 Lessons")}</span>
                    </span>
                    <span className="text-slate-500">
                      Level: <strong>{c.level || "Beginner"}</strong>
                    </span>
                  </div>

                </div>
              </div>

              {/* 3. Action Buttons Row */}
              <div className="px-3.5 sm:px-4 pb-3.5 sm:pb-4 pt-0 space-y-1.5">
                {(() => {
                  const enrollment = studentEnrollments.find((e) => e.courseId === c.id);
                  if (enrollment?.status === "approved") {
                    return (
                      <Link
                        href={`/courses/${c.id}`}
                        className="w-full py-2.5 px-4 rounded-xl text-sm font-black text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-md transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer text-center"
                      >
                        <PlayCircle className="w-4 h-4" />
                        <span>{language === "hi" ? "अध्ययन शुरू करें ▶" : "Start / Continue Course"}</span>
                      </Link>
                    );
                  }
                  if (enrollment?.status === "pending") {
                    return (
                      <div className="w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-black text-amber-900 bg-amber-100 border-2 border-amber-300 flex items-center justify-center gap-2 text-center">
                        <Clock className="w-4 h-4 text-amber-700" />
                        <span>{language === "hi" ? "एडमिन स्वीकृति प्रतीक्षित..." : "Pending Admin Approval"}</span>
                      </div>
                    );
                  }
                  return (
                    <Link
                      href={`/courses/register?courseId=${c.id}`}
                      className="w-full py-3 px-4 rounded-xl text-sm font-black text-white bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-amber-500 hover:via-orange-500 hover:to-amber-600 shadow-lg shadow-emerald-600/30 hover:shadow-amber-500/35 ring-2 ring-emerald-400/40 hover:ring-amber-300 transition-all duration-300 transform hover:-translate-y-0.5 flex items-center justify-center gap-2 cursor-pointer text-center"
                    >
                      <Sparkles className="w-4 h-4 text-amber-200 shrink-0" />
                      <span>{language === "hi" ? "नामांकन करें (Enroll Now)" : "Enroll Now"}</span>
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </Link>
                  );
                })()}

                <button
                  type="button"
                  onClick={() => setExpandedCourse(isExpanded ? null : c.id)}
                  className="w-full py-1.5 text-center text-xs font-bold text-slate-500 hover:text-amber-700 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span>{isExpanded ? (language === "hi" ? "पाठ्यक्रम विवरण छुपाएं ▲" : "Hide Curriculum ▲") : (language === "hi" ? "पाठ्यक्रम देखें (View Curriculum) ▼" : "View Curriculum ▼")}</span>
                </button>
              </div>

              {/* Collapsible Syllabus Breakdown */}
              {isExpanded && (
                <div className="bg-amber-50/50 p-4 border-t border-amber-200/60 space-y-2 animate-fade-in">
                  <h4 className="text-xs font-bold text-amber-800 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-4 h-4" />
                    <span>{language === "hi" ? "पाठ्यक्रम की रूपरेखा" : "Curriculum Modules"}</span>
                  </h4>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {(c.modules || []).map((m: any, idx: number) => (
                      <div
                        key={idx}
                        className="bg-white p-2.5 rounded-xl border border-amber-200/70 flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center text-[10px] font-bold shrink-0">
                            {idx + 1}
                          </span>
                          <span className="font-medium text-gray-800 truncate">{getLocalized(m.title, c.courseLanguage)}</span>
                        </div>
                        <span className="text-gray-400 font-mono text-[11px] shrink-0">{m.length}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      )}

    </div>
  );
}
