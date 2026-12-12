"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import confetti from "canvas-confetti";
import { 
  Sparkles, 
  CheckCircle2, 
  XCircle, 
  Award, 
  HelpCircle, 
  Clock, 
  ArrowRight, 
  RotateCcw, 
  Download, 
  Calendar,
  Check,
  ChevronRight,
  Loader2,
  Flame,
  Music,
  Timer,
  Printer,
  ShieldCheck,
  FileText,
  Leaf,
  Infinity as InfinityIcon,
  FlaskConical,
  RefreshCw,
  Trophy,
  AlertCircle,
  Volume2,
  VolumeX,
  Palette,
  BookOpen,
  GraduationCap,
  MessageCircle,
  ExternalLink
} from "lucide-react";
import LotusAccent from "@/components/devotional/LotusAccent";
import { parseCSVToQuestions, SAMPLE_CSV_CONTENT, ParsedQuizQuestion } from "@/lib/csvQuizHelper";
import { generateQuizCertificatePdf } from "@/lib/pdf/certificateGenerator";
import { db } from "@/lib/firebase/client";
import { doc, getDoc, collection, addDoc, updateDoc } from "firebase/firestore";
import { resolveImageUrlByTag, fetchImageLibraryFromFirestore } from "@/lib/imageLibrary";
import { resolveAudioUrlAsync } from "@/lib/audioLibrary";
import { getLocalizedQuizText } from "@/lib/cardAccents";
import {
  WhatsappCommunityCard,
  getStoredWhatsappCards,
  fetchWhatsappCardsFromFirestore,
  subscribeWhatsappCards,
} from "@/lib/whatsappCards";

// 12 Dynamic, Perfectly Harmonious Theme Combinations (Approach B: Fresh Dynamic Surprise)
interface QuizThemeCombination {
  id: string;
  name: string;
  outerBg: string;
  outerRadial: string;
  hudBg: string;
  hudBorder: string;
  hudText: string;
  progressBarGradient: string;
  cardBg: string;
  cardBorder: string;
  cardShadow: string;
  cardRing: string;
  qHindiText: string;
  qEngText: string;
}

const QUIZ_THEMES: QuizThemeCombination[] = [
  // 1. Royal Cosmic Sapphire Blue (Quiz Master Match)
  {
    id: "royal-sapphire",
    name: "Royal Cosmic Sapphire",
    outerBg: "bg-[#020617]",
    outerRadial: "from-[#1E3A8A] via-[#0F172A] to-[#020617]",
    hudBg: "from-[#172554] via-[#1E3A8A] to-[#172554]",
    hudBorder: "border-blue-400/80",
    hudText: "text-amber-200",
    progressBarGradient: "from-sky-400 via-indigo-400 to-amber-400",
    cardBg: "bg-white",
    cardBorder: "border-amber-500/85",
    cardShadow: "shadow-[0_20px_50px_rgba(30,58,138,0.35)]",
    cardRing: "ring-2 ring-amber-300/50",
    qHindiText: "text-[#111827]",
    qEngText: "text-[#374151]",
  },
  // 2. Temple Sunset Saffron & Aarti Gold
  {
    id: "sunset-saffron",
    name: "Temple Sunset Saffron",
    outerBg: "bg-[#240802]",
    outerRadial: "from-[#9A3412] via-[#5A1A05] to-[#240802]",
    hudBg: "from-[#431407] via-[#7C2D12] to-[#431407]",
    hudBorder: "border-orange-400/80",
    hudText: "text-orange-200",
    progressBarGradient: "from-orange-400 via-amber-400 to-yellow-300",
    cardBg: "bg-[#FFF7ED]",
    cardBorder: "border-orange-500/85",
    cardShadow: "shadow-[0_20px_50px_rgba(154,52,18,0.35)]",
    cardRing: "ring-2 ring-orange-300/50",
    qHindiText: "text-[#431407]",
    qEngText: "text-[#7C2D12]",
  },
  // 3. Vedic Sandalwood & Golden Ivory (All-Light Theme)
  {
    id: "sandalwood-light",
    name: "Vedic Sandalwood Light",
    outerBg: "bg-[#FDF4DC]",
    outerRadial: "from-[#FFFDF5] via-[#FDF4DC] to-[#F5E3B5]",
    hudBg: "from-[#B45309] via-[#D97706] to-[#B45309]",
    hudBorder: "border-amber-400/90",
    hudText: "text-amber-100",
    progressBarGradient: "from-amber-400 via-orange-400 to-emerald-500",
    cardBg: "bg-white",
    cardBorder: "border-amber-500/90",
    cardShadow: "shadow-[0_20px_50px_rgba(180,83,9,0.2)]",
    cardRing: "ring-2 ring-amber-300/50",
    qHindiText: "text-[#1F2937]",
    qEngText: "text-[#4B5563]",
  },
  // 4. Royal Amethyst & Cosmic Violet Night
  {
    id: "amethyst-night",
    name: "Royal Amethyst Night",
    outerBg: "bg-[#0D031D]",
    outerRadial: "from-[#4C1D95] via-[#240B4D] to-[#0D031D]",
    hudBg: "from-[#2E1065] via-[#3B0764] to-[#2E1065]",
    hudBorder: "border-purple-400/80",
    hudText: "text-amber-200",
    progressBarGradient: "from-fuchsia-400 via-pink-400 to-amber-300",
    cardBg: "bg-white",
    cardBorder: "border-amber-500/85",
    cardShadow: "shadow-[0_20px_50px_rgba(76,29,149,0.35)]",
    cardRing: "ring-2 ring-amber-300/50",
    qHindiText: "text-[#111827]",
    qEngText: "text-[#374151]",
  },
  // 5. Vrindavan Forest & Sacred Tulasi Mint
  {
    id: "vrindavan-mint",
    name: "Vrindavan Forest Mint",
    outerBg: "bg-[#021B14]",
    outerRadial: "from-[#064E3B] via-[#06392C] to-[#021B14]",
    hudBg: "from-[#064E3B] via-[#047857] to-[#064E3B]",
    hudBorder: "border-emerald-400/80",
    hudText: "text-emerald-100",
    progressBarGradient: "from-emerald-400 via-teal-300 to-amber-300",
    cardBg: "bg-[#F0FDF4]",
    cardBorder: "border-emerald-500/85",
    cardShadow: "shadow-[0_20px_50px_rgba(6,78,59,0.3)]",
    cardRing: "ring-2 ring-emerald-300/50",
    qHindiText: "text-[#064E3B]",
    qEngText: "text-[#047857]",
  },
  // 6. Celestial Ocean Azure & Starlight
  {
    id: "ocean-azure",
    name: "Celestial Ocean Azure",
    outerBg: "bg-[#082F49]",
    outerRadial: "from-[#0369A1] via-[#0C4A6E] to-[#082F49]",
    hudBg: "from-[#0C4A6E] via-[#0284C7] to-[#0C4A6E]",
    hudBorder: "border-cyan-400/80",
    hudText: "text-cyan-100",
    progressBarGradient: "from-cyan-400 via-sky-300 to-amber-300",
    cardBg: "bg-[#F8FAFC]",
    cardBorder: "border-cyan-500/85",
    cardShadow: "shadow-[0_20px_50px_rgba(3,105,161,0.3)]",
    cardRing: "ring-2 ring-cyan-300/50",
    qHindiText: "text-[#0C4A6E]",
    qEngText: "text-[#0369A1]",
  },
  // 7. Sacred Ruby Crimson & Gold Mandir
  {
    id: "ruby-crimson",
    name: "Sacred Ruby Crimson",
    outerBg: "bg-[#1E0108]",
    outerRadial: "from-[#881337] via-[#4C0519] to-[#1E0108]",
    hudBg: "from-[#4C0519] via-[#9F1239] to-[#4C0519]",
    hudBorder: "border-rose-400/80",
    hudText: "text-amber-200",
    progressBarGradient: "from-rose-400 via-amber-400 to-yellow-300",
    cardBg: "bg-[#FFFDF8]",
    cardBorder: "border-amber-500/85",
    cardShadow: "shadow-[0_20px_50px_rgba(136,19,55,0.35)]",
    cardRing: "ring-2 ring-amber-300/50",
    qHindiText: "text-[#111827]",
    qEngText: "text-[#374151]",
  },
  // 8. Midnight Slate & Golden Sparkle
  {
    id: "midnight-gold",
    name: "Midnight Slate Gold",
    outerBg: "bg-[#020617]",
    outerRadial: "from-[#1E293B] via-[#0F172A] to-[#020617]",
    hudBg: "from-[#0F172A] via-[#1E293B] to-[#0F172A]",
    hudBorder: "border-amber-400/80",
    hudText: "text-amber-200",
    progressBarGradient: "from-amber-400 via-yellow-400 to-emerald-400",
    cardBg: "bg-white",
    cardBorder: "border-amber-500/85",
    cardShadow: "shadow-[0_20px_50px_rgba(245,158,11,0.25)]",
    cardRing: "ring-2 ring-amber-300/50",
    qHindiText: "text-[#111827]",
    qEngText: "text-[#374151]",
  },
  // 9. Sacred Lotus Blossom & Lilac Dawn
  {
    id: "lotus-blossom",
    name: "Lotus Blossom Pastel",
    outerBg: "bg-[#1E0120]",
    outerRadial: "from-[#701A75] via-[#4A044E] to-[#1E0120]",
    hudBg: "from-[#4A044E] via-[#86198F] to-[#4A044E]",
    hudBorder: "border-pink-400/80",
    hudText: "text-pink-100",
    progressBarGradient: "from-pink-400 via-rose-300 to-amber-300",
    cardBg: "bg-[#FAF5FF]",
    cardBorder: "border-pink-500/85",
    cardShadow: "shadow-[0_20px_50px_rgba(112,26,117,0.3)]",
    cardRing: "ring-2 ring-pink-300/50",
    qHindiText: "text-[#4A044E]",
    qEngText: "text-[#701A75]",
  },
  // 10. Warm Saffron Sunrise & Marigold Gold
  {
    id: "saffron-marigold",
    name: "Saffron Sunrise Marigold",
    outerBg: "bg-[#290E02]",
    outerRadial: "from-[#B45309] via-[#78350F] to-[#290E02]",
    hudBg: "from-[#78350F] via-[#D97706] to-[#78350F]",
    hudBorder: "border-amber-300/80",
    hudText: "text-amber-100",
    progressBarGradient: "from-amber-400 via-yellow-300 to-orange-400",
    cardBg: "bg-[#FFFBEB]",
    cardBorder: "border-amber-500/85",
    cardShadow: "shadow-[0_20px_50px_rgba(180,83,9,0.35)]",
    cardRing: "ring-2 ring-amber-300/50",
    qHindiText: "text-[#451A03]",
    qEngText: "text-[#78350F]",
  },
  // 11. Teal Peacock Feather
  {
    id: "peacock-teal",
    name: "Teal Peacock Feather",
    outerBg: "bg-[#042F2E]",
    outerRadial: "from-[#0F766E] via-[#115E59] to-[#042F2E]",
    hudBg: "from-[#115E59] via-[#0D9488] to-[#115E59]",
    hudBorder: "border-teal-300/80",
    hudText: "text-teal-100",
    progressBarGradient: "from-teal-300 via-emerald-400 to-amber-300",
    cardBg: "bg-white",
    cardBorder: "border-teal-500/85",
    cardShadow: "shadow-[0_20px_50px_rgba(15,118,110,0.3)]",
    cardRing: "ring-2 ring-teal-300/50",
    qHindiText: "text-[#042F2E]",
    qEngText: "text-[#0F766E]",
  },
  // 12. Divine Cosmic Indigo
  {
    id: "cosmic-indigo",
    name: "Divine Cosmic Indigo",
    outerBg: "bg-[#0B0A26]",
    outerRadial: "from-[#312E81] via-[#1E1B4B] to-[#0B0A26]",
    hudBg: "from-[#1E1B4B] via-[#3730A3] to-[#1E1B4B]",
    hudBorder: "border-indigo-400/80",
    hudText: "text-indigo-100",
    progressBarGradient: "from-indigo-400 via-sky-300 to-amber-300",
    cardBg: "bg-[#FFFDF7]",
    cardBorder: "border-amber-500/85",
    cardShadow: "shadow-[0_20px_50px_rgba(49,46,129,0.35)]",
    cardRing: "ring-2 ring-amber-300/50",
    qHindiText: "text-[#111827]",
    qEngText: "text-[#374151]",
  },
];

const POSITIONAL_OPTION_PATTERN =
  /\b(all of the above|none of the above|both [a-d] and [a-d]|above all)\b|उपरोक्त सभी|इनमें से कोई नहीं|दोनों/i;

