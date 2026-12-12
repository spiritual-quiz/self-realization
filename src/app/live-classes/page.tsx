"use client";

import React, { useState, useEffect } from "react";
import { useLanguage } from "@/context/LanguageContext";
import { Calendar, Clock, MapPin, Sparkles, User, Users, Award, ArrowRight } from "lucide-react";
import LotusAccent from "@/components/devotional/LotusAccent";
import ClassRegistrationModal, { ClassItem } from "@/components/common/ClassRegistrationModal";
import { db } from "@/lib/firebase/client";
import { collection, getDocs, onSnapshot } from "firebase/firestore";
import { subscribeToCatalogSync } from "@/lib/catalogSync";
import {
  resolveImageUrlByTag,
  fetchImageLibraryFromFirestore,
  subscribeImageLibrary,
} from "@/lib/imageLibrary";
import { getCardAccent } from "@/lib/cardAccents";
import {
  resolveLocalizedField,
  formatCourseMode,
  getCourseCardLabels,
} from "@/lib/bilingualText";

// Zero hardcoded classes: 100% database-driven from Firestore
const INITIAL_CLASSES: ClassItem[] = [];

const normalizeClassItem = (id: string, data: any): ClassItem => ({
  id: id || data.id || `class-${Date.now()}`,
  title:
    typeof data.title === "object"
      ? {
          en: data.title.en || data.title.hi || "Course",
          hi: data.title.hi || data.title.en || "Course",
        }
      : { en: data.title || "Course", hi: data.title || "Course" },
  description:
    typeof data.description === "object"
      ? {
          en: data.description.en || data.description.hi || "",
          hi: data.description.hi || data.description.en || "",
        }
      : data.description
      ? { en: String(data.description), hi: String(data.description) }
      : undefined,
  image: data.image || data.thumbnail || "",
  isPaid: Boolean(data.isPaid),
  price: data.price || (data.isPaid ? "₹499" : undefined),
  date: data.date || "Upcoming",
  dateHi: data.dateHi || "",
  time: data.time || "06:00 PM IST",
  timeHi: data.timeHi || "",
  mode: data.mode || "Online / Temple Hall",
  venue: data.venue || "",
  venueHi: data.venueHi || "",
  roomNumber: data.roomNumber || "",
  roomNumberHi: data.roomNumberHi || "",
  whatsappGroupUrl: data.whatsappGroupUrl || "",
  isCertificate: data.isCertificate !== false,
  instructor: data.instructor || "Vedic Faculty",
  instructorHi: data.instructorHi || "",
  hours: data.hours || "",
  customQrUrl: data.customQrUrl || "",
  customUpiId: data.customUpiId || "",
});

