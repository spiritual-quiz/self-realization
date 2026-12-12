"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { HelpCircle, Award, Sparkles, Volume2, ShieldCheck, ArrowRight, Upload, BookOpen } from "lucide-react";
import LotusAccent from "@/components/devotional/LotusAccent";
import {
  resolveImageUrlByTag,
  fetchImageLibraryFromFirestore,
  subscribeImageLibrary,
  isImageLibraryHydrated,
} from "@/lib/imageLibrary";
import { db } from "@/lib/firebase/client";
import { collection, getDocs, query, limit, onSnapshot } from "firebase/firestore";
import { subscribeToCatalogSync, getDeletedQuizIds } from "@/lib/catalogSync";
import { getCardAccent, getLocalizedQuizText } from "@/lib/cardAccents";

export default function QuizOverviewPage() {
  const { t, language } = useLanguage();
  const [, setImageLibTick] = useState(0);
  const [customQuizzes, setCustomQuizzes] = useState<any[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const deletedQuizIds: string[] = JSON.parse(localStorage.getItem("sr_deleted_quizzes") || "[]");
        const raw = localStorage.getItem("sr_custom_quizzes");
        if (raw !== null) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            return parsed.filter((q: any) => !deletedQuizIds.includes(q.id));
          }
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
    let unsubSnapshot: (() => void) | null = null;

    try {
      const q = query(collection(db, "quizzes"), limit(100));
      unsubSnapshot = onSnapshot(q, (snap) => {
        const deletedQuizIds = getDeletedQuizIds();
        let list: any[] = [];
        snap.forEach((d) => {
          const data = d.data();
          const docId = d.id;
          if (!deletedQuizIds.includes(docId) && !deletedQuizIds.includes(data.id)) {
            list.push({ ...data, id: docId });
          }
        });

        const rawSaved = localStorage.getItem("sr_custom_quizzes");
        if (rawSaved !== null) {
          try {
            const parsed = JSON.parse(rawSaved);
            if (Array.isArray(parsed)) {
              parsed.forEach((localQ: any) => {
                if (
                  !deletedQuizIds.includes(localQ.id) &&
                  !list.some((q) => q.id === localQ.id)
                ) {
                  list.push(localQ);
                }
              });
            }
          } catch (e) {}
        }

        const finalList = list
          .filter((q) => !deletedQuizIds.includes(q.id))
          .sort((a, b) => {
            const ta = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : new Date(a.createdAt || 0).getTime();
            const tb = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : new Date(b.createdAt || 0).getTime();
            return tb - ta;
          });
        setCustomQuizzes(finalList);
      }, (err) => {
        console.warn("Firestore quiz onSnapshot notice:", err);
      });
    } catch (e) {
      console.warn("Quiz onSnapshot error:", e);
    }

    const unsubSync = subscribeToCatalogSync(() => {
      try {
        const deletedQuizIds = getDeletedQuizIds();
        const rawSaved = localStorage.getItem("sr_custom_quizzes");
        if (rawSaved !== null) {
          const parsed = JSON.parse(rawSaved);
          if (Array.isArray(parsed)) {
            setCustomQuizzes(parsed.filter((q: any) => !deletedQuizIds.includes(q.id)));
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

  // Zero hardcoded quizzes: 100% database-driven from Firestore
  const defaultQuizzes: any[] = [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
      
      {/* Title */}
      <div className="text-center max-w-3xl mx-auto space-y-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 bg-amber-100/80 px-3 py-0.5 rounded-full border border-amber-300">
          {language === "hi" ? "सार्वजनिक प्रश्नोत्तरी मंच" : "Interactive Public Quizzes"}
        </span>
        <h1 className="text-2xl sm:text-4xl font-black text-gray-900 tracking-tight">
          {t.nav.quizzes}
        </h1>
        <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
          {language === "hi"
            ? "बिना किसी लॉगिन या पासवर्ड के तुरंत खेलें। 4 पेस्टल कार्ड, पुष्प-वर्षा, मधुर ध्वनि एवं तुरंत डाउनलोड होने वाला प्रमाण-पत्र!"
            : "Play immediately without login or password. Enjoy pastel answer cards, falling petals, pleasant chimes, and instant downloadable certificates."}
        </p>
      </div>

      {/* Quizzes Grid (Compact Sizing + Distinct Multi-Color Borders) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg sm:text-xl font-black text-gray-900 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-600" />
            <span>{language === "hi" ? "उपलब्ध वैदिक प्रश्नोत्तरी" : "Featured Spiritual Quizzes"}</span>
          </h2>
          <span className="text-xs font-bold text-gray-500">
            {customQuizzes.length} {language === "hi" ? "क्विज़ उपलब्ध" : "Quizzes Available"}
          </span>
        </div>

        {customQuizzes.length === 0 ? (
          <div className="text-center py-10 bg-white rounded-2xl border border-slate-200">
            <p className="text-sm text-gray-500">
              {language === "hi" ? "वर्तमान में कोई प्रश्नोत्तरी उपलब्ध नहीं है।" : "No quizzes available at the moment."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 sm:gap-8">
            {customQuizzes.map((q: any, idx: number) => {
              const titleStr = getLocalizedQuizText(
                q.title,
                language,
                language === "hi" ? "वैदिक प्रश्नोत्तरी" : "Vedic Quiz"
              );
              const descStr = getLocalizedQuizText(
                q.description,
                language,
                language === "hi"
                  ? "अपनी आध्यात्मिक बुद्धि का परीक्षण करें, अंक अर्जित करें और आधिकारिक सत्यापित प्रमाण-पत्र प्राप्त करें।"
                  : "Test your spiritual intellect, earn marks, and receive an official verifiable devotional certificate."
              );
              const questionsCount = q.questionCount || q.questions?.length || q.questions || 10;
              const rawImgRef = q.image || q.imageUrl || "krishna";
              const resolvedImgUrl = resolveImageUrlByTag(
                rawImgRef,
                isImageLibraryHydrated() ? undefined : ""
              );
              const accent = getCardAccent(idx);

              return (
                <div
                  key={q.id}
                  style={accent.cardStyle}
                  className={`bg-white rounded-2xl ${accent.cardBorder} ${accent.cardAura} transition-all duration-300 flex flex-col justify-between overflow-hidden group`}
                >
                  <div>
                    {/* 1. Auto-Adjusted 16:9 Thumbnail Banner with Distinct Aura Frame */}
                    <div className={`p-1.5 ${accent.thumbFrame}`}>
                      <div className="relative w-full aspect-video rounded-xl bg-gradient-to-br from-amber-950 via-stone-900 to-indigo-950 overflow-hidden ring-1 ring-white/50">
                        {resolvedImgUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={resolvedImgUrl}
                            alt={titleStr}
                            className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-amber-950/70 via-stone-900 to-indigo-950/70 animate-pulse" />
                        )}
                      </div>
                    </div>

                    {/* 2. Compact Card Content Body */}
                    <div className="p-3.5 sm:p-4 space-y-2">
                      
                      {/* Quiz Title (Strictly selected language) */}
                      <h3 className={`text-base font-black leading-snug transition-colors line-clamp-2 ${accent.titleColor}`}>
                        {titleStr}
                      </h3>

                      {/* Short Description (Strictly selected language) */}
                      <p className="text-xs text-slate-600 leading-snug line-clamp-2">
                        {descStr}
                      </p>

                      {/* Organizer & FREE Badge */}
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <p className="text-xs font-bold text-slate-800 truncate">
                          {language === "hi" ? "प्रस्तुति: सेल्फरियलाइजेशन आउटरीच" : "By SelfRealization Outreach"}
                        </p>
                        <span className="text-[10px] font-black px-2 py-0.5 rounded uppercase tracking-wider bg-emerald-600 text-white shrink-0">
                          {language === "hi" ? "निःशुल्क" : "FREE"}
                        </span>
                      </div>

                      {/* Questions & Duration Row */}
                      <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-100">
                        <span className="text-slate-600 font-semibold">
                          {questionsCount} {language === "hi" ? "प्रश्न" : "Questions"}
                        </span>
                        <span className="text-sky-700 font-bold">
                          {q.timerSeconds || 10}
                          {language === "hi" ? " सेकंड / प्रश्न" : "s per Question"}
                        </span>
                      </div>

                      {/* Certificate Badge */}
                      <div className="flex items-center gap-1.5 text-[11px] text-amber-600 font-semibold">
                        <Award className="w-3.5 h-3.5 text-amber-500" />
                        <span>
                          {language === "hi" ? "आधिकारिक प्रमाण-पत्र शामिल" : "Official Certificate Included"}
                        </span>
                      </div>

                      {/* Details Box */}
                      <div className="p-2 bg-slate-50 rounded-xl border border-slate-200/70 text-[11px] text-slate-700 flex items-center justify-between">
                        <span className="font-bold text-emerald-800">
                          {language === "hi"
                            ? `कुल अंक: ${q.totalMarks || questionsCount * 10}`
                            : `Total Marks: ${q.totalMarks || questionsCount * 10}`}
                        </span>
                        <span className="text-slate-500">
                          <strong>{language === "hi" ? "तुरंत प्रमाण-पत्र" : "Instant Certificate"}</strong>
                        </span>
                      </div>

                    </div>
                  </div>

                  {/* 3. Action Button */}
                  <div className="px-3.5 sm:px-4 pb-3.5 sm:pb-4 pt-0">
                    <Link
                      href={`/quiz/play?id=${q.id}`}
                      className="w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-black text-white bg-gradient-to-r from-amber-600 via-orange-500 to-amber-600 hover:from-emerald-600 hover:to-teal-600 shadow-md shadow-amber-600/25 transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer text-center"
                    >
                      <span>{language === "hi" ? "क्विज़ शुरू करें" : "Start Quiz Play"}</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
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