function shuffleQuestionOptions(q: ParsedQuizQuestion): ParsedQuizQuestion {
  const keys: Array<"A" | "B" | "C" | "D"> = ["A", "B", "C", "D"];
  if (!q?.options) return q;

  // Preserve order if an option references positional wording like "All of the above"
  const hasPositionalOption = keys.some((k) => {
    const opt = q.options[k];
    return (
      POSITIONAL_OPTION_PATTERN.test(opt?.en || "") ||
      POSITIONAL_OPTION_PATTERN.test(opt?.hi || "")
    );
  });
  if (hasPositionalOption) return q;

  const pairs = keys.map((k) => ({ origKey: k, opt: q.options[k] }));
  for (let i = pairs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
  }

  const newOptions = {
    A: pairs[0].opt,
    B: pairs[1].opt,
    C: pairs[2].opt,
    D: pairs[3].opt,
  };
  const newCorrectIdx = pairs.findIndex((p) => p.origKey === q.correctAnswer);
  const newCorrectAnswer = newCorrectIdx >= 0 ? keys[newCorrectIdx] : q.correctAnswer;

  return {
    ...q,
    options: newOptions,
    correctAnswer: newCorrectAnswer,
  };
}

function QuizPlayInner() {
  const { language } = useLanguage();
  const searchParams = useSearchParams();
  const quizIdParam = searchParams.get("id");

  // Participant Entry State
  const [participantName, setParticipantName] = useState("");
  const [participantPhone, setParticipantPhone] = useState("");
  const [quizPhoneError, setQuizPhoneError] = useState("");
  const [, setImageLibTick] = useState(0);
  const [attendeeDocId, setAttendeeDocId] = useState<string | null>(null);
  const [quizStarted, setQuizStarted] = useState(false);
  const quizStartedRef = useRef(false);
  quizStartedRef.current = quizStarted;

  // Quiz Content & Admin Config State
  const [quizTitle, setQuizTitle] = useState("Bhagavad-gītā Wisdom Challenge");
  const [questions, setQuestions] = useState<ParsedQuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [timerDuration, setTimerDuration] = useState<number>(10);

  // Gaming & Timer State
  const [timeLeft, setTimeLeft] = useState<number>(10);
  const [streak, setStreak] = useState<number>(0);
  const [maxStreak, setMaxStreak] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [floatingScore, setFloatingScore] = useState<number | null>(null);
  const [isTimeUp, setIsTimeUp] = useState(false);

  // Interaction State
  const [selectedOption, setSelectedOption] = useState<'A' | 'B' | 'C' | 'D' | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [answersLog, setAnswersLog] = useState<{ questionId: number; selected: string; correct: string; isCorrect: boolean }[]>([]);
  
  // Dynamic Quiz Theme Selection (Approach B: Randomly picks from 12 harmonious pairs per play session)
  const [activeTheme, setActiveTheme] = useState<QuizThemeCombination>(() => {
    return QUIZ_THEMES[Math.floor(Math.random() * QUIZ_THEMES.length)];
  });
  
  // Audio Controls (Configured centrally by Admin)
  const [soundFxEnabled, setSoundFxEnabled] = useState(true);
  const [bgMusicPlaying, setBgMusicPlaying] = useState(false);
  const [bgMusicVolume, setBgMusicVolume] = useState<number>(0.35);
  
  // Completion & Certificate State
  const [isComplete, setIsComplete] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [certificateId, setCertificateId] = useState("");
  const [printMode, setPrintMode] = useState<"cert-only" | "full-report">("cert-only");
  const [showReviewDetails, setShowReviewDetails] = useState<boolean>(false);
  const [whatsappCards, setWhatsappCards] = useState<WhatsappCommunityCard[]>(() =>
    getStoredWhatsappCards()
  );

  // Free Classes Offer & Registration Modals
  const [showClassOfferModal, setShowClassOfferModal] = useState<boolean>(false);
  const [showClassRegisterModal, setShowClassRegisterModal] = useState<boolean>(false);
  const [classFormSubmitting, setClassFormSubmitting] = useState<boolean>(false);
  const [classFormSubmitted, setClassFormSubmitted] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>("");
  const [classFormData, setClassFormData] = useState({
    name: "",
    email: "",
    whatsapp: "",
    gender: "",
    age: "",
    language: "",
    classMode: "",
    occupation: "",
    currentLocation: "",
    nativePlace: "",
  });

  // Thinking State (> 5s contemplation) & Animations
  const [isThinking, setIsThinking] = useState(false);
  const [wrongAnimation, setWrongAnimation] = useState(false);
  const [correctAnimation, setCorrectAnimation] = useState(false);
  const [animKey, setAnimKey] = useState<number>(Date.now());
  const thinkingTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Audio & Timer References
  const correctAudioRef = useRef<HTMLAudioElement | null>(null);
  const wrongAudioRef = useRef<HTMLAudioElement | null>(null);
  const bgAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const autoAdvanceRef = useRef<NodeJS.Timeout | null>(null);
  const regEmailInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetchWhatsappCardsFromFirestore().then(setWhatsappCards).catch(() => {});
    const unsubWa = subscribeWhatsappCards(setWhatsappCards);
    return () => unsubWa();
  }, []);

  useEffect(() => {
    if (showClassRegisterModal && !classFormSubmitted) {
      const id = setTimeout(() => {
        regEmailInputRef.current?.focus();
      }, 80);
      return () => clearTimeout(id);
    }
  }, [showClassRegisterModal, classFormSubmitted]);

  // Web Audio Context Synthesizer Fallback (100% reliable on iOS & Android mobile + Desktop)
  const playSynthesizedChime = (type: "correct" | "wrong") => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioContextRef.current) {
        audioContextRef.current = new AudioCtx();
      }
      const ctx = audioContextRef.current;
      if (ctx.state === "suspended") {
        ctx.resume();
      }

      if (type === "correct") {
        // High-pitched pleasant victory chime (E5 -> G#5 -> B5 arpeggio)
        const notes = [659.25, 830.61, 987.77];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.08);
          gain.gain.setValueAtTime(0.2, ctx.currentTime + idx * 0.08);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.08 + 0.35);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + idx * 0.08);
          osc.stop(ctx.currentTime + idx * 0.08 + 0.4);
        });
      } else {
        // Low double buzz (150Hz -> 110Hz)
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(160, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(110, ctx.currentTime + 0.28);
        gain.gain.setValueAtTime(0.25, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.32);
      }
    } catch (e) {
      console.warn("AudioContext fallback error:", e);
    }
  };

  // Helper to ensure looping across all browsers (loop=true + onended handler)
  const attachAudioLoop = (audio: HTMLAudioElement) => {
    audio.loop = true;
    audio.onended = () => {
      audio.currentTime = 0;
      audio.play().catch(() => {});
    };
  };

  // 4 Pastel Pill Styles matching uploaded design
  const pillStyles = {
    A: {
      bg: "bg-[#EBF7EE] hover:bg-[#DDF2E2] border-[#B7E4C4] text-[#144723]",
      circle: "bg-[#2E7D32] text-white",
      icon: <Leaf className="w-5 h-5 text-[#2E7D32]/80 shrink-0" />
    },
    B: {
      bg: "bg-[#E6F7FA] hover:bg-[#D5F2F7] border-[#ADE4EE] text-[#0A434F]",
      circle: "bg-[#0288D1] text-white",
      icon: <InfinityIcon className="w-5 h-5 text-[#0288D1]/80 shrink-0" />
    },
    C: {
      bg: "bg-[#FFF6E9] hover:bg-[#FFEECF] border-[#FFDFAD] text-[#613A05]",
      circle: "bg-[#E67E22] text-white",
      icon: <FlaskConical className="w-5 h-5 text-[#E67E22]/80 shrink-0" />
    },
    D: {
      bg: "bg-[#F6EEFA] hover:bg-[#EFE2F6] border-[#DFBFEF] text-[#481A5D]",
      circle: "bg-[#8E44AD] text-white",
      icon: <RefreshCw className="w-4 h-4 text-[#8E44AD]/80 shrink-0" />
    },
  };

  // Load Quiz & Audio Setup
  useEffect(() => {
    // Preload animated GIFs immediately into browser cache
    if (typeof window !== "undefined") {
      const img1 = new window.Image();
      img1.src = "/images/quiz/dance.gif";
      const img2 = new window.Image();
      img2.src = "/images/quiz/cry.gif";
    }

    const cAudio = new Audio("/audio/correct.mp3");
    cAudio.preload = "auto";
    correctAudioRef.current = cAudio;

    const wAudio = new Audio("/audio/wrong.mp3");
    wAudio.preload = "auto";
    wrongAudioRef.current = wAudio;

    const bAudio = new Audio("/audio/bg-music.mp3");
    bAudio.preload = "auto";
    attachAudioLoop(bAudio);
    bAudio.volume = 0.35;
    bgAudioRef.current = bAudio;

    // Catalog of standard featured quizzes
    const DEFAULT_CATALOG: Record<string, { en: string; hi: string }> = {
      "bg-overview": {
        en: "Bhagavad-gītā Wisdom Challenge",
        hi: "श्रीमद्भगवद्गीता ज्ञान प्रश्नोत्तरी"
      },
      "krishna-philosophy": {
        en: "Krishna Katha & Vaishnava Philosophy",
        hi: "कृष्ण कथा एवं वैष्णव दर्शन प्रश्नोत्तरी"
      },
      "temple-rituals": {
        en: "Vedic Culture & Temple Traditions",
        hi: "वैदिक संस्कृति एवं मंदिर परंपराएं"
      },
      "ramayan-quiz": {
        en: "Ramayana Wisdom & Values Challenge",
        hi: "रामायण ज्ञान एवं आदर्श प्रश्नोत्तरी"
      },
      "ramayan": {
        en: "Ramayana Wisdom & Values Challenge",
        hi: "रामायण ज्ञान एवं आदर्श प्रश्नोत्तरी"
      },
      "gita": {
        en: "Bhagavad-gītā Wisdom Challenge",
        hi: "श्रीमद्भगवद्गीता ज्ञान प्रश्नोत्तरी"
      }
    };

    const extractTitle = (item: any): string => {
      if (!item) return "";
      if (typeof item === "string") return item;
      if (typeof item.title === "string") return item.title;
      if (typeof item.title === "object" && item.title) {
        return item.title[language] || item.title.en || item.title.hi || "";
      }
      if (typeof item.name === "string") return item.name;
      if (typeof item.quizTitle === "string") return item.quizTitle;
      return "";
    };

    const loadData = async () => {
      // 1. Direct title/name override from URL query (e.g. ?title=Ramayan+Quiz)
      const titleFromParam = searchParams.get("title") || searchParams.get("name");
      if (titleFromParam) {
        setQuizTitle(titleFromParam);
      } else if (quizIdParam && DEFAULT_CATALOG[quizIdParam]) {
        setQuizTitle(DEFAULT_CATALOG[quizIdParam][language] || DEFAULT_CATALOG[quizIdParam].en);
      }

      try {
        const stored = localStorage.getItem("sr_custom_quizzes");
        if (stored) {
          const list = JSON.parse(stored);
          if (list.length > 0) {
            const selected = quizIdParam ? list.find((q: any) => q.id === quizIdParam) : list[0];
            if (selected) {
              const dynamicTitle = extractTitle(selected);
              if (dynamicTitle && !titleFromParam) {
                setQuizTitle(dynamicTitle);
              }
              if (!quizStartedRef.current) {
                setQuestions(selected.questions || []);
              }
              if (selected.timerSeconds !== undefined) {
                setTimerDuration(Number(selected.timerSeconds));
                setTimeLeft(Number(selected.timerSeconds));
              }
              if (selected.bgMusicVolume !== undefined) {
                setBgMusicVolume(Number(selected.bgMusicVolume));
              }
              if (selected.bgMusicUrl && typeof window !== "undefined") {
                const resolvedBg = await resolveAudioUrlAsync(selected.bgMusicUrl);
                if (resolvedBg) {
                  const customBg = new Audio(resolvedBg);
                  customBg.preload = "auto";
                  attachAudioLoop(customBg);
                  customBg.volume = selected.bgMusicVolume !== undefined ? Number(selected.bgMusicVolume) : 0.35;
                  bgAudioRef.current = customBg;
                }
              }
              if (selected.correctSoundUrl && typeof window !== "undefined") {
                const resolvedCorrect = await resolveAudioUrlAsync(selected.correctSoundUrl);
                if (resolvedCorrect) {
                  const customCorrect = new Audio(resolvedCorrect);
                  customCorrect.preload = "auto";
                  correctAudioRef.current = customCorrect;
                }
              }
              if (selected.wrongSoundUrl && typeof window !== "undefined") {
                const resolvedWrong = await resolveAudioUrlAsync(selected.wrongSoundUrl);
                if (resolvedWrong) {
                  const customWrong = new Audio(resolvedWrong);
                  customWrong.preload = "auto";
                  wrongAudioRef.current = customWrong;
                }
              }
              return;
            }
          }
        }
      } catch (e) {
        console.warn("Could not load custom quizzes from local storage:", e);
      }

      if (quizIdParam) {
        try {
          const snap = await getDoc(doc(db, "quizzes", quizIdParam));
          if (snap.exists()) {
            const data: any = snap.data();
            const dynamicTitle = extractTitle(data);
            if (dynamicTitle && !titleFromParam) {
              setQuizTitle(dynamicTitle);
            }
            if (!quizStartedRef.current) {
              setQuestions(data.questions || []);
            }
            if (data.timerSeconds !== undefined) {
              setTimerDuration(Number(data.timerSeconds));
              setTimeLeft(Number(data.timerSeconds));
            }
            if (data.bgMusicVolume !== undefined) {
              setBgMusicVolume(Number(data.bgMusicVolume));
            }
            if (data.bgMusicUrl && typeof window !== "undefined") {
              const resolvedBg = await resolveAudioUrlAsync(data.bgMusicUrl);
              if (resolvedBg) {
                const customBg = new Audio(resolvedBg);
                customBg.preload = "auto";
                attachAudioLoop(customBg);
                customBg.volume = data.bgMusicVolume !== undefined ? Number(data.bgMusicVolume) : 0.35;
                bgAudioRef.current = customBg;
              }
            }
            if (data.correctSoundUrl && typeof window !== "undefined") {
              const resolvedCorrect = await resolveAudioUrlAsync(data.correctSoundUrl);
              if (resolvedCorrect) {
                const customCorrect = new Audio(resolvedCorrect);
                customCorrect.preload = "auto";
                correctAudioRef.current = customCorrect;
              }
            }
            if (data.wrongSoundUrl && typeof window !== "undefined") {
              const resolvedWrong = await resolveAudioUrlAsync(data.wrongSoundUrl);
              if (resolvedWrong) {
                const customWrong = new Audio(resolvedWrong);
                customWrong.preload = "auto";
                wrongAudioRef.current = customWrong;
              }
            }
            return;
          }
        } catch (e) {
          console.warn("Could not fetch quiz from Firestore", e);
        }
      }

      const res = parseCSVToQuestions(SAMPLE_CSV_CONTENT);
      if (!quizStartedRef.current) {
        setQuestions(res.questions);
      }
      setTimerDuration(10);
      setTimeLeft(10);
    };

    loadData();
    fetchImageLibraryFromFirestore()
      .then(() => setImageLibTick((n) => n + 1))
      .catch(() => {});

    return () => {
      if (bgAudioRef.current) {
        bgAudioRef.current.pause();
        bgAudioRef.current = null;
      }
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current);
    };
  }, [quizIdParam, language]);

  // Start Quiz
  const handleStartQuiz = (e: React.FormEvent) => {
    e.preventDefault();
    if (!participantName.trim()) return;

    const cleanPhone = participantPhone.replace(/\D/g, "");
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setQuizPhoneError(
        language === "hi"
          ? "कृपया 10 अंकों का सही भारतीय मोबाइल नंबर दर्ज करें (+91 की आवश्यकता नहीं है)।"
          : "Please enter a valid 10-digit Indian mobile number (without +91)."
      );
      return;
    }
    setQuizPhoneError("");

    // Approach B: Pick a fresh surprise theme combination & jumble options on every quiz start
    setActiveTheme(QUIZ_THEMES[Math.floor(Math.random() * QUIZ_THEMES.length)]);
    setQuestions((prev) => prev.map(shuffleQuestionOptions));

    // Unlock Web Audio context & audio elements on user interaction (vital for Mobile browsers)
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        if (!audioContextRef.current) audioContextRef.current = new AudioCtx();
        if (audioContextRef.current.state === "suspended") {
          audioContextRef.current.resume();
        }
      }
      if (correctAudioRef.current) {
        correctAudioRef.current.load();
      }
      if (wrongAudioRef.current) {
        wrongAudioRef.current.load();
      }
    } catch (e) {}

    const uniqueCertId = "SR-" + Math.floor(100000 + Math.random() * 900000);
    setCertificateId(uniqueCertId);
    
    // Auto populate participant name & WhatsApp phone into registration form state
    const cleanName = participantName
      .trim()
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(" ");

    setClassFormData((prev) => ({
      ...prev,
      name: cleanName,
      whatsapp: participantPhone.trim(),
    }));

    // Save attendee to Firestore collection "quiz_attendees"
    try {
      const now = new Date();
      const attData = {
        name: cleanName,
        mobile: participantPhone.trim() || "",
        phone: participantPhone.trim() || "",
        quizId: quizIdParam || "vedic-quiz",
        quizTitle: quizTitle || "Vedic Quiz Challenge",
        score: 0,
        totalMarks: questions.reduce((a, b) => a + b.points, 0) || 100,
        percentage: 0,
        certificateId: uniqueCertId,
        status: "Started",
        attendedAt: now.toISOString(),
        date: now.toISOString().split("T")[0],
        createdAt: now.toISOString(),
      };
      addDoc(collection(db, "quiz_attendees"), attData).then((docRef) => {
        setAttendeeDocId(docRef.id);
        if (typeof window !== "undefined") {
          const existing: any[] = JSON.parse(localStorage.getItem("sr_quiz_attendees") || "[]");
          existing.unshift({ id: docRef.id, ...attData });
          localStorage.setItem("sr_quiz_attendees", JSON.stringify(existing.slice(0, 500)));
        }
      }).catch((err) => {
        console.warn("Could not record attendee to Firestore:", err);
      });
    } catch (e) {}

    setQuizStarted(true);
    setCurrentIndex(0);
    setScore(0);
    setStreak(0);
    setAnswersLog([]);
    setIsComplete(false);
    setIsAnswered(false);
    setSelectedOption(null);
    setTimeLeft(timerDuration);

    if (bgAudioRef.current) {
      bgAudioRef.current.currentTime = 0;
      bgAudioRef.current.play().then(() => setBgMusicPlaying(true)).catch(() => {});
    }
  };

  // Toggle Background Music
  const toggleBgMusic = () => {
    if (!bgAudioRef.current) return;
    if (bgMusicPlaying) {
      bgAudioRef.current.pause();
      setBgMusicPlaying(false);
    } else {
      bgAudioRef.current.play().then(() => setBgMusicPlaying(true)).catch(() => {});
    }
  };

  // Sound FX Player with HTML5 Audio and Web Audio fallback
  const playFx = (type: "correct" | "wrong") => {
    if (!soundFxEnabled) return;
    let audioPlayed = false;
    try {
      if (type === "correct" && correctAudioRef.current) {
        correctAudioRef.current.currentTime = 0;
        const p = correctAudioRef.current.play();
        if (p !== undefined) {
          p.then(() => { audioPlayed = true; }).catch(() => {
            // Mobile browser policy fallback
            playSynthesizedChime("correct");
          });
        }
      } else if (type === "wrong" && wrongAudioRef.current) {
        wrongAudioRef.current.currentTime = 0;
        const p = wrongAudioRef.current.play();
        if (p !== undefined) {
          p.then(() => { audioPlayed = true; }).catch(() => {
            // Mobile browser policy fallback
            playSynthesizedChime("wrong");
          });
        }
      }
    } catch (e) {
      playSynthesizedChime(type);
    }
  };

  // Countdown Timer Logic
  useEffect(() => {
    if (!quizStarted || isAnswered || isComplete || timerDuration === 0) return;

    setTimeLeft(timerDuration);
    setIsTimeUp(false);

    timerIntervalRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerIntervalRef.current!);
          handleTimeOut();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [currentIndex, quizStarted, isAnswered, isComplete, timerDuration]);

  // Contemplation & Thinking Animation (Triggers if player waits > 5s on question)
  useEffect(() => {
    if (!quizStarted || isAnswered || isComplete) {
      setIsThinking(false);
      if (thinkingTimerRef.current) clearTimeout(thinkingTimerRef.current);
      return;
    }

    setIsThinking(false);
    if (thinkingTimerRef.current) clearTimeout(thinkingTimerRef.current);

    thinkingTimerRef.current = setTimeout(() => {
      setIsThinking(true);
    }, 5000);

    return () => {
      if (thinkingTimerRef.current) clearTimeout(thinkingTimerRef.current);
    };
  }, [currentIndex, quizStarted, isAnswered, isComplete]);

  // Handle Timeout
  const handleTimeOut = () => {
    if (isAnswered) return;
    setIsAnswered(true);
    setIsTimeUp(true);
    setIsThinking(false);
    if (thinkingTimerRef.current) clearTimeout(thinkingTimerRef.current);
    setStreak(0);
    playFx("wrong");

    // Show Big Crying Animation 'cry.jpg' in front of screen for 1.5s
    setWrongAnimation(true);

    const currentQ = questions[currentIndex];
    setAnswersLog((prev) => [
      ...prev,
      {
        questionId: currentQ.id,
        selected: "TIMEOUT",
        correct: currentQ.correctAnswer,
        isCorrect: false,
      },
    ]);

    // Auto-advance within strictly 1.5 seconds on timeup automatically
    if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current);
    autoAdvanceRef.current = setTimeout(() => {
      setWrongAnimation(false);
      handleNextQuestion();
    }, 1500);
  };

  // Handle Option Select
  const handleSelectOption = (optKey: 'A' | 'B' | 'C' | 'D') => {
    if (isAnswered) return;

    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current);
    if (thinkingTimerRef.current) clearTimeout(thinkingTimerRef.current);
    setIsThinking(false);

    setSelectedOption(optKey);
    setIsAnswered(true);

    const currentQ = questions[currentIndex];
    const isCorrect = optKey === currentQ.correctAnswer;

    setAnswersLog((prev) => [
      ...prev,
      {
        questionId: currentQ.id,
        selected: optKey,
        correct: currentQ.correctAnswer,
        isCorrect,
      },
    ]);

    if (isCorrect) {
      const newStreak = streak + 1;
      setStreak(newStreak);
      if (newStreak > maxStreak) setMaxStreak(newStreak);

      const pointsEarned = currentQ.points;
      const totalPossible = questions.reduce((a, b) => a + b.points, 0) || 100;
      setScore((s) => Math.min(totalPossible, s + pointsEarned));
      setFloatingScore(pointsEarned);
      playFx("correct");
      // Trigger Lively Dancing Celebration Animation (restarts from frame 0)
      setAnimKey(Date.now());
      setCorrectAnimation(true);

      confetti({
        particleCount: 65,
        spread: 70,
        origin: { y: 0.6 },
        colors: ["#D97706", "#F59E0B", "#F43F5E", "#10B981", "#8B5CF6"],
        shapes: ["circle"],
      });

      setTimeout(() => setFloatingScore(null), 1200);

      // Auto-advance within strictly 2 seconds on correct answer (no waiting for 10s)
      if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current);
      autoAdvanceRef.current = setTimeout(() => {
        setCorrectAnimation(false);
        handleNextQuestion();
      }, 2000);
    } else {
      setStreak(0);
      playFx("wrong");
      // Trigger Lively Crying Sadness Animation (restarts from frame 0)
      setAnimKey(Date.now());
      setWrongAnimation(true);

      // Auto-advance within strictly 1.5 seconds on wrong answer
      if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current);
      autoAdvanceRef.current = setTimeout(() => {
        setWrongAnimation(false);
        handleNextQuestion();
      }, 1500);
    }
  };

  // Move to next question or complete
  const handleNextQuestion = () => {
    if (autoAdvanceRef.current) {
      clearTimeout(autoAdvanceRef.current);
      autoAdvanceRef.current = null;
    }
    setWrongAnimation(false);
    setCorrectAnimation(false);
    setIsThinking(false);

    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((prev) => prev + 1);
      setSelectedOption(null);
      setIsAnswered(false);
      setIsTimeUp(false);
      setTimeLeft(timerDuration);
    } else {
      setIsComplete(true);

      // Update attendee completion in Firestore
      try {
        const totalM = questions.reduce((a, b) => a + b.points, 0) || 100;
        const finalScore = Math.min(totalM, score);
        const pct = totalM > 0 ? Math.min(100, Math.round((finalScore / totalM) * 100)) : 0;
        if (attendeeDocId) {
          updateDoc(doc(db, "quiz_attendees", attendeeDocId), {
            score: finalScore,
            percentage: pct,
            status: "Completed",
            completedAt: new Date().toISOString(),
          }).catch(() => {});
        }
        if (typeof window !== "undefined") {
          const existing: any[] = JSON.parse(localStorage.getItem("sr_quiz_attendees") || "[]");
          const updated = existing.map((a) =>
            a.id === attendeeDocId
              ? { ...a, score: finalScore, percentage: pct, status: "Completed", completedAt: new Date().toISOString() }
              : a
          );
          localStorage.setItem("sr_quiz_attendees", JSON.stringify(updated));
        }
      } catch (e) {}

      // Scroll immediately to the top of the viewport
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      }

      // Stop background sound upon quiz completion
      if (bgAudioRef.current) {
        bgAudioRef.current.pause();
        bgAudioRef.current.currentTime = 0;
        setBgMusicPlaying(false);
      }

      confetti({
        particleCount: 160,
        spread: 100,
        origin: { y: 0.5 },
      });

      // Show Free Class Offer Modal right after quiz completion
      setShowClassOfferModal(true);
    }
  };

  // Free Classes Offer: Click "Yes"
  const handleAcceptFreeClassOffer = () => {
    setShowClassOfferModal(false);
    const cleanName = (participantName || "")
      .trim()
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(" ");

    setClassFormData((prev) => ({
      ...prev,
      name: cleanName,
      whatsapp: participantPhone ? participantPhone.trim() : prev.whatsapp,
    }));
    setShowClassRegisterModal(true);
  };

  // Free Classes Offer: Click "No"
  const handleDeclineFreeClassOffer = () => {
    setShowClassOfferModal(false);
    // Directly reveals the results screen with marks & certificate download
  };

  // Submit Free Class Registration
  const handleSubmitClassRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    // Strict validation: all information is mandatory
    if (
      !classFormData.name.trim() ||
      !classFormData.email.trim() ||
      !classFormData.whatsapp.trim() ||
      !classFormData.gender.trim() ||
      !classFormData.age.trim() ||
      !classFormData.language.trim() ||
      !classFormData.classMode.trim() ||
      !classFormData.occupation.trim() ||
      !classFormData.currentLocation.trim() ||
      !classFormData.nativePlace.trim()
    ) {
      setFormError(
        language === "hi" ? "कृपया सभी आवश्यक विवरण भरें।" : "Please fill all required details."
      );
      return;
    }

    setClassFormSubmitting(true);

    try {
      const totalMarks = questions.reduce((a, b) => a + b.points, 0);

      const regRecord = {
        classId: "vedic-quiz-free-classes",
        classTitle: {
          en: `Vedic Quiz Challenge Free Classes (${classFormData.classMode})`,
          hi: `वैदिक क्विज़ निःशुल्क कक्षाएं (${classFormData.classMode})`
        },
        name: classFormData.name.trim(),
        fullName: classFormData.name.trim(),
        email: classFormData.email.trim(),
        whatsapp: classFormData.whatsapp.trim(),
        phone: classFormData.whatsapp.trim(),
        gender: classFormData.gender,
        age: classFormData.age,
        language: classFormData.language,
        classMode: classFormData.classMode,
        preferredMode: classFormData.classMode,
        occupation: classFormData.occupation,
        currentLocation: classFormData.currentLocation.trim(),
        nativePlace: classFormData.nativePlace.trim(),
        quizTitle: quizTitle,
        score: `${score} / ${totalMarks} (${Math.round((score / totalMarks) * 100)}%)`,
        source: "Vedic Quiz Challenge",
        createdAt: new Date().toISOString(),
      };

      // 1. Direct save to Firestore 'classRegistrations'
      let savedId = `reg-${Date.now()}`;
      try {
        const docRef = await addDoc(collection(db, "classRegistrations"), regRecord);
        savedId = docRef.id;
      } catch (dbErr) {
        console.warn("Firestore save fallback notice:", dbErr);
      }

      // 2. Direct save to LocalStorage so Admin Dashboard instantly displays it
      try {
        const cached = JSON.parse(localStorage.getItem("sr_class_registrations") || "[]");
        localStorage.setItem("sr_class_registrations", JSON.stringify([{ id: savedId, ...regRecord }, ...cached]));
      } catch (lsErr) {}

      // 3. Guaranteed server notification to madhavcarandas@gmail.com via /api/notify (Gmail SMTP primary)
      try {
        await fetch("/api/notify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "free_class_registration",
            details: {
              ...regRecord,
              id: savedId
            }
          })
        });
      } catch (notifyErr) {
        console.warn("Notify dispatch notice:", notifyErr);
      }

      // Instant UI confirmation — zero waiting latency!
      setClassFormSubmitted(true);
      setTimeout(() => {
        setShowClassRegisterModal(false);
      }, 1500);
    } catch (err) {
      console.error("Error submitting class registration:", err);
      setShowClassRegisterModal(false);
    } finally {
      setClassFormSubmitting(false);
    }
  };

  // Button 1: Download Certificate Only (Exact Landscape A4 PDF)
  const handleDownloadCertificateOnly = async () => {
    setGeneratingPdf(true);
    const cleanName = (participantName || "Devotee Seeker")
      .trim()
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(" ");

    try {
      const certElem = document.getElementById("official-devotional-certificate");
      if (certElem) {
        const html2canvasModule = await import("html2canvas");
        const html2canvas = html2canvasModule.default;
        const canvas = await html2canvas(certElem, {
          scale: 3,
          useCORS: true,
          logging: false,
          backgroundColor: "#FFFDF7",
        });
        const imgData = canvas.toDataURL("image/jpeg", 0.98);
        const { PDFDocument } = await import("pdf-lib");
        const pdfDoc = await PDFDocument.create();
        // Exact certificate aspect ratio matching 1024x615
        const page = pdfDoc.addPage([842, 506]);
        const jpgImage = await pdfDoc.embedJpg(imgData);
        page.drawImage(jpgImage, {
          x: 0,
          y: 0,
          width: 842,
          height: 506,
        });
        const pdfBytes = await pdfDoc.save();
        const blob = new Blob([new Uint8Array(pdfBytes)], { type: "application/pdf" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `SelfRealization_Certificate_${cleanName.replace(/\s+/g, "_")}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        return;
      }
    } catch (e: any) {
      console.warn("html2canvas capture warning, falling back to direct PDF generation:", e);
    }

    try {
      const totalMarks = questions.reduce((a, b) => a + b.points, 0) || 100;
      const finalScore = Math.min(totalMarks, score);
      const percentage = Math.min(100, totalMarks > 0 ? (finalScore / totalMarks) * 100 : 0);

      const pdfBytes = await generateQuizCertificatePdf({
        certificateId,
        participantName: cleanName,
        quizTitle,
        score: finalScore,
        totalMarks,
        percentage,
        dateStr: new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }),
      });

      const blob = new Blob([new Uint8Array(pdfBytes)], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      // Differentiated filename for Certificate Only
      a.download = `SelfRealization_Certificate_${cleanName.replace(/\s+/g, "_")}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e: any) {
      console.error("PDF generation error:", e);
      setPrintMode("cert-only");
      setTimeout(() => window.print(), 200);
    } finally {
      setGeneratingPdf(false);
    }
  };

  // Button 2: Download Full Report (Certificate on Page 1, Score & Review on Page 2+)
  const handleDownloadFullReport = () => {
    setPrintMode("full-report");
    setTimeout(() => {
      window.print();
    }, 150);
  };

  if (questions.length === 0) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center space-y-4">
        <Loader2 className="w-10 h-10 text-amber-600 animate-spin" />
        <p className="text-sm font-semibold text-gray-700">Loading Vedic Quiz Arena...</p>
      </div>
    );
  }

  // SCREEN 1: REGISTRATION & NAME INPUT
  if (!quizStarted) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 animate-fade-in">
        <div className="bg-white rounded-3xl p-8 sm:p-10 border border-amber-200 shadow-2xl space-y-6 text-center relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-3 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600" />
          
          <div className="relative w-20 h-20 mx-auto">
            <Image
              src="/images/logo.png"
              alt="SelfRealization Logo"
              fill
              className="object-contain"
              priority
            />
          </div>

          <div className="space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-700 bg-amber-100 px-3 py-1 rounded-full border border-amber-300">
              {language === "hi" ? "वैदिक प्रश्नोत्तरी मंच" : "Vedic Interactive Assessment"}
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
              {quizTitle}
            </h1>
            <p className="text-xs sm:text-sm text-gray-600">
              {language === "hi"
                ? "कृपया अपना नाम दर्ज करें ताकि आपका आधिकारिक वैदिक प्रमाण-पत्र जारी किया जा सके।"
                : "Enter your name to unlock the Gaming Quiz Arena and generate your personalized certificate."}
            </p>
            <LotusAccent className="my-1 opacity-70" />
          </div>

          <form onSubmit={handleStartQuiz} className="space-y-4 text-left">
            <div className="space-y-1">
              <label className="text-xs font-bold text-gray-700 uppercase">
                {language === "hi" ? "प्रतिभागी का पूरा नाम" : "Full Name for Certificate"} *
              </label>
              <input
                type="text"
                required
                value={participantName}
                onChange={(e) => setParticipantName(e.target.value)}
                placeholder={language === "hi" ? "उदा. अर्जुन शर्मा" : "e.g. Arjuna Sharma"}
                className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-200 outline-hidden text-sm font-semibold"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-gray-700 uppercase">
                {language === "hi"
                  ? "व्हाट्सएप नंबर (10 अंक, बिना +91 के)"
                  : "WhatsApp Number (10-digit Mobile, no +91)"} *
              </label>
              <input
                type="tel"
                required
                inputMode="numeric"
                maxLength={10}
                pattern="[6-9][0-9]{9}"
                value={participantPhone}
                onChange={(e) => {
                  const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 10);
                  setParticipantPhone(digitsOnly);
                  if (quizPhoneError) setQuizPhoneError("");
                }}
                placeholder={language === "hi" ? "उदा. 9876543210" : "e.g. 9876543210"}
                className={`w-full px-4 py-3 rounded-xl border focus:ring-2 outline-hidden text-sm font-medium ${
                  quizPhoneError
                    ? "border-rose-500 focus:border-rose-600 focus:ring-rose-200"
                    : "border-gray-200 focus:border-amber-500 focus:ring-amber-200"
                }`}
              />
              {quizPhoneError ? (
                <p className="text-xs font-semibold text-rose-600">{quizPhoneError}</p>
              ) : (
                <p className="text-[11px] text-gray-500">
                  {language === "hi"
                    ? "केवल 10 अंकों का मोबाइल नंबर लिखें (+91 लगाने की आवश्यकता नहीं)।"
                    : "Enter 10 digits only (e.g. 9876543210); +91 is not required."}
                </p>
              )}
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="w-full py-4 px-6 rounded-2xl font-black text-base text-white bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 hover:from-amber-700 hover:to-orange-700 shadow-xl shadow-orange-500/25 transition-all flex items-center justify-center gap-2 transform active:scale-95 cursor-pointer"
              >
                <Sparkles className="w-5 h-5 text-amber-200" />
                <span>{language === "hi" ? "क्विज़ शुरू करें" : "Start Quiz"}</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </form>

          <div className="flex items-center justify-center gap-4 text-xs text-gray-500 pt-2 border-t border-gray-100">
            <span>✓ {questions.length} {language === "hi" ? "प्रश्न" : "Questions"}</span>
            <span>•</span>
            <span>✓ {timerDuration}{language === "hi" ? " सेकंड / प्रश्न" : "s per Question"}</span>
            <span>•</span>
            <span>✓ {language === "hi" ? "आधिकारिक प्रमाण-पत्र" : "Official Certificate"}</span>
          </div>
        </div>
      </div>
    );
  }

  // SCREEN 3: QUIZ COMPLETE — EXACT CERTIFICATE & REVIEW
  if (isComplete) {
    const totalMarks = questions.reduce((a, b) => a + b.points, 0) || 100;
    const finalScore = Math.min(totalMarks, score);
    const percentage = totalMarks > 0 ? Math.min(100, (finalScore / totalMarks) * 100) : 0;
    const dateFormatted = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
    const formattedParticipantName = (participantName || "Devotee Seeker")
      .trim()
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(" ");

    return (
      <>
        {/* =========================================================================
            1. FREE CLASSES INVITATION POPUP MODAL (Guaranteed Screen Viewport Center)
            ========================================================================= */}
        {showClassOfferModal && (
          <div className="fixed inset-0 z-[99999] w-screen h-screen flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
            <div className="w-full max-w-lg bg-gradient-to-b from-[#FFFDF8] via-[#FFF9EE] to-[#FFF1D6] border-2 sm:border-4 border-amber-500 rounded-3xl p-6 sm:p-8 shadow-2xl text-center relative overflow-hidden animate-scale-in">
              
              {/* Website Official Logo Above the Pop-up */}
              <div className="relative w-36 h-20 mx-auto mb-2">
                <Image
                  src="/images/logo.png"
                  alt="SelfRealization Logo"
                  fill
                  className="object-contain"
                  priority
                />
              </div>

              <div className="space-y-2 mb-6">
                <span className="text-[11px] font-black tracking-widest uppercase px-3.5 py-1 rounded-full bg-amber-500/20 text-amber-900 border border-amber-400/50">
                  {language === "hi" ? "निःशुल्क आध्यात्मिक कक्षाएँ" : "FREE SPIRITUAL SESSIONS"}
                </span>

                <h3 className="text-xl sm:text-2xl font-black text-[#2B0E03] leading-snug pt-3">
                  {language === "hi"
                    ? "क्या आप हमारी निःशुल्क कक्षाओं में भाग लेना चाहेंगे?"
                    : "Would you like to attend our free classes?"}
                </h3>
                <p className="text-xs text-stone-600 pt-1.5 max-w-sm mx-auto">
                  {language === "hi"
                    ? "भगवद्गीता एवं वैदिक जीवनशैली का प्रामाणिक ज्ञान प्राप्त करें (ऑनलाइन और ऑफ़लाइन विकल्प उपलब्ध)।"
                    : "Learn authentic Bhagavad-gītā wisdom and Vedic lifestyle (Online & Offline options available)."}
                </p>
              </div>

              {/* Two Buttons: Yes and No */}
              <div className="grid grid-cols-2 gap-4 max-w-xs mx-auto">
                <button
                  type="button"
                  onClick={handleAcceptFreeClassOffer}
                  className="w-full py-3.5 px-4 rounded-xl font-black text-sm sm:text-base bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-lg shadow-emerald-700/25 transform active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>{language === "hi" ? "हाँ" : "Yes"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDeclineFreeClassOffer}
                  className="w-full py-3.5 px-4 rounded-xl font-bold text-sm sm:text-base bg-stone-200 hover:bg-stone-300 text-stone-800 border border-stone-300 transform active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>{language === "hi" ? "नहीं" : "No"}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            2. FREE CLASSES DETAILED REGISTRATION MODAL (Only Submit Button, Pre-filled Phone)
            ========================================================================= */}
        {showClassRegisterModal && (
          <div className="fixed inset-0 z-[99999] w-screen h-screen flex items-start sm:items-center justify-center p-3 sm:p-4 bg-black/90 backdrop-blur-md overflow-y-auto">
            <div className="w-full max-w-xl bg-gradient-to-b from-[#FFFDF9] via-[#FFF9EE] to-[#FFF3DC] border-2 sm:border-4 border-amber-500 rounded-3xl p-5 sm:p-7 shadow-2xl text-gray-900 relative my-auto sm:my-6">
              
              {/* Website Official Logo Above Registration Form */}
              <div className="relative w-28 h-16 mx-auto mb-2">
                <Image
                  src="/images/logo.png"
                  alt="SelfRealization Logo"
                  fill
                  className="object-contain"
                  priority
                />
              </div>

              {/* Header */}
              <div className="text-center pb-3 border-b border-amber-300/60 mb-4">
                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-amber-500/20 text-amber-950 font-bold text-xs mb-1">
                  <span>🌿</span>
                  <span>{language === "hi" ? "पंजीकरण फ़ॉर्म" : "Registration Form"}</span>
                </div>
                <h3 className="text-lg sm:text-xl font-black text-[#2B0E03]">
                  {language === "hi" ? "निःशुल्क कक्षाओं हेतु पंजीकरण" : "Registration for Free Vedic Classes"}
                </h3>
              </div>

              {/* Mandatory Fields Error Alert */}
              {formError && (
                <div className="p-3 mb-4 rounded-xl bg-rose-100 border-2 border-rose-400 text-rose-900 text-xs sm:text-sm font-bold flex items-center gap-2 animate-shake">
                  <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {classFormSubmitted ? (
                <div className="py-10 text-center space-y-3">
                  <div className="w-16 h-16 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto text-3xl shadow-md">
                    ✓
                  </div>
                  <h4 className="text-xl font-black text-emerald-900">
                    {language === "hi" ? "पंजीकरण सफल!" : "Registration Successful!"}
                  </h4>
                  <p className="text-xs sm:text-sm text-stone-600 max-w-sm mx-auto">
                    {language === "hi"
                      ? "आपका विवरण सफलतापूर्वक प्राप्त हो गया है। हमारी टीम शीघ्र ही आपसे संपर्क करेगी।"
                      : "Your details have been received successfully. Our team will contact you shortly."}
                  </p>
                  <p className="text-xs text-amber-800 font-bold">
                    {language === "hi"
                      ? "आपको आपके परिणाम और प्रमाण-पत्र पृष्ठ पर ले जाया जा रहा है..."
                      : "Taking you to your score and certificate page..."}
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmitClassRegistration} className="space-y-3 sm:space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    
                    {/* 1. Name */}
                    <div>
                      <label className="block text-[11px] sm:text-xs font-bold text-amber-950 mb-1">
                        {language === "hi" ? "नाम" : "Name"} <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={classFormData.name}
                        onChange={(e) => {
                          setClassFormData({ ...classFormData, name: e.target.value });
                          if (formError) setFormError("");
                        }}
                        placeholder={language === "hi" ? "उदा. गौर चंद्र" : "e.g. Gaur Chandra"}
                        className={`w-full px-3 py-2 text-xs sm:text-sm rounded-xl border focus:ring-1 focus:ring-amber-500 bg-white text-gray-900 outline-none ${
                          formError && !classFormData.name.trim() ? "border-rose-500 ring-1 ring-rose-400" : "border-amber-300 focus:border-amber-600"
                        }`}
                      />
                    </div>

                    {/* 2. Email (Focused automatically since Name is pre-filled) */}
                    <div>
                      <label className="block text-[11px] sm:text-xs font-bold text-amber-950 mb-1">
                        {language === "hi" ? "ईमेल आईडी" : "Email ID"} <span className="text-rose-600">*</span>
                      </label>
                      <input
                        ref={regEmailInputRef}
                        autoFocus
                        type="email"
                        required
                        value={classFormData.email}
                        onChange={(e) => {
                          setClassFormData({ ...classFormData, email: e.target.value });
                          if (formError) setFormError("");
                        }}
                        placeholder="your.email@example.com"
                        className={`w-full px-3 py-2 text-xs sm:text-sm rounded-xl border focus:ring-1 focus:ring-amber-500 bg-white text-gray-900 outline-none ${
                          formError && !classFormData.email.trim() ? "border-rose-500 ring-1 ring-rose-400" : "border-amber-300 focus:border-amber-600"
                        }`}
                      />
                    </div>

                    {/* 3. WhatsApp Number (Pre-filled from Quiz start form) */}
                    <div>
                      <label className="block text-[11px] sm:text-xs font-bold text-amber-950 mb-1">
                        {language === "hi" ? "व्हाट्सएप नंबर" : "WhatsApp Number"} <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="tel"
                        required
                        inputMode="numeric"
                        maxLength={10}
                        value={classFormData.whatsapp}
                        onChange={(e) => {
                          setClassFormData({
                            ...classFormData,
                            whatsapp: e.target.value.replace(/\D/g, "").slice(0, 10),
                          });
                          if (formError) setFormError("");
                        }}
                        placeholder={language === "hi" ? "उदा. 9876543210" : "e.g. 9876543210"}
                        className={`w-full px-3 py-2 text-xs sm:text-sm rounded-xl border focus:ring-1 focus:ring-amber-500 bg-white text-gray-900 outline-none ${
                          formError && !classFormData.whatsapp.trim() ? "border-rose-500 ring-1 ring-rose-400" : "border-amber-300 focus:border-amber-600"
                        }`}
                      />
                    </div>

                    {/* 4. Gender (Male and Female only) */}
                    <div>
                      <label className="block text-[11px] sm:text-xs font-bold text-amber-950 mb-1">
                        {language === "hi" ? "लिंग" : "Gender"} <span className="text-rose-600">*</span>
                      </label>
                      <select
                        required
                        value={classFormData.gender}
                        onChange={(e) => {
                          setClassFormData({ ...classFormData, gender: e.target.value });
                          if (formError) setFormError("");
                        }}
                        className={`w-full px-3 py-2 text-xs sm:text-sm rounded-xl border focus:ring-1 focus:ring-amber-500 bg-white text-gray-900 outline-none ${
                          formError && !classFormData.gender ? "border-rose-500 ring-1 ring-rose-400" : "border-amber-300 focus:border-amber-600"
                        }`}
                      >
                        <option value="">{language === "hi" ? "चुनें" : "Select"}</option>
                        <option value="Male">{language === "hi" ? "पुरुष" : "Male"}</option>
                        <option value="Female">{language === "hi" ? "महिला" : "Female"}</option>
                      </select>
                    </div>

                    {/* 5. Age */}
                    <div>
                      <label className="block text-[11px] sm:text-xs font-bold text-amber-950 mb-1">
                        {language === "hi" ? "आयु" : "Age"} <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="number"
                        required
                        min="5"
                        max="120"
                        value={classFormData.age}
                        onChange={(e) => {
                          setClassFormData({ ...classFormData, age: e.target.value });
                          if (formError) setFormError("");
                        }}
                        placeholder={language === "hi" ? "उदा. 24" : "e.g. 24"}
                        className={`w-full px-3 py-2 text-xs sm:text-sm rounded-xl border focus:ring-1 focus:ring-amber-500 bg-white text-gray-900 outline-none ${
                          formError && !classFormData.age.trim() ? "border-rose-500 ring-1 ring-rose-400" : "border-amber-300 focus:border-amber-600"
                        }`}
                      />
                    </div>

                    {/* 6. Language (English in English, Hindi in Hindi) */}
                    <div>
                      <label className="block text-[11px] sm:text-xs font-bold text-amber-950 mb-1">
                        {language === "hi" ? "भाषा" : "Language"} <span className="text-rose-600">*</span>
                      </label>
                      <select
                        required
                        value={classFormData.language}
                        onChange={(e) => {
                          setClassFormData({ ...classFormData, language: e.target.value });
                          if (formError) setFormError("");
                        }}
                        className={`w-full px-3 py-2 text-xs sm:text-sm rounded-xl border focus:ring-1 focus:ring-amber-500 bg-white text-gray-900 outline-none ${
                          formError && !classFormData.language ? "border-rose-500 ring-1 ring-rose-400" : "border-amber-300 focus:border-amber-600"
                        }`}
                      >
                        <option value="">{language === "hi" ? "चुनें" : "Select"}</option>
                        <option value="English">{language === "hi" ? "अंग्रेज़ी" : "English"}</option>
                        <option value="Hindi">{language === "hi" ? "हिन्दी" : "Hindi"}</option>
                      </select>
                    </div>

                    {/* 7. Class Mode */}
                    <div>
                      <label className="block text-[11px] sm:text-xs font-bold text-amber-950 mb-1">
                        {language === "hi" ? "कक्षा का माध्यम" : "Class Mode"} <span className="text-rose-600">*</span>
                      </label>
                      <select
                        required
                        value={classFormData.classMode}
                        onChange={(e) => {
                          setClassFormData({ ...classFormData, classMode: e.target.value });
                          if (formError) setFormError("");
                        }}
                        className={`w-full px-3 py-2 text-xs sm:text-sm rounded-xl border focus:ring-1 focus:ring-amber-500 bg-white text-gray-900 outline-none ${
                          formError && !classFormData.classMode ? "border-rose-500 ring-1 ring-rose-400" : "border-amber-300 focus:border-amber-600"
                        }`}
                      >
                        <option value="">{language === "hi" ? "चुनें" : "Select"}</option>
                        <option value="Online">{language === "hi" ? "ऑनलाइन" : "Online"}</option>
                        <option value="Offline">{language === "hi" ? "ऑफ़लाइन" : "Offline"}</option>
                      </select>
                    </div>

                    {/* 8. Occupation (Student, Professional, Businessman) */}
                    <div>
                      <label className="block text-[11px] sm:text-xs font-bold text-amber-950 mb-1">
                        {language === "hi" ? "व्यवसाय" : "Occupation"} <span className="text-rose-600">*</span>
                      </label>
                      <select
                        required
                        value={classFormData.occupation}
                        onChange={(e) => {
                          setClassFormData({ ...classFormData, occupation: e.target.value });
                          if (formError) setFormError("");
                        }}
                        className={`w-full px-3 py-2 text-xs sm:text-sm rounded-xl border focus:ring-1 focus:ring-amber-500 bg-white text-gray-900 outline-none ${
                          formError && !classFormData.occupation ? "border-rose-500 ring-1 ring-rose-400" : "border-amber-300 focus:border-amber-600"
                        }`}
                      >
                        <option value="">{language === "hi" ? "चुनें" : "Select"}</option>
                        <option value="Student">{language === "hi" ? "छात्र" : "Student"}</option>
                        <option value="Professional">{language === "hi" ? "कामकाजी पेशेवर" : "Professional"}</option>
                        <option value="Businessman">{language === "hi" ? "व्यवसायी" : "Businessman"}</option>
                      </select>
                    </div>

                    {/* 9. Currently Staying */}
                    <div>
                      <label className="block text-[11px] sm:text-xs font-bold text-amber-950 mb-1">
                        {language === "hi" ? "वर्तमान निवास" : "Currently Staying"} <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={classFormData.currentLocation}
                        onChange={(e) => {
                          setClassFormData({ ...classFormData, currentLocation: e.target.value });
                          if (formError) setFormError("");
                        }}
                        placeholder={language === "hi" ? "उदा. पुणे / मुंबई / दिल्ली" : "e.g. Pune / Mumbai / Delhi"}
                        className={`w-full px-3 py-2 text-xs sm:text-sm rounded-xl border focus:ring-1 focus:ring-amber-500 bg-white text-gray-900 outline-none ${
                          formError && !classFormData.currentLocation.trim() ? "border-rose-500 ring-1 ring-rose-400" : "border-amber-300 focus:border-amber-600"
                        }`}
                      />
                    </div>

                    {/* 10. Native Place */}
                    <div>
                      <label className="block text-[11px] sm:text-xs font-bold text-amber-950 mb-1">
                        {language === "hi" ? "मूल स्थान" : "Native Place"} <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={classFormData.nativePlace}
                        onChange={(e) => {
                          setClassFormData({ ...classFormData, nativePlace: e.target.value });
                          if (formError) setFormError("");
                        }}
                        placeholder={language === "hi" ? "उदा. वाराणसी / जयपुर / कोलकाता" : "e.g. Varanasi / Jaipur / Kolkata"}
                        className={`w-full px-3 py-2 text-xs sm:text-sm rounded-xl border focus:ring-1 focus:ring-amber-500 bg-white text-gray-900 outline-none ${
                          formError && !classFormData.nativePlace.trim() ? "border-rose-500 ring-1 ring-rose-400" : "border-amber-300 focus:border-amber-600"
                        }`}
                      />
                    </div>

                  </div>

                  {/* Action Button - Only Submit Button (Strict Mandatory Fill Required) */}
                  <div className="pt-3 border-t border-amber-200">
                    <button
                      type="submit"
                      disabled={classFormSubmitting}
                      className="w-full py-3.5 px-6 rounded-2xl font-black text-sm sm:text-base bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 hover:from-amber-700 text-white shadow-xl shadow-amber-700/25 flex items-center justify-center gap-2 cursor-pointer transition-all transform active:scale-98"
                    >
                      <Sparkles className="w-4 h-4 text-amber-200" />
                      <span>
                        {classFormSubmitting
                          ? (language === "hi" ? "जमा हो रहा है..." : "Submitting...")
                          : (language === "hi" ? "पंजीकरण जमा करें" : "Submit Registration")}
                      </span>
                    </button>
                  </div>
                </form>
              )}

            </div>
          </div>
        )}

        <div className={`max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8 animate-fade-in ${printMode === "cert-only" ? "cert-only-mode" : "full-report-mode"}`}>
        
        {/* Print Stylesheet for exact 1-page certificate & report */}
        <style jsx global>{`
          @media print {
            header, footer, nav, .no-print-area {
              display: none !important;
            }
            body, html {
              background: white !important;
              margin: 0 !important;
              padding: 0 !important;
            }
            .cert-only-mode .hide-on-cert-only {
              display: none !important;
            }
            .official-cert-card {
              page-break-after: avoid !important;
              break-after: avoid !important;
              page-break-inside: avoid !important;
              break-inside: avoid !important;
              width: 100% !important;
              max-width: 100% !important;
              aspect-ratio: 1024 / 615 !important;
              box-shadow: none !important;
              border: 0 !important;
              margin: 0 auto !important;
              padding: 0 !important;
            }
            .full-report-mode .official-cert-card {
              page-break-after: always !important;
              break-after: page !important;
            }
          }
        `}</style>

        {/* Top Control Bar */}
        <div className="no-print-area flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-amber-200 shadow-sm">
          <Link
            href="/quiz"
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-amber-800 hover:text-amber-900"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{language === "hi" ? "अन्य क्विज़ खेलें" : "Play Another Quiz"}</span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            {/* Button 1: Download Certificate */}
            <button
              type="button"
              onClick={handleDownloadCertificateOnly}
              disabled={generatingPdf}
              className="px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 text-white shadow-md flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4 text-amber-200" />
              <span>
                {language === "hi"
                  ? generatingPdf ? "बनाया जा रहा है..." : "प्रमाणपत्र डाउनलोड करें"
                  : generatingPdf ? "Generating..." : "Download Certificate"}
              </span>
            </button>

            {/* Button 2: Download Full Report */}
            <button
              type="button"
              onClick={handleDownloadFullReport}
              className="px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm bg-white border border-amber-300 hover:bg-amber-50 text-amber-900 shadow-xs flex items-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-amber-700" />
              <span>{language === "hi" ? "पूरी रिपोर्ट डाउनलोड करें" : "Download Full Report"}</span>
            </button>
          </div>
        </div>

        {/* Score Summary Banner */}
        <div className="hide-on-cert-only bg-white rounded-3xl p-6 sm:p-8 border border-amber-200 shadow-lg text-center space-y-4 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-3 bg-gradient-to-r from-amber-500 via-emerald-500 to-amber-600" />

          <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto shadow-inner text-2xl">
            🏆
          </div>

          <div>
            <h2 className="text-2xl font-black text-gray-900">
              {language === "hi"
                ? `बधाई हो, ${formattedParticipantName}!`
                : `Congratulations, ${formattedParticipantName}!`}
            </h2>
            <p className="text-xs text-gray-600 mt-0.5">
              {language === "hi"
                ? `आपने ${quizTitle} श्रद्धा और निष्ठा के साथ पूर्ण किया।`
                : `You have completed ${quizTitle} with devotion and sincerity.`}
            </p>
          </div>

          {/* Gaming Score HUD */}
          <div className="p-4 bg-gradient-to-br from-amber-50 to-orange-50 rounded-2xl border border-amber-200 flex items-center justify-around max-w-lg mx-auto">
            <div>
              <p className="text-2xl font-black text-amber-700">{score}</p>
              <p className="text-[10px] text-gray-500 font-semibold uppercase mt-0.5">
                {language === "hi" ? "अंक" : "Score"}
              </p>
            </div>
            <div className="h-7 w-px bg-amber-200" />
            <div>
              <p className="text-2xl font-black text-emerald-600">{percentage.toFixed(0)}%</p>
              <p className="text-[10px] text-gray-500 font-semibold uppercase mt-0.5">
                {language === "hi" ? "सटीकता" : "Accuracy"}
              </p>
            </div>
            <div className="h-7 w-px bg-amber-200" />
            <div>
              <p className="text-2xl font-black text-orange-600 flex items-center justify-center gap-1">
                <Flame className="w-4 h-4 fill-orange-500" />
                <span>{maxStreak}</span>
              </p>
              <p className="text-[10px] text-gray-500 font-semibold uppercase mt-0.5">
                {language === "hi" ? "सर्वश्रेष्ठ स्ट्रीक" : "Best Streak"}
              </p>
            </div>
          </div>
        </div>

        {/* OFFICIAL DEVOTIONAL CERTIFICATE (EXACT TEMPLATE & EXACT SIZE) */}
        <div 
          id="official-devotional-certificate"
          className="official-cert-card relative w-full aspect-[1024/615] rounded-3xl overflow-hidden shadow-2xl border-4 border-amber-600 bg-[#FAF8F5]"
        >
          {/* Official Clean Blank Certificate Template */}
          <Image
            src="/images/certificate-template-blank.jpg"
            alt="Official Certificate"
            fill
            className="object-cover"
            priority
          />

          {/* Dynamic Content Layer Overlaid with Precise Center Alignment */}
          <div className="absolute inset-0 pointer-events-none select-none">
            
            {/* Blank Zone 1: Participant Name (Curvy, Stylish Italic Calligraphy, Middle of Gap, Size Calibrated) */}
            <div className="absolute inset-x-0 top-[47%] -translate-y-1/2 text-center px-16 sm:px-28">
              <span 
                className="text-xl sm:text-3xl md:text-4xl lg:text-[2.75rem] font-medium text-[#381105] tracking-normal drop-shadow-xs italic inline-block leading-tight select-text"
                style={{ fontFamily: "'Great Vibes', 'Alex Brush', cursive, serif" }}
              >
                {formattedParticipantName}
              </span>
            </div>

            {/* Blank Zone 2: Course / Quiz Title */}
            <div className="absolute inset-x-0 top-[61.5%] -translate-y-1/2 text-center px-16 sm:px-28">
              <p className="text-xs sm:text-base md:text-lg lg:text-xl font-serif font-black text-[#8c1414] tracking-tight">
                “{quizTitle}”
              </p>
            </div>

            {/* Blank Zone 2b: Score Line (Moved up so it does NOT touch the bottom logo) */}
            <div className="absolute inset-x-0 top-[66%] -translate-y-1/2 text-center px-16 sm:px-28">
              <p className="text-[10px] sm:text-xs md:text-sm font-semibold text-gray-800">
                securing a score of <strong>{score} / {totalMarks} ({percentage.toFixed(1)}%)</strong>.
              </p>
            </div>

            {/* Bottom-Left Metadata: Date (Aligned directly next to 📅 :) */}
            <div className="absolute left-[16.2%] top-[78.8%] -translate-y-1/2 text-left">
              <span className="text-[9px] sm:text-[11px] md:text-xs font-bold text-[#3d1d07] font-mono leading-none">
                {dateFormatted}
              </span>
            </div>

            {/* Bottom-Left Metadata: ID (Aligned directly next to 🪪 :) */}
            <div className="absolute left-[16.2%] top-[83.6%] -translate-y-1/2 text-left">
              <span className="text-[9px] sm:text-[11px] md:text-xs font-bold text-[#3d1d07] font-mono leading-none">
                {certificateId}
              </span>
            </div>

          </div>
        </div>

        {/* Buttons underneath Certificate */}
        <div className="no-print-area flex flex-col sm:flex-row gap-4 justify-center pt-2">
          <button
            type="button"
            onClick={handleDownloadCertificateOnly}
            disabled={generatingPdf}
            className="py-3 px-6 rounded-xl font-bold text-xs sm:text-sm bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 hover:from-amber-700 text-white shadow-lg flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4 text-amber-200" />
            <span>
              {language === "hi"
                ? generatingPdf ? "बनाया जा रहा है..." : "प्रमाणपत्र डाउनलोड करें"
                : generatingPdf ? "Generating..." : "Download Certificate"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleDownloadFullReport}
            className="py-3 px-6 rounded-xl font-bold text-xs sm:text-sm bg-white border border-amber-300 hover:bg-amber-50 text-amber-900 shadow-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-amber-700" />
            <span>{language === "hi" ? "पूरी रिपोर्ट डाउनलोड करें" : "Download Full Report"}</span>
          </button>
        </div>

        {/* DETAILED QUESTION & ANSWER REVIEW (Collapsible / Expandable Accordion) */}
        <div className="hide-on-cert-only bg-white rounded-3xl border border-amber-200 shadow-lg overflow-hidden transition-all cursor-default">
          <div className="p-5 sm:p-6 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-center sm:text-left">
              <h3 className="text-lg sm:text-xl font-black text-gray-900 flex items-center justify-center sm:justify-start gap-2">
                <FileText className="w-5 h-5 text-amber-600" />
                <span>
                  {language === "hi" ? "विस्तृत प्रश्न एवं उत्तर समीक्षा" : "Detailed Question Review & Explanations"}
                </span>
              </h3>
              <p className="text-xs font-semibold text-gray-700 mt-1">
                {language === "hi"
                  ? showReviewDetails ? "विवरण छुपाने के लिए क्लिक करें" : "सभी प्रश्नों, सही उत्तरों और शास्त्रोक्त व्याख्या देखें"
                  : showReviewDetails ? "Click to hide details" : "View complete explanations and answers"}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                {questions.length} {language === "hi" ? "प्रश्न" : "Questions"}
              </span>
              <button
                type="button"
                onClick={() => setShowReviewDetails(!showReviewDetails)}
                className="px-4 py-2 rounded-xl font-bold text-xs sm:text-sm bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 text-white shadow-md flex items-center gap-1.5 cursor-pointer shrink-0 transition-transform active:scale-95"
              >
                <span>
                  {language === "hi"
                    ? (showReviewDetails ? "समीक्षा छुपाएं ▲" : "विस्तृत समीक्षा देखें ▼")
                    : (showReviewDetails ? "Hide Review ▲" : "View Detailed Review ▼")}
                </span>
              </button>
            </div>
          </div>

          {showReviewDetails && (
            <div className="p-5 sm:p-8 space-y-5 border-t border-amber-200/80 animate-fade-in cursor-default">
              <div className="space-y-4">
                {questions.map((q, idx) => {
                  const log = answersLog.find((a) => a.questionId === q.id);
                  const isCorrect = log?.isCorrect;
                  const selectedKey = log?.selected && log.selected !== "TIMEOUT" ? (log.selected as "A" | "B" | "C" | "D") : null;
                  const selectedOpt = selectedKey ? q.options[selectedKey] : null;
                  const correctOpt = q.options[q.correctAnswer];
                  const localizedQuestion = getLocalizedQuizText(q.question, language);
                  const localizedSelected = selectedOpt ? getLocalizedQuizText(selectedOpt, language) : "";
                  const localizedCorrect = correctOpt ? getLocalizedQuizText(correctOpt, language) : "";
                  const localizedExplanation = getLocalizedQuizText(q.explanation, language);

                  return (
                    <div
                      key={q.id}
                      className={`p-4 sm:p-5 rounded-2xl border-2 space-y-3 ${
                        isCorrect
                          ? "bg-emerald-50/40 border-emerald-300"
                          : "bg-rose-50/40 border-rose-300"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2">
                            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white ${isCorrect ? "bg-emerald-600" : "bg-rose-600"}`}>
                              {idx + 1}
                            </span>
                            <span className={`text-xs font-bold uppercase tracking-wider ${isCorrect ? "text-emerald-700" : "text-rose-700"}`}>
                              {language === "hi"
                                ? (isCorrect ? "सही उत्तर ✓" : "गलत उत्तर ✕")
                                : (isCorrect ? "Correct Answer ✓" : "Incorrect Answer ✕")}
                            </span>
                          </div>
                          {localizedQuestion && (
                            <h4 className="text-sm sm:text-base font-bold text-gray-950 leading-snug">
                              {localizedQuestion}
                            </h4>
                          )}
                        </div>

                        <span className="text-xs font-mono font-bold text-amber-900 bg-amber-100 px-2.5 py-1 rounded-md shrink-0 border border-amber-200">
                          {q.points} {language === "hi" ? "अंक" : "Pts"}
                        </span>
                      </div>

                      {/* Selected vs Correct Comparison (Strictly Selected Language) */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs sm:text-sm">
                        <div className={`p-3.5 rounded-xl border ${isCorrect ? "bg-emerald-100/70 border-emerald-300 text-emerald-950" : "bg-rose-100/70 border-rose-300 text-rose-950"}`}>
                          <p className="font-black text-[11px] uppercase tracking-wider mb-1">
                            {language === "hi" ? "आपने चुना:" : "Your Selected Answer:"}
                          </p>
                          {selectedOpt ? (
                            <p className="font-bold">
                              {language === "hi" ? `विकल्प ${selectedKey}: ${localizedSelected}` : `Option ${selectedKey}: ${localizedSelected}`}
                            </p>
                          ) : (
                            <p className="font-bold">
                              {language === "hi" ? "समय समाप्त (कोई उत्तर नहीं)" : "Timed Out (No Answer)"}
                            </p>
                          )}
                        </div>

                        <div className="p-3.5 rounded-xl border bg-emerald-100/70 border-emerald-300 text-emerald-950">
                          <p className="font-black text-[11px] uppercase tracking-wider mb-1 text-emerald-900">
                            {language === "hi" ? "सही जवाब:" : "Correct Answer:"}
                          </p>
                          <p className="font-bold">
                            {language === "hi" ? `विकल्प ${q.correctAnswer}: ${localizedCorrect}` : `Option ${q.correctAnswer}: ${localizedCorrect}`}
                          </p>
                        </div>
                      </div>

                      {/* Scriptural Explanation Note (Strictly Selected Language) */}
                      {localizedExplanation && (
                        <div className="p-4 bg-white rounded-xl border border-amber-200 text-xs sm:text-sm text-gray-900 space-y-1.5">
                          <span className="font-black text-amber-900 text-xs uppercase tracking-wide block">
                            {language === "hi" ? "शास्त्रोक्त व्याख्या:" : "Scriptural Explanation:"}
                          </span>
                          <p className="text-xs sm:text-sm font-bold text-gray-950 leading-relaxed">
                            {localizedExplanation}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Courses, Daily Darshan WhatsApp, Free Classes & E-Learning LMS Promotional Banner */}
        <div className="hide-on-cert-only rounded-3xl bg-gradient-to-br from-emerald-900 via-teal-900 to-stone-900 text-white p-6 sm:p-8 border-2 border-amber-400/70 shadow-2xl overflow-hidden relative space-y-6">
          {/* 1. First Highlighted Callout: Daily Darshan WhatsApp Group / Channel */}
          {(() => {
            const activeWaCard = whatsappCards.find((w) => w.active !== false);
            if (!activeWaCard) return null;
            const waThumb =
              resolveImageUrlByTag(activeWaCard.image) ||
              activeWaCard.image ||
              "/images/deities/rv2.jpg";
            return (
              <div
                style={{
                  background: "linear-gradient(135deg, #FFFBEB 0%, #FFFFFF 52%, #ECFDF5 100%)",
                }}
                className="rounded-2xl border-2 border-amber-400 ring-2 ring-amber-300/60 p-4 sm:p-5 flex flex-col md:flex-row items-center justify-between gap-4 shadow-[0_0_32px_rgba(251,191,36,0.45)]"
              >
                <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
                  <div className="w-full sm:w-40 aspect-video rounded-xl overflow-hidden border-2 border-amber-400 shadow-md shrink-0 bg-slate-900">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={waThumb}
                      alt={activeWaCard.title}
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-700 text-white text-[10px] font-black uppercase tracking-wider shadow-xs">
                      <span className="w-2 h-2 rounded-full bg-amber-300 animate-pulse" />
                      <MessageCircle className="w-3 h-3" />
                      <span>
                        {language === "hi"
                          ? (!activeWaCard.badgeText || /^daily\s+darshan/i.test(activeWaCard.badgeText.trim())
                              ? "दैनिक दर्शन • व्हाट्सऐप"
                              : activeWaCard.badgeText)
                          : (activeWaCard.badgeText || "Daily Darshan • WhatsApp Channel")}
                      </span>
                    </span>
                    <h4 className="text-base sm:text-lg font-black text-emerald-950 leading-snug">
                      {activeWaCard.title}
                    </h4>
                    <p className="text-xs sm:text-sm font-medium text-slate-700 leading-relaxed max-w-xl">
                      {activeWaCard.description}
                    </p>
                  </div>
                </div>
                <a
                  href={activeWaCard.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full md:w-auto px-6 py-3 rounded-xl font-black text-xs sm:text-sm bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-2 shrink-0 transition-transform hover:-translate-y-0.5"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>
                    {language === "hi"
                      ? (!activeWaCard.buttonText || /^join(\s+daily\s+darshan)?$/i.test(activeWaCard.buttonText.trim())
                          ? "जुड़ें"
                          : activeWaCard.buttonText)
                      : (activeWaCard.buttonText || "Join Daily Darshan")}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            );
          })()}

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/60 text-amber-200 text-[11px] font-black uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>
                  {language === "hi"
                    ? "अपनी आध्यात्मिक शिक्षण यात्रा जारी रखें"
                    : "Continue Your Spiritual Learning Journey"}
                </span>
              </span>
              <h3 className="text-2xl sm:text-3xl font-black text-white leading-tight">
                {language === "hi"
                  ? "हमारी निःशुल्क कक्षाओं, लाइव पाठ्यक्रमों और ई-लर्निंग LMS कार्यक्रम से जुड़ें"
                  : "Join Our Free Classes, Live Courses & E-Learning LMS Program"}
              </h3>
              <p className="text-xs sm:text-sm text-emerald-100 leading-relaxed font-medium">
                {language === "hi"
                  ? "पंजीकरण पॉपअप छूट गया? हमारी साप्ताहिक भगवद्गीता ज्ञान कक्षाओं (ऑनलाइन और मंदिर हॉल), इंटरैक्टिव पाठ्यक्रमों, या वीडियो मॉड्यूल, क्विज़ और आधिकारिक प्रमाणपत्रों वाले ई-लर्निंग LMS पाठ्यक्रमों से जुड़ें।"
                  : "Missed the registration popup? Enroll in our weekly Bhagavad-gītā wisdom sessions (Online & Temple Hall), interactive Courses, or structured E-Learning LMS courses with video modules, quizzes & official certificates."}
              </p>
              <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-bold text-amber-200">
                <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15">
                  {language === "hi" ? "✓ साप्ताहिक निःशुल्क लाइव कक्षाएँ" : "✓ Weekly Free Live Classes"}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15">
                  {language === "hi" ? "✓ स्व-गति वीडियो LMS पाठ्यक्रम" : "✓ Self-Paced Video LMS Courses"}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15">
                  {language === "hi" ? "✓ सत्यापित प्रमाणपत्र" : "✓ Verifiable Certificates"}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
              {!classFormSubmitted && (
                <button
                  type="button"
                  onClick={() => {
                    setFormError("");
                    setShowClassRegisterModal(true);
                  }}
                  className="px-5 py-3 rounded-xl font-black text-xs sm:text-sm bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 hover:from-amber-300 hover:to-orange-400 text-stone-950 shadow-lg shadow-amber-500/30 flex items-center justify-center gap-2 cursor-pointer transition-transform hover:-translate-y-0.5"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {language === "hi"
                      ? "अभी निःशुल्क कक्षाओं के लिए पंजीकरण करें"
                      : "Register Free for Classes Now"}
                  </span>
                </button>
              )}
              <Link
                href="/live-classes"
                className="px-5 py-2.5 rounded-xl font-black text-xs sm:text-sm bg-emerald-500 hover:bg-emerald-400 text-stone-950 shadow-md flex items-center justify-center gap-2 transition-colors"
              >
                <BookOpen className="w-4 h-4" />
                <span>
                  {language === "hi"
                    ? "लाइव और चल रहे पाठ्यक्रम देखें →"
                    : "Explore Live & Ongoing Courses →"}
                </span>
              </Link>
              <Link
                href="/courses"
                className="px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm bg-white/15 hover:bg-white/25 text-white border border-white/30 flex items-center justify-center gap-2 transition-colors"
              >
                <GraduationCap className="w-4 h-4 text-amber-300" />
                <span>
                  {language === "hi"
                    ? "स्व-गति ई-लर्निंग LMS से जुड़ें →"
                    : "Join Self-Paced E-Learning LMS →"}
                </span>
              </Link>
            </div>
          </div>
        </div>

      </div>
    </>
    );
  }

  // SCREEN 2: ACTIVE QUESTION ARENA (COMPACT, 100% ZERO-SCROLL FOR DESKTOP & MOBILE)
  const currentQ = questions[currentIndex];
  const timerFraction = timerDuration > 0 ? timeLeft / timerDuration : 1;
  const isTimerUrgent = timeLeft <= 3 && timerDuration > 0 && !isAnswered;

  return (
    <div className={`fixed inset-0 z-50 ${activeTheme.outerBg} text-white flex flex-col justify-between overflow-hidden select-none p-2 sm:p-4 transition-colors duration-500`}>
      
      {/* Devotional Panoramic Dynamic Background */}
      <div className={`fixed inset-0 pointer-events-none -z-10 ${activeTheme.outerBg}`}>
        <div className={`absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] ${activeTheme.outerRadial}`} />
        <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
      </div>

      <div className="w-full max-w-5xl mx-auto flex flex-col h-full justify-between gap-1 sm:gap-2 relative z-10">
        
        {/* 1. COMPACT STREAMLINED ROYAL HUD BAR */}
        <div className={`shrink-0 bg-gradient-to-r ${activeTheme.hudBg} border-2 ${activeTheme.hudBorder} rounded-xl sm:rounded-2xl px-2 sm:px-4 py-1 sm:py-1.5 shadow-[0_4px_25px_rgba(0,0,0,0.5)] flex items-center justify-between gap-1.5 sm:gap-2 text-white transition-all`}>
          
          {/* Left: Exit Link & Progress Pill */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Link
              href="/quiz"
              onClick={() => {
                if (bgAudioRef.current) {
                  bgAudioRef.current.pause();
                  bgAudioRef.current.currentTime = 0;
                }
              }}
              className="text-[10px] sm:text-xs font-bold px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg bg-white/10 hover:bg-white/20 text-amber-200 transition-colors"
            >
              ← Exit
            </Link>
            <span className="px-2 sm:px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300 text-amber-200 text-[10px] sm:text-xs font-black">
              {currentIndex + 1}/{questions.length}
            </span>
          </div>

          {/* Center: Open Gita Plaque & Live Timer */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <div className="hidden md:flex items-center gap-1.5 bg-black/30 border border-amber-400/60 px-3 py-0.5 rounded-xl shadow-xs">
              <span className="text-xs">📖</span>
              <span className="text-xs font-serif font-black text-amber-200 tracking-wide">{quizTitle}</span>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 bg-gradient-to-r from-amber-500/20 via-amber-400/30 to-amber-500/20 px-2 sm:px-3 py-0.5 rounded-full border border-amber-300 shadow-inner">
              <span className="text-amber-300 text-xs hidden sm:inline">🌿</span>
              <Timer className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${isTimerUrgent ? "text-rose-400 animate-spin" : "text-amber-300"}`} />
              <span className={`font-mono font-black text-[11px] sm:text-sm ${isTimerUrgent ? "text-rose-300 animate-pulse" : "text-amber-100"}`}>
                {timeLeft}s
              </span>
              <span className="text-amber-300 text-xs hidden sm:inline">🌿</span>
            </div>
          </div>

          {/* Right: Score & Audio Symbol Toggle */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <div className="flex items-center gap-1 bg-amber-400/20 border border-amber-300/60 px-2 sm:px-2.5 py-0.5 rounded-xl">
              <Trophy className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-300 fill-amber-300" />
              <span className="font-black text-amber-300 text-[10px] sm:text-xs">{score} Pts</span>
            </div>

            {/* Audio Toggle: Compact Symbol on Mobile to Prevent Screen Overflow */}
            <button
              type="button"
              onClick={toggleBgMusic}
              className={`p-1.5 sm:px-2.5 sm:py-1 rounded-xl text-xs font-bold transition-all cursor-pointer border flex items-center gap-1 ${
                bgMusicPlaying 
                  ? "bg-amber-500/30 text-amber-200 border-amber-400/50 shadow-xs" 
                  : "bg-white/10 text-white/50 hover:text-white border-white/20"
              }`}
              title={bgMusicPlaying ? "Music ON (Click to Mute)" : "Music Muted (Click to Play)"}
              aria-label={bgMusicPlaying ? "Mute Music" : "Play Music"}
            >
              {bgMusicPlaying ? (
                <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300 animate-pulse" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white/50" />
              )}
              <span className="hidden sm:inline text-[11px]">
                {bgMusicPlaying ? "Music ON" : "Muted"}
              </span>
            </button>
          </div>
        </div>

        {/* 2. THIN NEON PROGRESS BAR */}
        <div className="shrink-0 w-full h-1.5 bg-black/40 border border-white/20 rounded-full overflow-hidden shadow-inner">
          <div
            className={`h-full rounded-full transition-all duration-1000 bg-gradient-to-r ${activeTheme.progressBarGradient}`}
            style={{ width: `${timerFraction * 100}%` }}
          />
        </div>

        {/* 3. CENTER QUESTION & OPTIONS CARD (DYNAMIC MATCHED HARMONIOUS THEME - 100% ZERO-SCROLL) */}
        <div className={`grow flex flex-col justify-center ${activeTheme.cardBg} ${activeTheme.cardBorder} border-2 sm:border-4 ${activeTheme.cardShadow} ${activeTheme.cardRing} rounded-2xl sm:rounded-3xl p-3 sm:p-5 relative overflow-hidden my-auto transition-all duration-300 ${
          isAnswered && selectedOption !== currentQ.correctAnswer ? "animate-shake" : ""
        }`}>
          
          {/* Subtle Devotional Background Motifs */}
          <div className="absolute -top-12 -right-12 w-44 h-44 bg-[radial-gradient(circle,_rgba(245,158,11,0.18),_transparent_70%)] pointer-events-none rounded-full" />
          <div className="absolute -bottom-12 -left-12 w-44 h-44 bg-[radial-gradient(circle,_rgba(217,119,6,0.14),_transparent_70%)] pointer-events-none rounded-full" />
          
          {/* Floating Score Alert (Correct Answer with Flowers) */}
          {floatingScore !== null && (
            <div className="absolute top-2 right-4 text-base sm:text-xl font-black text-emerald-600 animate-float-score pointer-events-none z-30">
              +{floatingScore} Points! 🌸
            </div>
          )}

          {/* Preloaded Hidden Cache for Instant Display */}
          <div className="hidden pointer-events-none opacity-0 select-none" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/quiz/dance.gif" alt="preloaded dance" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/quiz/cry.gif" alt="preloaded cry" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/quiz/thinking.gif" alt="preloaded thinking" />
          </div>

          {/* Correct Answer Celebration Emoticon (Restarts from frame 0, centered right in the middle of the screen) */}
          {correctAnimation && (
            <div className="fixed inset-0 z-[99999] pointer-events-none flex flex-col items-center justify-center animate-pop-in drop-shadow-2xl">
              <div className="relative w-32 h-32 sm:w-44 sm:h-44 drop-shadow-[0_20px_40px_rgba(0,0,0,0.6)] animate-bounce">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/quiz/dance.gif"
                  alt="Star-Struck Victory Emoticon Animation"
                  className="w-full h-full object-contain filter drop-shadow-xl"
                />
              </div>
              <div className="mt-2 px-5 py-2 rounded-full bg-emerald-600 text-white font-black text-xs sm:text-base border-2 border-emerald-300 shadow-2xl flex items-center gap-2 animate-pulse">
                <span>+{floatingScore || 10} Points!</span>
                <span>⭐ 🌸</span>
              </div>
            </div>
          )}

          {/* Wrong Answer Crying Emoticon (Restarts from frame 0, centered right in the middle of the screen) */}
          {wrongAnimation && (
            <div className="fixed inset-0 z-[99999] pointer-events-none flex flex-col items-center justify-center animate-pop-in drop-shadow-2xl">
              <div className="relative w-32 h-32 sm:w-44 sm:h-44 drop-shadow-[0_20px_40px_rgba(0,0,0,0.6)] animate-shake">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/quiz/cry.gif"
                  alt="Gentle Tear Weeping Emoticon Animation"
                  className="w-full h-full object-contain filter drop-shadow-xl"
                />
              </div>
              <div className="mt-2 px-5 py-2 rounded-full bg-rose-600 text-white font-black text-xs sm:text-base border-2 border-rose-300 shadow-2xl flex items-center gap-2">
                <span>{language === "hi" ? "गलत उत्तर • आगे बढ़ते रहें!" : "Incorrect • Keep Going!"}</span>
                <span>😢</span>
              </div>
            </div>
          )}

          {/* Thinking Animation (3D Animated Thinking Emoticon T1 visible after 5s on the LEFT side so it never covers questions) */}
          {isThinking && !isAnswered && (
            <div className="fixed sm:absolute top-20 sm:top-3 left-3 sm:left-6 z-50 pointer-events-none animate-think-float drop-shadow-[0_12px_24px_rgba(0,0,0,0.35)]">
              <div className="relative w-24 h-24 sm:w-32 sm:h-32 md:w-36 md:h-36">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/quiz/thinking.gif"
                  alt="Thinking Emoticon Animation"
                  className="w-full h-full object-contain filter drop-shadow-lg"
                />
              </div>
            </div>
          )}

          {/* DESKTOP LAYOUT (2 Columns) vs MOBILE LAYOUT (Compact Stack) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-6 items-center">
            
            {/* PICTURE COLUMN (Responsive Adaptive Image: 100% visible according to aspect ratio) */}
            <div className="lg:col-span-5 flex flex-col justify-center">
              <div className="relative w-full h-[145px] sm:h-52 lg:h-[265px] rounded-xl sm:rounded-2xl overflow-hidden border-2 border-amber-500/70 shadow-lg bg-stone-900 flex items-center justify-center ring-1 ring-amber-300/40">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveImageUrlByTag(currentQ.imageUrl, "https://www.iskconpune.com/wp-content/uploads/2026/06/1-1024x683.png")}
                  alt="Question illustration"
                  className="w-full h-full object-contain"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-1.5 sm:p-2 flex justify-center pointer-events-none">
                  <span className="text-[10px] sm:text-xs font-black uppercase tracking-wider text-amber-200 bg-black/70 px-2.5 py-0.5 rounded-full border border-amber-400/60 backdrop-blur-xs">
                    {language === "hi"
                      ? `प्रश्न ${currentIndex + 1} / ${questions.length}`
                      : `QUESTION ${currentIndex + 1} OF ${questions.length}`}
                  </span>
                </div>
              </div>
            </div>

            {/* QUESTION & 4 OPTIONS COLUMN */}
            <div className="lg:col-span-7 flex flex-col justify-between space-y-2 sm:space-y-3">
              
              {/* Question Text (Strictly Selected Language) */}
              <div className="space-y-1 text-center lg:text-left relative z-10">
                <h2 className={`text-base sm:text-lg lg:text-xl font-black ${activeTheme.qHindiText || "text-[#260B02]"} leading-snug tracking-tight drop-shadow-xs`}>
                  {getLocalizedQuizText(currentQ.question, language)}
                </h2>
              </div>

              {/* 4 Capsule Pill Options Grid (2x2 on mobile, single stack on desktop) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5 sm:gap-2">
                {(['A', 'B', 'C', 'D'] as const).map((optKey) => {
                  const isSelected = selectedOption === optKey;
                  const isCorrect = currentQ.correctAnswer === optKey;
                  const style = pillStyles[optKey];
                  const optionText = getLocalizedQuizText(currentQ.options[optKey], language);

                  let cardStateClass = style.bg;
                  if (isAnswered) {
                    if (isCorrect) {
                      cardStateClass = "bg-emerald-100 border-2 border-emerald-600 text-emerald-950 shadow-md ring-2 ring-emerald-300";
                    } else if (isSelected && !isCorrect) {
                      cardStateClass = "bg-rose-100 border-2 border-rose-500 text-rose-950 ring-2 ring-rose-300 animate-shake";
                    } else {
                      cardStateClass = "opacity-40 bg-gray-100 border-gray-200 text-gray-500";
                    }
                  }

                  return (
                    <button
                      key={optKey}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => handleSelectOption(optKey)}
                      className={`w-full p-2.5 sm:p-3 rounded-xl sm:rounded-full border-2 text-left transition-all duration-150 flex items-center justify-between gap-2 sm:gap-3 shadow-xs transform active:scale-98 cursor-pointer ${cardStateClass}`}
                    >
                      <div className="flex items-center gap-2 sm:gap-3 grow overflow-hidden">
                        {/* Option Circle */}
                        <span className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-[11px] sm:text-xs font-black shrink-0 ${
                          isAnswered && isCorrect ? "bg-emerald-600 text-white" :
                          isAnswered && isSelected && !isCorrect ? "bg-rose-600 text-white" :
                          style.circle
                        }`}>
                          {isAnswered && isCorrect ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : optKey}
                        </span>

                        {/* Option Text (Strictly Selected Language) */}
                        <div className="leading-snug">
                          <p className="text-xs sm:text-sm font-bold text-gray-900 line-clamp-2">
                            {optionText}
                          </p>
                        </div>
                      </div>

                      {/* Thematic Icon (Desktop only) */}
                      <div className="hidden lg:block shrink-0 pr-1">
                        {style.icon}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Instant In-Card Feedback & Next Action */}
              {isAnswered && (
                <div className="pt-1 border-t border-gray-100 animate-fade-in">
                  {selectedOption === currentQ.correctAnswer ? (
                    <div className="p-2 sm:p-2.5 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between gap-2 text-emerald-900">
                      <div className="flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-xs">✓</span>
                        <span className="font-bold text-xs">
                          {language === "hi" ? "सही जवाब! 2 सेकंड में अगला प्रश्न..." : "Correct! Advancing in 2s..."}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleNextQuestion}
                        className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                      >
                        {language === "hi" ? "अगला ➔" : "Next ➔"}
                      </button>
                    </div>
                  ) : (
                    <div className="p-2 sm:p-2.5 bg-amber-50 border border-amber-300 rounded-xl flex items-center justify-between gap-2">
                      <div className="text-xs text-amber-950 truncate">
                        <span className="font-bold">
                          {isTimeUp
                            ? (language === "hi" ? "⌛ समय समाप्त! अगले प्रश्न पर जा रहे हैं..." : "⌛ Time up! Moving to next question...")
                            : (language === "hi" ? "✕ सही जवाब: " : "✕ Correct: ") +
                              currentQ.correctAnswer +
                              " - " +
                              getLocalizedQuizText(currentQ.options[currentQ.correctAnswer], language)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleNextQuestion}
                        className="px-3 py-1 rounded-lg font-black text-xs bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 text-white shadow-xs shrink-0 cursor-pointer"
                      >
                        {language === "hi" ? "अगला ➔" : "Next ➔"}
                      </button>
                    </div>
                  )}
                </div>
              )}

            </div>

          </div>

        </div>

      </div>

    </div>
  );
}

export default function QuizPlayPage() {
  return (
    <Suspense fallback={
      <div className="min-h-[70vh] flex flex-col items-center justify-center space-y-4">
        <Loader2 className="w-10 h-10 text-amber-600 animate-spin" />
        <p className="text-sm font-semibold text-gray-700">Loading Vedic Quiz Arena...</p>
      </div>
    }>
      <QuizPlayInner />
    </Suspense>
  );
}