export default function LiveClassesPage() {
  const { t, language } = useLanguage();
  const [filter, setFilter] = useState<"all" | "free" | "paid">("all");
  const [, setImageLibTick] = useState(0);
  const [selectedClass, setSelectedClass] = useState<ClassItem | null>(null);
  const [classList, setClassList] = useState<ClassItem[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem("sr_ongoing_classes");
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch (e) {}
    }
    return [];
  });

  useEffect(() => {
    const unsubImages = subscribeImageLibrary(() => setImageLibTick((n) => n + 1));
    fetchImageLibraryFromFirestore()
      .then(() => setImageLibTick((n) => n + 1))
      .catch(() => {});

    // 1. Check local storage cache from Admin
    const cached = localStorage.getItem("sr_ongoing_classes");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setClassList(parsed.map((item: any) => normalizeClassItem(item.id, item)));
        }
      } catch (e) {
        console.warn("Could not parse cached classes:", e);
      }
    }

    // 2. Real-time Subscription to Firestore
    let unsubSnapshot: (() => void) | null = null;
    try {
      unsubSnapshot = onSnapshot(collection(db, "classes"), (snap) => {
        if (!snap.empty) {
          const list: ClassItem[] = [];
          snap.forEach((d) => {
            list.push(normalizeClassItem(d.id, d.data()));
          });
          setClassList(list);
          localStorage.setItem("sr_ongoing_classes", JSON.stringify(list));
        } else {
          setClassList([]);
          localStorage.setItem("sr_ongoing_classes", JSON.stringify([]));
        }
      }, (err) => console.warn("Live classes onSnapshot notice:", err));
    } catch (e) {
      console.warn("Live classes onSnapshot error:", e);
    }

    const unsubSync = subscribeToCatalogSync(() => {
      try {
        const cached = localStorage.getItem("sr_ongoing_classes");
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) {
            setClassList(parsed.map((item: any) => normalizeClassItem(item.id, item)));
          }
        }
      } catch (e) {}
    });

    return () => {
      unsubImages();
      if (unsubSnapshot) unsubSnapshot();
      unsubSync();
    };
  }, []);

  const filteredClasses = classList.filter((c) => {
    if (filter === "free") return !c.isPaid;
    if (filter === "paid") return c.isPaid;
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
      
      {/* Page Title & Sacred Intro */}
      <div className="text-center max-w-3xl mx-auto space-y-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold border border-amber-300">
          <Sparkles className="w-3.5 h-3.5 text-amber-600" />
          <span>{language === "hi" ? "आध्यात्मिक ज्ञान सत्र" : "Live Interactive Wisdom Sessions"}</span>
        </div>
        <h1 className="text-2xl sm:text-4xl font-black text-gray-900 tracking-tight">
          {t.nav.classes}
        </h1>
        <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
          {language === "hi" 
            ? "भगवद्गीता के शाश्वत सूत्रों को अपने दैनिक जीवन में उतारने के लिए हमारे साप्ताहिक निःशुल्क और विशेष गहन सत्रों में भाग लें।"
            : "Connect directly with experienced teachers, ask questions in real time, and cultivate a steady spiritual lifestyle."}
        </p>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-center">
        <div className="inline-flex p-1.5 rounded-2xl bg-white border border-emerald-500/30 shadow-xs">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`px-4 sm:px-6 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              filter === "all"
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-slate-700 hover:text-emerald-700"
            }`}
          >
            {language === "hi" ? "सभी कक्षाएं" : "All Classes"} ({classList.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("free")}
            className={`px-4 sm:px-6 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              filter === "free"
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-slate-700 hover:text-emerald-700"
            }`}
          >
            {language === "hi" ? "निःशुल्क साप्ताहिक" : "Weekly Free"}
          </button>
          <button
            type="button"
            onClick={() => setFilter("paid")}
            className={`px-4 sm:px-6 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              filter === "paid"
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-slate-700 hover:text-emerald-700"
            }`}
          >
            {language === "hi" ? "विशेष सेमिनार" : "Special Seminars"}
          </button>
        </div>
      </div>

      {/* Courses Cards Grid (Vertical Cards + Aspect-Video Thumbnails + Colored Aura Glows) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 sm:gap-8">
        {filteredClasses.map((item, idx) => {
          const accent = getCardAccent(idx);
          const labels = getCourseCardLabels(language);
          const cardTitle = resolveLocalizedField(
            item.title,
            language,
            undefined,
            language === "hi" ? "पाठ्यक्रम" : "Course"
          );
          const cardDesc = resolveLocalizedField(
            item.description,
            language,
            undefined,
            labels.defaultDescription
          );
          return (
          <div
            key={item.id}
            style={accent.cardStyle}
            className={`bg-white rounded-2xl ${accent.cardBorder} ${accent.cardAura} transition-all duration-300 flex flex-col justify-between overflow-hidden group`}
          >
            <div>
              {/* 1. Auto-Adjusted 16:9 Thumbnail Banner with Distinct Aura Frame */}
              <div className={`p-1.5 ${accent.thumbFrame}`}>
                <div className="relative w-full aspect-video rounded-xl bg-gradient-to-br from-slate-950 via-teal-950 to-stone-900 overflow-hidden ring-1 ring-white/50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={
                      resolveImageUrlByTag(item.image) ||
                      item.image ||
                      "https://www.iskconpune.com/wp-content/uploads/2026/06/1-1024x683.png"
                    }
                    alt={cardTitle}
                    className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500 opacity-95 group-hover:opacity-100"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent pointer-events-none" />
                </div>
              </div>

              {/* 2. Compact Card Content Body */}
              <div className="p-3.5 sm:p-4 space-y-2">
                
                {/* Course Title */}
                <div>
                  <h3 className={`text-base font-black leading-snug transition-colors ${accent.titleColor}`}>
                    {cardTitle}
                  </h3>
                  {language === "en" && item.title.hi && item.title.hi.trim() !== (item.title.en || "").trim() && (
                    <p className="text-xs font-bold text-amber-800 mt-0.5">
                      {item.title.hi}
                    </p>
                  )}
                </div>

                {/* Short Description */}
                <p className="text-xs text-slate-600 line-clamp-2 leading-snug">
                  {cardDesc}
                </p>

                {/* Speaker & Paid/Free Badge */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <p className="text-xs font-bold text-slate-800 truncate">
                    {labels.byPrefix}
                    {resolveLocalizedField(item.instructor, language, item.instructorHi, labels.defaultInstructor)}
                  </p>
                  <span
                    className={`text-[10px] font-black px-2 py-0.5 rounded uppercase tracking-wider shrink-0 ${
                      item.isPaid
                        ? "bg-amber-500 text-white"
                        : "bg-emerald-600 text-white"
                    }`}
                  >
                    {item.isPaid
                      ? resolveLocalizedField(item.price, language, undefined, labels.paidBadge)
                      : labels.freeBadge}
                  </span>
                </div>

                {/* Timing & Start Date Row */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] pt-1 border-t border-slate-100">
                  <span className="text-slate-600 font-semibold flex items-center gap-1">
                    <Clock className="w-3 h-3 text-amber-600 shrink-0" />
                    <span>
                      {resolveLocalizedField(
                        item.time || item.hours,
                        language,
                        item.timeHi,
                        language === "hi" ? "साप्ताहिक सत्र" : "Weekly Session"
                      )}
                    </span>
                  </span>
                  <span className="text-sky-700 font-bold">
                    {labels.startDatePrefix}
                    {resolveLocalizedField(item.date, language, item.dateHi)}
                  </span>
                </div>

                {/* Certificate Badge (only when enabled in Admin) */}
                {item.isCertificate !== false && (
                  <div className="flex items-center gap-1.5 text-[11px] text-amber-600 font-semibold">
                    <Award className="w-3.5 h-3.5 text-amber-500" />
                    <span>{labels.certificateCourse}</span>
                  </div>
                )}

                {/* Venue & Room Details */}
                <div className="p-2 bg-slate-50 rounded-xl border border-slate-200/70 text-[11px] text-slate-700 space-y-0.5">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                    <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
                    <span>{resolveLocalizedField(item.venue, language, item.venueHi, labels.defaultVenue)}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-500 pl-4">
                    <span>
                      {labels.roomLabel}{" "}
                      <strong>
                        {resolveLocalizedField(
                          item.roomNumber,
                          language,
                          item.roomNumberHi,
                          language === "hi" ? "शीघ्र घोषित" : "TBD"
                        )}
                      </strong>
                    </span>
                    <span>
                      {labels.modeLabel}{" "}
                      <strong>{formatCourseMode(item.mode, language)}</strong>
                    </span>
                  </div>
                </div>

              </div>
            </div>

            {/* 3. Highlighted Enroll Action Button */}
            <div className="px-3.5 sm:px-4 pb-3.5 sm:pb-4 pt-0">
              <button
                type="button"
                onClick={() => setSelectedClass(item)}
                className="w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-black text-white bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-amber-500 hover:via-orange-500 hover:to-amber-600 shadow-md shadow-emerald-600/25 ring-1 ring-emerald-400/40 transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer text-center"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-200 shrink-0" />
                <span>{labels.enrollNow}</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
              </button>
            </div>
          </div>
          );
        })}
      </div>

      {/* Registration Modal connected to Firestore */}
      <ClassRegistrationModal
        classItem={selectedClass}
        onClose={() => setSelectedClass(null)}
      />
    </div>
  );
}
