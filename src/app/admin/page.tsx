"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { 
  BarChart3, 
  HelpCircle, 
  Calendar, 
  Mail, 
  Upload, 
  Download, 
  Users, 
  CheckCircle2, 
  Plus, 
  LogOut, 
  Sparkles, 
  Trash2, 
  Clock, 
  Award,
  AlertCircle,
  FileText,
  Eye,
  Loader2,
  GraduationCap,
  Edit,
  Save,
  X,
  Music,
  Volume2,
  Play,
  Pause,
  BookOpen,
  Radio,
  ExternalLink,
  ChevronRight,
  Menu,
  Copy,
  Check,
  Image as ImageIcon,
  UserCheck,
  Search,
  Filter,
  Phone,
  CalendarDays,
  ShieldCheck,
  CheckSquare,
  Square,
  MessageCircle,
  QrCode
} from "lucide-react";
import {
  UpiPaymentSettings,
  fetchPaymentSettings,
  savePaymentSettings,
  loadLocalPaymentSettings,
} from "@/lib/paymentSettings";
import {
  WhatsappCommunityCard,
  getStoredWhatsappCards,
  fetchWhatsappCardsFromFirestore,
  subscribeWhatsappCards,
  saveWhatsappCard,
  deleteWhatsappCard,
} from "@/lib/whatsappCards";
import {
  fetchAllLMSEnrollments,
  updateLMSEnrollmentStatus,
  deleteLMSEnrollment,
  subscribeAllLMSEnrollments,
  subscribeAllLMSProgress,
  makeEnrollmentDocId,
  LMSEnrollmentRecord,
  LMSCourseProgress,
} from "@/lib/lmsEnrollments";
import { 
  AudioTrack, 
  getStoredAudioLibrary,
  getStoredAudioLibraryAsync,
  fetchAudioLibraryFromFirestore,
  saveAudioTrack,
  saveAudioTrackAsync,
  deleteAudioTrack,
  deleteAudioTrackAsync,
  toFirestoreSafeAudioRef,
  resolveAudioUrlAsync,
} from "@/lib/audioLibrary";
import { 
  ImageAsset, 
  DEFAULT_IMAGE_LIBRARY, 
  getStoredImageLibrary, 
  fetchImageLibraryFromFirestore,
  saveImageToLibrary, 
  deleteImageFromLibrary, 
  resolveImageUrlByTag, 
  scaleAndOptimizeImageFile,
  scaleBannerImage,
  scaleQuestionImage
} from "@/lib/imageLibrary";
import LotusAccent from "@/components/devotional/LotusAccent";
import {
  SAMPLE_CSV_CONTENT,
  parseCSVToQuestions,
  ParsedQuizQuestion,
  downloadSampleCsvTemplate,
  parseSingleLanguageLmsCsv,
  downloadLmsSampleCsvTemplate
} from "@/lib/csvQuizHelper";
import {
  DEFAULT_LMS_LANGUAGES,
  getStoredLmsLanguages,
  fetchLmsLanguagesFromFirestore,
  saveLmsLanguages,
  sanitizeLmsLanguages
} from "@/lib/lmsLanguages";
import { DEFAULT_SYSTEM_QUIZZES, SystemQuiz } from "@/lib/defaultQuizzes";
import { db } from "@/lib/firebase/client";
import { collection, getDocs, addDoc, doc, setDoc, deleteDoc, query, limit, updateDoc, onSnapshot, writeBatch } from "firebase/firestore";
import { broadcastCatalogChange, markCourseDeleted, markQuizDeleted, getDeletedCourseIds, getDeletedQuizIds } from "@/lib/catalogSync";

// Zero hardcoded courses or classes: 100% database-driven from Firestore
const INITIAL_LMS_COURSES: any[] = [];
const INITIAL_ONGOING_CLASSES: any[] = [];

export default function AdminDashboardPage() {
  const router = useRouter();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [adminEmail, setAdminEmail] = useState("madhavcarandas@gmail.com");
  
  // Left Sidebar Tabs strictly matching user requests (Persisted across page refreshes)
  const [activeTab, setActiveTab] = useState<
    "overview" | "courses" | "lms-approvals" | "ongoing-courses" | "quizzes" | "media-library" | "whatsapp-cards" | "classes" | "inquiries" | "quiz-attendees"
  >(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const tabFromUrl = urlParams.get("tab");
      const validTabs = ["overview", "courses", "lms-approvals", "ongoing-courses", "quizzes", "media-library", "whatsapp-cards", "classes", "inquiries", "quiz-attendees"];
      if (tabFromUrl && validTabs.includes(tabFromUrl)) return tabFromUrl as any;
      const savedTab = localStorage.getItem("sr_admin_active_tab");
      if (savedTab && validTabs.includes(savedTab)) return savedTab as any;
    }
    return "overview";
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Tab Selection Handler (Saves active tab to localStorage, syncs URL, and scrolls to top of page)
  const handleSelectTab = (tab: "overview" | "courses" | "lms-approvals" | "ongoing-courses" | "quizzes" | "media-library" | "whatsapp-cards" | "classes" | "inquiries" | "quiz-attendees") => {
    setActiveTab(tab);
    setMobileSidebarOpen(false);
    if (typeof window !== "undefined") {
      localStorage.setItem("sr_admin_active_tab", tab);
      const url = new URL(window.location.href);
      url.searchParams.set("tab", tab);
      window.history.replaceState({}, "", url.toString());
      window.scrollTo({ top: 0, behavior: "instant" });
      const mainEl = document.querySelector("main");
      if (mainEl) mainEl.scrollTop = 0;
    }
  };

  // Scroll to top whenever tab loads or changes
  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" });
      const mainEl = document.querySelector("main");
      if (mainEl) mainEl.scrollTop = 0;
    }
  }, [activeTab]);

  // Central Audio Library State (start empty so deleted defaults never flash before storage loads)
  const [bgTracks, setBgTracks] = useState<AudioTrack[]>([]);
  const [correctSounds, setCorrectSounds] = useState<AudioTrack[]>([]);
  const [wrongSounds, setWrongSounds] = useState<AudioTrack[]>([]);

  // Audio Upload Form State
  const [mediaActiveSubTab, setMediaActiveSubTab] = useState<"audio" | "banners" | "questions">("audio");
  const [audioUploadType, setAudioUploadType] = useState<"bg" | "correct" | "wrong">("bg");
  const [newAudioName, setNewAudioName] = useState("");
  const [newAudioTitle, setNewAudioTitle] = useState("");
  const [newAudioUrl, setNewAudioUrl] = useState("");
  const [audioUploading, setAudioUploading] = useState(false);
  const [audioSaving, setAudioSaving] = useState(false);
  const [selectedAudioFileInfo, setSelectedAudioFileInfo] = useState("");
  const [audioStatusMsg, setAudioStatusMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const audioLibraryFileRef = useRef<HTMLInputElement>(null);

  // Devotional Image Library State (Separate Banner vs Question images)
  const [imageAssets, setImageAssets] = useState<ImageAsset[]>(DEFAULT_IMAGE_LIBRARY);
  const [editingImageId, setEditingImageId] = useState<string | null>(null);
  const [newImageTargetType, setNewImageTargetType] = useState<"banner" | "question">("banner");
  const [newImageTag, setNewImageTag] = useState("");
  const [newImageTitle, setNewImageTitle] = useState("");
  const [newImageCategory, setNewImageCategory] = useState<"Deity" | "Philosophy" | "Temple" | "Course">("Deity");
  const [newImageUrl, setNewImageUrl] = useState("");
  const [imageUploading, setImageUploading] = useState(false);
  const [imageSaving, setImageSaving] = useState(false);
  const [imageStatusMsg, setImageStatusMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const imageLibraryFileRef = useRef<HTMLInputElement>(null);
  const [copiedTag, setCopiedTag] = useState<string | null>(null);

  // Analytics & Collections State (Initialized synchronously from localStorage to prevent any count flicker on refresh)
  const [registrations, setRegistrations] = useState<any[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem("sr_class_registrations");
        if (cached) return JSON.parse(cached);
      } catch (e) {}
    }
    return [];
  });
  const [inquiries, setInquiries] = useState<any[]>([]);
  const [seekerSourceFilter, setSeekerSourceFilter] = useState<"all" | "monk" | "courses" | "quiz">("all");

  // Quiz Attendees State (Loaded from Firestore & local cache)
  const [quizAttendees, setQuizAttendees] = useState<any[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const local = localStorage.getItem("sr_quiz_attendees");
        if (local) {
          const parsed = JSON.parse(local);
          return (Array.isArray(parsed) ? parsed : []).map((item: any) => {
            const tm = item.totalMarks || 50;
            const sc = typeof item.score === "number" ? Math.min(tm, item.score) : 0;
            const pct = tm > 0 ? Math.min(100, Math.round((sc / tm) * 100)) : 0;
            return { ...item, score: sc, percentage: pct };
          });
        }
      } catch (e) {}
    }
    return [];
  });
  const [attendeeSearchQuery, setAttendeeSearchQuery] = useState("");
  const [attendeePeriodFilter, setAttendeePeriodFilter] = useState<"all" | "today" | "week" | "month" | "custom">("all");
  const [attendeeQuizFilter, setAttendeeQuizFilter] = useState<string>("all");
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [customDateFilter, setCustomDateFilter] = useState<string>("");
  const [selectedAttendeeIds, setSelectedAttendeeIds] = useState<string[]>([]);
  const [isDeletingAttendees, setIsDeletingAttendees] = useState(false);

  // Attendee Edit Modal State
  const [editingAttendee, setEditingAttendee] = useState<any | null>(null);
  const [editAttendeeName, setEditAttendeeName] = useState("");
  const [editAttendeeMobile, setEditAttendeeMobile] = useState("");
  const [editAttendeeQuizTitle, setEditAttendeeQuizTitle] = useState("");
  const [editAttendeeScore, setEditAttendeeScore] = useState<number>(0);

  // Attendees Analytics & Metrics: Total, Daily (Today), Weekly (Mon-Sun), Monthly
  const attendeeMetrics = useMemo(() => {
    const now = new Date();
    const todayDateStr = now.toISOString().split("T")[0];

    // Week: Monday to Sunday
    const dayOfWeek = now.getDay(); // 0 is Sun, 1 is Mon...
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const monday = new Date(now);
    monday.setDate(now.getDate() - diffToMonday);
    monday.setHours(0, 0, 0, 0);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);

    // Month: Selected or current month
    const [selYear, selMonth] = selectedMonth.split("-").map(Number);
    const monthStart = new Date(selYear, (selMonth || 1) - 1, 1, 0, 0, 0, 0);
    const monthEnd = new Date(selYear, selMonth || 1, 0, 23, 59, 59, 999);

    let todayCount = 0;
    let weekCount = 0;
    let monthCount = 0;

    quizAttendees.forEach((att) => {
      const attDate = new Date(att.attendedAt || att.createdAt || att.date || 0);
      const dateStr = att.date || (att.attendedAt ? att.attendedAt.split("T")[0] : "");

      // Today check
      if (dateStr === todayDateStr || attDate.toDateString() === now.toDateString()) {
        todayCount++;
      }

      // Weekly check (Monday to Sunday)
      if (attDate >= monday && attDate <= sunday) {
        weekCount++;
      }

      // Monthly check (Whole selected month, e.g. December or November)
      if (attDate >= monthStart && attDate <= monthEnd) {
        monthCount++;
      }
    });

    return {
      total: quizAttendees.length,
      today: todayCount,
      week: weekCount,
      month: monthCount,
      mondayStr: monday.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
      sundayStr: sunday.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
      monthName: monthStart.toLocaleDateString("en-IN", { month: "long", year: "numeric" }),
    };
  }, [quizAttendees, selectedMonth]);

  // Filtered Attendees for the view
  const filteredAttendees = useMemo(() => {
    return quizAttendees.filter((att) => {
      // Search filter
      if (attendeeSearchQuery.trim()) {
        const q = attendeeSearchQuery.toLowerCase().trim();
        const matchName = (att.name || "").toLowerCase().includes(q);
        const matchMobile = (att.mobile || att.phone || "").toLowerCase().includes(q);
        const matchQuiz = (att.quizTitle || "").toLowerCase().includes(q);
        if (!matchName && !matchMobile && !matchQuiz) return false;
      }

      // Quiz filter
      if (attendeeQuizFilter !== "all") {
        if (att.quizId !== attendeeQuizFilter && att.quizTitle !== attendeeQuizFilter) {
          return false;
        }
      }

      // Period filter
      const now = new Date();
      const attDate = new Date(att.attendedAt || att.createdAt || att.date || 0);
      const dateStr = att.date || (att.attendedAt ? att.attendedAt.split("T")[0] : "");

      if (attendeePeriodFilter === "today") {
        const todayStr = now.toISOString().split("T")[0];
        return dateStr === todayStr || attDate.toDateString() === now.toDateString();
      } else if (attendeePeriodFilter === "week") {
        const dayOfWeek = now.getDay();
        const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
        const monday = new Date(now);
        monday.setDate(now.getDate() - diffToMonday);
        monday.setHours(0, 0, 0, 0);
        const sunday = new Date(monday);
        sunday.setDate(monday.getDate() + 6);
        sunday.setHours(23, 59, 59, 999);
        return attDate >= monday && attDate <= sunday;
      } else if (attendeePeriodFilter === "month") {
        const [selYear, selMonth] = selectedMonth.split("-").map(Number);
        const monthStart = new Date(selYear, (selMonth || 1) - 1, 1, 0, 0, 0, 0);
        const monthEnd = new Date(selYear, selMonth || 1, 0, 23, 59, 59, 999);
        return attDate >= monthStart && attDate <= monthEnd;
      } else if (attendeePeriodFilter === "custom" && customDateFilter) {
        return dateStr === customDateFilter;
      }

      return true;
    });
  }, [quizAttendees, attendeeSearchQuery, attendeeQuizFilter, attendeePeriodFilter, selectedMonth, customDateFilter]);
  const [customQuizzes, setCustomQuizzes] = useState<any[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const deletedQuizIds: string[] = JSON.parse(localStorage.getItem("sr_deleted_quizzes") || "[]");
        const rawCustom = localStorage.getItem("sr_custom_quizzes");
        if (rawCustom !== null) {
          const parsed = JSON.parse(rawCustom);
          if (Array.isArray(parsed)) {
            return parsed.filter((q: any) => !deletedQuizIds.includes(q.id));
          }
        }
      } catch (e) {}
    }
    return [];
  });
  const [lmsCoursesList, setLmsCoursesList] = useState<any[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const deleted = JSON.parse(localStorage.getItem("sr_deleted_courses") || "[]");
        const cached = localStorage.getItem("sr_lms_courses") || localStorage.getItem("sr_custom_courses");
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) {
            return parsed.filter((c: any) => !deleted.includes(c.id));
          }
        }
      } catch (e) {}
    }
    return [];
  });
  const [ongoingCoursesList, setOngoingCoursesList] = useState<any[]>(() => {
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
  const [loadingData, setLoadingData] = useState(false);

  // LMS Course Management Modal State & Language Tabs
  const [lmsLanguages, setLmsLanguages] = useState<string[]>(() => getStoredLmsLanguages());
  const [selectedAdminLmsLang, setSelectedAdminLmsLang] = useState<string>("English");
  const [newLmsLangInput, setNewLmsLangInput] = useState("");
  const [lmsLangFeedback, setLmsLangFeedback] = useState<string | null>(null);
  const newLmsLangInputRef = useRef<HTMLInputElement | null>(null);
  const [showLmsModal, setShowLmsModal] = useState(false);
  const [editingLmsId, setEditingLmsId] = useState<string | null>(null);
  const [lmsCourseLanguage, setLmsCourseLanguage] = useState<string>("English");
  const [lmsTitleEn, setLmsTitleEn] = useState("");
  const [lmsTitleHi, setLmsTitleHi] = useState("");
  const [lmsDescEn, setLmsDescEn] = useState("");
  const [lmsDescHi, setLmsDescHi] = useState("");
  const [lmsInstructor, setLmsInstructor] = useState("ISKCON NVCC Scholars");
  const [lmsLevel, setLmsLevel] = useState("Beginner");
  const [lmsDuration, setLmsDuration] = useState("4 Hours");
  const [lmsLessons, setLmsLessons] = useState("6 Lessons");
  const [lmsIsPaid, setLmsIsPaid] = useState(false);
  const [lmsPrice, setLmsPrice] = useState("Free Access");
  const [lmsIsCertificate, setLmsIsCertificate] = useState(true);
  const [lmsImage, setLmsImage] = useState("bhakti-vaibhava");
  const [lmsWhatsappUrl, setLmsWhatsappUrl] = useState("https://chat.whatsapp.com/SelfRealizationLMS");
  const [lmsModules, setLmsModules] = useState<
    {
      titleEn: string;
      titleHi: string;
      length: string;
      videoUrl?: string;
      quizQuestions?: ParsedQuizQuestion[];
      quizError?: string;
      showQuizPreview?: boolean;
    }[]
  >([
    { titleEn: "Introduction & Overview", titleHi: "प्रस्तावना एवं परिचय", length: "30 mins", videoUrl: "", quizQuestions: [] }
  ]);

  // LMS Student Enrollments & Approvals State + Real-Time Student Progress
  const [lmsEnrollments, setLmsEnrollments] = useState<LMSEnrollmentRecord[]>([]);
  const [lmsProgressMap, setLmsProgressMap] = useState<Record<string, LMSCourseProgress>>({});
  const [lmsApprovalFilter, setLmsApprovalFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [lmsApprovalNotice, setLmsApprovalNotice] = useState<{
    name: string;
    email: string;
    whatsapp: string;
    courseTitle: string;
    emailSent: boolean;
  } | null>(null);

  // Normal / Ongoing Course Modal State (Requirement 4)
  const [showOngoingModal, setShowOngoingModal] = useState(false);
  const [editingOngoingId, setEditingOngoingId] = useState<string | null>(null);
  const [whatsappCardsList, setWhatsappCardsList] = useState<WhatsappCommunityCard[]>(() =>
    getStoredWhatsappCards()
  );
  const [editingWhatsappId, setEditingWhatsappId] = useState<string | null>(null);
  const [waTitle, setWaTitle] = useState("");
  const [waDescription, setWaDescription] = useState("");
  const [waImage, setWaImage] = useState("/images/deities/rv2.jpg");
  const [waUrl, setWaUrl] = useState("");
  const [waButtonText, setWaButtonText] = useState("Join");
  const [waBadgeText, setWaBadgeText] = useState("Daily Darshan • WhatsApp");
  const [waSaving, setWaSaving] = useState(false);
  const [waStatusMsg, setWaStatusMsg] = useState<string | null>(null);
  const waFormRef = useRef<HTMLDivElement>(null);
  const [ongoingTitleEn, setOngoingTitleEn] = useState("");
  const [ongoingTitleHi, setOngoingTitleHi] = useState("");
  const [ongoingSubtitleEn, setOngoingSubtitleEn] = useState("");
  const [ongoingSubtitleHi, setOngoingSubtitleHi] = useState("");
  const [ongoingInstructor, setOngoingInstructor] = useState("Resident Mentors");
  const [ongoingInstructorHi, setOngoingInstructorHi] = useState("");
  const [ongoingDate, setOngoingDate] = useState("Every Sunday");
  const [ongoingDateHi, setOngoingDateHi] = useState("");
  const [ongoingTime, setOngoingTime] = useState("06:00 PM – 07:30 PM IST");
  const [ongoingTimeHi, setOngoingTimeHi] = useState("");
  const [ongoingMode, setOngoingMode] = useState<"Online" | "Offline" | "Both">("Both");
  const [ongoingStatus, setOngoingStatus] = useState<"Ongoing" | "Upcoming" | "Completed">("Ongoing");
  const [ongoingIsPaid, setOngoingIsPaid] = useState(false);
  const [ongoingPrice, setOngoingPrice] = useState("Free Access");
  const [ongoingIsCertificate, setOngoingIsCertificate] = useState(true);
  const [ongoingDescEn, setOngoingDescEn] = useState("");
  const [ongoingDescHi, setOngoingDescHi] = useState("");
  const [ongoingVenue, setOngoingVenue] = useState("Main Temple Hall");
  const [ongoingVenueHi, setOngoingVenueHi] = useState("");
  const [ongoingRoomNumber, setOngoingRoomNumber] = useState("Hall 204");
  const [ongoingRoomNumberHi, setOngoingRoomNumberHi] = useState("");
  const [ongoingCustomQrUrl, setOngoingCustomQrUrl] = useState("");
  const [ongoingCustomUpiId, setOngoingCustomUpiId] = useState("");
  const [ongoingWhatsappUrl, setOngoingWhatsappUrl] = useState("https://chat.whatsapp.com/SelfRealizationGita");
  const [ongoingImage, setOngoingImage] = useState("https://www.iskconpune.com/wp-content/uploads/2026/06/1-1024x683.png");

  // PhonePe Business / Global UPI QR Payment Settings State
  const [upiId, setUpiId] = useState("");
  const [upiPayeeName, setUpiPayeeName] = useState("SelfRealization Outreach");
  const [upiQrUrl, setUpiQrUrl] = useState("");
  const [upiSaving, setUpiSaving] = useState(false);
  const [upiStatusMsg, setUpiStatusMsg] = useState<string | null>(null);

  // CSV Quiz Upload & Audio Settings State (Requirement 2)
  const [csvRawText, setCsvRawText] = useState("");
  const [quizTitleEn, setQuizTitleEn] = useState("Bhagavad-gītā Wisdom Challenge");
  const [quizTitleHi, setQuizTitleHi] = useState("श्रीमद्भगवद्गीता ज्ञान प्रश्नोत्तरी");
  const [category, setCategory] = useState("Bhagavad-gītā");
  const [timerSeconds, setTimerSeconds] = useState<number>(10);
  const [bgMusicUrl, setBgMusicUrl] = useState<string>("/audio/bg-music.mp3");
  const [bgMusicVolume, setBgMusicVolume] = useState<number>(0.35);
  const [correctSoundUrl, setCorrectSoundUrl] = useState<string>("/audio/correct.mp3");
  const [wrongSoundUrl, setWrongSoundUrl] = useState<string>("/audio/wrong.mp3");
  const [parsedQuestions, setParsedQuestions] = useState<ParsedQuizQuestion[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);

  // Quiz Name & Details Edit Modal (Requirement: Admin can edit quiz name, details, description, image tag)
  const [editingQuizDetails, setEditingQuizDetails] = useState<any | null>(null);
  const [editQuizTitleEn, setEditQuizTitleEn] = useState("");
  const [editQuizTitleHi, setEditQuizTitleHi] = useState("");
  const [editQuizCategory, setEditQuizCategory] = useState("Bhagavad-gītā");
  const [editQuizDescEn, setEditQuizDescEn] = useState("");
  const [editQuizDescHi, setEditQuizDescHi] = useState("");
  const [editQuizTimerSeconds, setEditQuizTimerSeconds] = useState(10);
  const [editQuizImage, setEditQuizImage] = useState("krishna");

  // Audio Edit Modal for Published Quizzes
  const [editingQuizAudio, setEditingQuizAudio] = useState<any | null>(null);
  const [editBgMusicUrl, setEditBgMusicUrl] = useState<string>("/audio/bg-music.mp3");
  const [editCorrectSoundUrl, setEditCorrectSoundUrl] = useState<string>("/audio/correct.mp3");
  const [editWrongSoundUrl, setEditWrongSoundUrl] = useState<string>("/audio/wrong.mp3");
  const [editBgMusicVolume, setEditBgMusicVolume] = useState<number>(0.35);

  // Deep Quiz Questions Manager State (Requirement: Admin view, add, edit, delete individual questions)
  const [activeManagingQuiz, setActiveManagingQuiz] = useState<any | null>(null);
  const [bulkQuizImageTag, setBulkQuizImageTag] = useState<string>("krishna");
  const [bulkImageUploading, setBulkImageUploading] = useState(false);
  const [bulkImageNotice, setBulkImageNotice] = useState<string | null>(null);
  const [editingQuestionIndex, setEditingQuestionIndex] = useState<number | null>(null);
  const [isAddingNewQuestion, setIsAddingNewQuestion] = useState(false);
  const [questionFormData, setQuestionFormData] = useState<ParsedQuizQuestion>({
    id: 1,
    question: { en: "", hi: "" },
    options: {
      A: { en: "", hi: "" },
      B: { en: "", hi: "" },
      C: { en: "", hi: "" },
      D: { en: "", hi: "" }
    },
    correctAnswer: "A",
    explanation: { en: "", hi: "" },
    points: 10,
    imageUrl: "https://www.iskconpune.com/wp-content/uploads/2026/06/1-1024x683.png"
  });

  // Preview Audio Player
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);
  const [playingPreviewUrl, setPlayingPreviewUrl] = useState<string | null>(null);

  const togglePlayAudioPreview = (url: string, volume: number = 0.5) => {
    if (!url) return;
    if (playingPreviewUrl === url) {
      if (audioPreviewRef.current) {
        audioPreviewRef.current.pause();
      }
      setPlayingPreviewUrl(null);
      return;
    }

    if (audioPreviewRef.current) {
      audioPreviewRef.current.pause();
    }
    const a = new Audio(url);
    a.volume = volume;
    a.play().then(() => {
      audioPreviewRef.current = a;
      setPlayingPreviewUrl(url);
      a.onended = () => setPlayingPreviewUrl(null);
    }).catch((err) => {
      console.warn("Audio play notice:", err);
      setPlayingPreviewUrl(null);
    });
  };

  // Direct Audio File Upload via FileReader - Automatically registers & saves to Central Audio Library
  const handleAudioUpload = (file: File, target: "bg" | "correct" | "wrong" | "edit-bg" | "edit-correct" | "edit-wrong") => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = e.target?.result as string;
      const cleanTitle = file.name.replace(/\.[^/.]+$/, "");
      const trackType: "bg" | "correct" | "wrong" = target.includes("bg") ? "bg" : target.includes("correct") ? "correct" : "wrong";
      const track: AudioTrack = {
        id: `audio-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        name: cleanTitle.toLowerCase().replace(/[^a-z0-9_-]/g, "-"),
        title: cleanTitle,
        url: dataUrl,
        type: trackType
      };
      const { bundle } = await saveAudioTrackAsync(track);
      setBgTracks(bundle.bgTracks);
      setCorrectSounds(bundle.correctSounds);
      setWrongSounds(bundle.wrongSounds);

      const savedList = trackType === "bg" ? bundle.bgTracks : trackType === "correct" ? bundle.correctSounds : bundle.wrongSounds;
      const savedUrl = savedList.find((t) => t.id === track.id)?.url || dataUrl;

      if (target === "bg") setBgMusicUrl(savedUrl);
      else if (target === "correct") setCorrectSoundUrl(savedUrl);
      else if (target === "wrong") setWrongSoundUrl(savedUrl);
      else if (target === "edit-bg") setEditBgMusicUrl(savedUrl);
      else if (target === "edit-correct") setEditCorrectSoundUrl(savedUrl);
      else if (target === "edit-wrong") setEditWrongSoundUrl(savedUrl);
    };
    reader.readAsDataURL(file);
  };

  // Check Admin Session
  useEffect(() => {
    const session = localStorage.getItem("sr_admin_session");
    if (!session) {
      router.push("/admin/login");
    } else {
      try {
        const parsed = JSON.parse(session);
        if (parsed?.email) setAdminEmail(parsed.email);
      } catch (e) {}
      setIsAuthenticated(true);
      getStoredAudioLibraryAsync().then((localAudio) => {
        setBgTracks(localAudio.bgTracks);
        setCorrectSounds(localAudio.correctSounds);
        setWrongSounds(localAudio.wrongSounds);
      });
      fetchDashboardData();

      // Real-time listener for quiz attendees
      let unsubAttendees: (() => void) | null = null;
      try {
        unsubAttendees = onSnapshot(collection(db, "quiz_attendees"), (snapshot) => {
          const liveList: any[] = [];
          snapshot.forEach((d) => {
            const data = d.data();
            const totalM = data.totalMarks || 50;
            const rawScore = typeof data.score === "number" ? data.score : 0;
            const safeScore = Math.min(totalM, rawScore);
            const safePct = totalM > 0 ? Math.min(100, Math.round((safeScore / totalM) * 100)) : 0;

            if (rawScore > totalM) {
              updateDoc(doc(db, "quiz_attendees", d.id), {
                score: safeScore,
                percentage: safePct,
              }).catch(() => {});
            }

            liveList.push({
              id: d.id,
              ...data,
              score: safeScore,
              percentage: safePct,
            });
          });
          liveList.sort((a, b) => new Date(b.attendedAt || b.createdAt || 0).getTime() - new Date(a.attendedAt || a.createdAt || 0).getTime());
          setQuizAttendees(liveList);
          if (typeof window !== "undefined") {
            localStorage.setItem("sr_quiz_attendees", JSON.stringify(liveList));
          }
        }, (err) => {
          console.warn("quiz_attendees onSnapshot notice:", err);
        });
      } catch (e) {}

      const unsubLmsEnrollments = subscribeAllLMSEnrollments((list) => {
        setLmsEnrollments(list);
      });
      const unsubLmsProgress = subscribeAllLMSProgress((map) => {
        setLmsProgressMap(map);
      });
      const unsubWhatsappCards = subscribeWhatsappCards((list) => {
        setWhatsappCardsList(list);
      });

      return () => {
        if (unsubAttendees) unsubAttendees();
        unsubLmsEnrollments();
        unsubLmsProgress();
        unsubWhatsappCards();
      };
    }
  }, [router]);

  // Fetch Dashboard Data from Firestore & Local Storage
  const fetchDashboardData = async () => {
    setLoadingData(true);
    try {
      // 1. Fetch Registrations (Merge Firestore & Local Cache)
      const cachedReg = localStorage.getItem("sr_class_registrations");
      let localRegs: any[] = [];
      if (cachedReg) {
        try { localRegs = JSON.parse(cachedReg); } catch (e) {}
      }

      try {
        const regSnap = await getDocs(query(collection(db, "classRegistrations"), limit(100)));
        const regList: any[] = [];
        regSnap.forEach((doc) => regList.push({ id: doc.id, ...doc.data() }));

        // Merge without duplicates
        const combined = [...regList];
        localRegs.forEach((lr) => {
          if (!combined.some((c) => c.id === lr.id || (c.email === lr.email && c.createdAt === lr.createdAt))) {
            combined.push(lr);
          }
        });
        combined.sort(
          (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );
        setRegistrations(combined);
        localStorage.setItem("sr_class_registrations", JSON.stringify(combined));
      } catch (e) {
        if (localRegs.length > 0) {
          setRegistrations(localRegs);
        }
      }

      // 2. Fetch Inquiries
      const inqSnap = await getDocs(query(collection(db, "inquiries"), limit(100)));
      const inqList: any[] = [];
      inqSnap.forEach((doc) => inqList.push({ id: doc.id, ...doc.data() }));
      setInquiries(inqList);

      // 2b. Fetch Quiz Attendees
      try {
        const attSnap = await getDocs(query(collection(db, "quiz_attendees"), limit(500)));
        const attList: any[] = [];
        attSnap.forEach((d) => {
          const data = d.data();
          const totalM = data.totalMarks || 50;
          const rawScore = typeof data.score === "number" ? data.score : 0;
          const safeScore = Math.min(totalM, rawScore);
          const safePct = totalM > 0 ? Math.min(100, Math.round((safeScore / totalM) * 100)) : 0;

          if (rawScore > totalM) {
            updateDoc(doc(db, "quiz_attendees", d.id), {
              score: safeScore,
              percentage: safePct,
            }).catch(() => {});
          }

          attList.push({
            id: d.id,
            ...data,
            score: safeScore,
            percentage: safePct,
          });
        });
        attList.sort((a, b) => new Date(b.attendedAt || b.createdAt || 0).getTime() - new Date(a.attendedAt || a.createdAt || 0).getTime());
        setQuizAttendees(attList);
        if (typeof window !== "undefined") {
          localStorage.setItem("sr_quiz_attendees", JSON.stringify(attList));
        }
      } catch (attErr) {
        console.warn("Could not fetch quiz attendees from Firestore:", attErr);
      }

      // 3. Fetch Quizzes (Include System Quizzes + User Custom Quizzes)
      const deletedQuizIds: string[] = JSON.parse(localStorage.getItem("sr_deleted_quizzes") || "[]");
      let allQuizzes: any[] = [];
      try {
        const quizSnap = await getDocs(query(collection(db, "quizzes"), limit(100)));
        quizSnap.forEach((doc) => {
          const data = doc.data();
          const docId = doc.id;
          if (!deletedQuizIds.includes(docId) && !deletedQuizIds.includes(data.id)) {
            allQuizzes.push({ ...data, id: docId });
          }
        });
      } catch (qErr) {
        console.warn("Could not fetch quizzes from Firestore:", qErr);
      }

      // Check localStorage cached custom quizzes
      const rawCustom = localStorage.getItem("sr_custom_quizzes");
      if (rawCustom !== null) {
        try {
          const parsed = JSON.parse(rawCustom);
          if (Array.isArray(parsed)) {
            parsed.forEach((localQ: any) => {
              if (
                !deletedQuizIds.includes(localQ.id) &&
                !allQuizzes.some((q) => q.id === localQ.id)
              ) {
                allQuizzes.push(localQ);
              }
            });
          }
        } catch (e) {}
      } else if (allQuizzes.length === 0 && deletedQuizIds.length === 0 && rawCustom === null) {
        // Absolute first visit only: seed with defaults if never deleted before
        allQuizzes = [...DEFAULT_SYSTEM_QUIZZES];
      }

      // Strictly purge any deleted quiz ID
      const sanitizedQuizzes = allQuizzes.filter(q => !deletedQuizIds.includes(q.id));
      setCustomQuizzes(sanitizedQuizzes);
      localStorage.setItem("sr_custom_quizzes", JSON.stringify(sanitizedQuizzes));

      // 4. Fetch LMS Courses from Firestore with Local fallback
      try {
        const deletedCourses = getDeletedCourseIds();
        const courseSnap = await getDocs(collection(db, "courses"));
        if (!courseSnap.empty) {
          const list: any[] = [];
          courseSnap.forEach((d) => list.push({ id: d.id, ...d.data() }));
          const sanitized = list.filter(c => !deletedCourses.includes(c.id));
          setLmsCoursesList(sanitized);
          localStorage.setItem("sr_lms_courses", JSON.stringify(sanitized));
        } else {
          setLmsCoursesList([]);
          localStorage.setItem("sr_lms_courses", JSON.stringify([]));
        }
      } catch (e) {
        const deletedCourses = getDeletedCourseIds();
        const cachedLms = localStorage.getItem("sr_lms_courses");
        if (cachedLms) setLmsCoursesList(JSON.parse(cachedLms).filter((c: any) => !deletedCourses.includes(c.id)));
      }

      try {
        const langs = await fetchLmsLanguagesFromFirestore();
        setLmsLanguages(langs);
      } catch (e) {}

      // 5. Fetch Ongoing Courses / Live Classes (Requirement 4)
      try {
        const enrollments = await fetchAllLMSEnrollments();
        setLmsEnrollments(enrollments);
      } catch (e) {}

      try {
        const classSnap = await getDocs(collection(db, "classes"));
        if (!classSnap.empty) {
          const list: any[] = [];
          classSnap.forEach((d) => list.push({ id: d.id, ...d.data() }));
          setOngoingCoursesList(list);
          localStorage.setItem("sr_ongoing_classes", JSON.stringify(list));
        } else {
          setOngoingCoursesList([]);
          localStorage.setItem("sr_ongoing_classes", JSON.stringify([]));
        }
      } catch (e) {}

      // 6. Fetch Central Devotional Image Library & Audio Library from Firestore database
      const library = await fetchImageLibraryFromFirestore();
      setImageAssets(library);

      try {
        const waCards = await fetchWhatsappCardsFromFirestore();
        setWhatsappCardsList(waCards);
      } catch (e) {}

      const audioLib = await fetchAudioLibraryFromFirestore();
      setBgTracks(audioLib.bgTracks);
      setCorrectSounds(audioLib.correctSounds);
      setWrongSounds(audioLib.wrongSounds);

      try {
        const payCfg = await fetchPaymentSettings();
        setUpiId(payCfg.upiId || "");
        setUpiPayeeName(payCfg.payeeName || "SelfRealization Outreach");
        setUpiQrUrl(payCfg.qrImageUrl || "");
      } catch (e) {
        const localPay = loadLocalPaymentSettings();
        setUpiId(localPay.upiId);
        setUpiPayeeName(localPay.payeeName);
        setUpiQrUrl(localPay.qrImageUrl);
      }
    } catch (error) {
      console.warn("Could not fetch Firestore collections:", error);
      const deletedQuizIds: string[] = JSON.parse(localStorage.getItem("sr_deleted_quizzes") || "[]");
      const localQ = JSON.parse(localStorage.getItem("sr_custom_quizzes") || "[]");
      if (Array.isArray(localQ)) {
        setCustomQuizzes(localQ.filter((q: any) => !deletedQuizIds.includes(q.id)));
      }
    } finally {
      setLoadingData(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("sr_admin_session");
    router.push("/login");
  };

  // --- AUDIO CLEAR / RESET HANDLERS ---
  const handleClearAudio = (target: "bg" | "correct" | "wrong" | "edit-bg" | "edit-correct" | "edit-wrong") => {
    if (target === "bg") setBgMusicUrl("");
    else if (target === "correct") setCorrectSoundUrl("");
    else if (target === "wrong") setWrongSoundUrl("");
    else if (target === "edit-bg") setEditBgMusicUrl("");
    else if (target === "edit-correct") setEditCorrectSoundUrl("");
    else if (target === "edit-wrong") setEditWrongSoundUrl("");
  };

  // --- AUDIO LIBRARY HANDLERS (Requirement: Upload background music, right & wrong answer music) ---
  const handleUploadAudioFileToLibrary = (file: File) => {
    if (!file) return;
    setAudioStatusMsg(null);
    setAudioUploading(true);
    const sizeLabel = file.size >= 1024 * 1024
      ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
      : `${Math.max(1, Math.round(file.size / 1024))} KB`;
    setSelectedAudioFileInfo(`${file.name} (${sizeLabel})`);

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      if (!dataUrl) {
        setAudioStatusMsg({ type: "error", text: "Could not read audio file data." });
        setAudioUploading(false);
        return;
      }
      setNewAudioUrl(dataUrl);
      if (!newAudioTitle.trim()) {
        setNewAudioTitle(file.name.replace(/\.[^/.]+$/, ""));
      }
      if (!newAudioName.trim()) {
        setNewAudioName(file.name.replace(/\.[^/.]+$/, "").toLowerCase().replace(/[^a-z0-9_-]/g, "-"));
      }
      setAudioUploading(false);
    };
    reader.onerror = () => {
      setAudioStatusMsg({ type: "error", text: "Could not read this audio file. Please try another MP3 or WAV file." });
      setAudioUploading(false);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveAudioTrack = async () => {
    setAudioStatusMsg(null);
    if (audioUploading) {
      setAudioStatusMsg({ type: "error", text: "Audio file is still loading. Please wait a second and try again." });
      return;
    }
    if (!newAudioUrl.trim()) {
      setAudioStatusMsg({ type: "error", text: "Please select an MP3/WAV audio file first." });
      return;
    }
    const fallbackTitle = selectedAudioFileInfo
      ? selectedAudioFileInfo.replace(/\s*\([^)]*\)\s*$/, "").replace(/\.[^/.]+$/, "")
      : "Custom Audio Track";
    const finalTitle = newAudioTitle.trim() || fallbackTitle;
    const targetType = audioUploadType;

    setAudioSaving(true);
    try {
      const track: AudioTrack = {
        id: `audio-${Date.now()}`,
        name: newAudioName.trim() || finalTitle.toLowerCase().replace(/[^a-z0-9_-]/g, "-") || `track-${Date.now()}`,
        title: finalTitle,
        url: newAudioUrl.trim(),
        type: targetType,
      };
      const { bundle, cloudSynced } = await saveAudioTrackAsync(track);
      setBgTracks(bundle.bgTracks);
      setCorrectSounds(bundle.correctSounds);
      setWrongSounds(bundle.wrongSounds);

      setNewAudioTitle("");
      setNewAudioName("");
      setNewAudioUrl("");
      setSelectedAudioFileInfo("");
      if (audioLibraryFileRef.current) {
        audioLibraryFileRef.current.value = "";
      }

      const categoryLabel =
        targetType === "bg"
          ? "Background Music"
          : targetType === "correct"
          ? "Right Answer Sounds"
          : "Wrong Answer Sounds";
      setAudioStatusMsg({
        type: "success",
        text: cloudSynced
          ? `Added "${finalTitle}" to ${categoryLabel} and synced to cloud library.`
          : `Added "${finalTitle}" to ${categoryLabel} in your browser Audio Library.`,
      });
    } catch (err: any) {
      setAudioStatusMsg({
        type: "error",
        text: err?.message || "Failed to save audio track. Please try again.",
      });
    } finally {
      setAudioSaving(false);
    }
  };

  const handleDeleteAudioTrack = async (idOrUrl: string, type: "bg" | "correct" | "wrong") => {
    const list = type === "bg" ? bgTracks : type === "correct" ? correctSounds : wrongSounds;
    const found = list.find(t => t.id === idOrUrl || t.url === idOrUrl);
    if (found) {
      await deleteAudioTrackAsync(found.id, type);
      await deleteAudioTrackAsync(found.url, type);
    } else {
      await deleteAudioTrackAsync(idOrUrl, type);
    }
    const lib = await fetchAudioLibraryFromFirestore();
    setBgTracks(lib.bgTracks);
    setCorrectSounds(lib.correctSounds);
    setWrongSounds(lib.wrongSounds);

    // If currently selected audio was deleted, reset selection
    if (type === "bg" && (!lib.bgTracks.some(t => t.url === bgMusicUrl) || bgMusicUrl === idOrUrl)) {
      setBgMusicUrl(lib.bgTracks[0]?.url || "");
    }
    if (type === "correct" && (!lib.correctSounds.some(s => s.url === correctSoundUrl) || correctSoundUrl === idOrUrl)) {
      setCorrectSoundUrl(lib.correctSounds[0]?.url || "");
    }
    if (type === "wrong" && (!lib.wrongSounds.some(s => s.url === wrongSoundUrl) || wrongSoundUrl === idOrUrl)) {
      setWrongSoundUrl(lib.wrongSounds[0]?.url || "");
    }
  };

  // --- IMAGE LIBRARY HANDLERS (Requirement: Separate Banner vs Individual Question Images) ---
  const handleUploadImageFile = async (file: File, target: "banner" | "question" = newImageTargetType) => {
    if (!file) return;
    setImageStatusMsg(null);
    setImageUploading(true);
    try {
      const dataUrl = target === "banner"
        ? await scaleBannerImage(file)
        : await scaleQuestionImage(file);
      setNewImageUrl(dataUrl);
      if (!newImageTag) {
        const cleanTag = file.name.replace(/\.[^/.]+$/, "").toLowerCase().replace(/[^a-z0-9_-]/g, "-");
        setNewImageTag(cleanTag);
      }
      if (!newImageTitle) {
        setNewImageTitle(file.name.replace(/\.[^/.]+$/, ""));
      }
    } catch (err) {
      setImageStatusMsg({ type: "error", text: "Could not process image file: " + err });
    } finally {
      setImageUploading(false);
    }
  };

  const handleOpenEditImage = (asset: ImageAsset) => {
    setImageStatusMsg(null);
    setEditingImageId(asset.id);
    setNewImageTag(asset.name);
    setNewImageTitle(asset.title);
    setNewImageCategory(asset.category || "Deity");
    setNewImageUrl(asset.url);
    setNewImageTargetType(asset.targetType || (mediaActiveSubTab === "questions" ? "question" : "banner"));
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 180, behavior: "smooth" });
    }
  };

  const handleSaveNewImage = async () => {
    setImageStatusMsg(null);
    if (imageUploading) {
      setImageStatusMsg({ type: "error", text: "Image is still optimizing. Please wait a moment and try again." });
      return;
    }
    if (!newImageTag.trim()) {
      setImageStatusMsg({ type: "error", text: "Please provide an image name/tag (e.g. krishna, rama, vishnu)." });
      return;
    }
    if (!newImageUrl.trim()) {
      setImageStatusMsg({ type: "error", text: "Please upload an image or provide an image URL." });
      return;
    }

    const previousAsset = editingImageId
      ? imageAssets.find((a) => a.id === editingImageId)
      : imageAssets.find((a) => a.url.trim() === newImageUrl.trim());
    const oldTag = previousAsset?.name?.trim().toLowerCase();
    const newTag = newImageTag.trim().toLowerCase();

    const asset: ImageAsset = {
      id: editingImageId || previousAsset?.id || `img-${Date.now()}`,
      name: newTag,
      title: newImageTitle.trim() || newImageTag.trim(),
      url: newImageUrl.trim(),
      category: newImageCategory,
      targetType: newImageTargetType
    };

    setImageSaving(true);
    try {
      const updated = await saveImageToLibrary(asset, imageAssets);
      setImageAssets(updated);

      // Keep quiz/course references pointing to the renamed tag cleanly
      if (oldTag && oldTag !== newTag) {
        const updatedQuizzes = customQuizzes.map((q) => {
          let changed = false;
          const nextQ = { ...q };
          if (typeof nextQ.image === "string" && nextQ.image.trim().toLowerCase() === oldTag) {
            nextQ.image = newTag;
            changed = true;
          }
          if (Array.isArray(nextQ.questions)) {
            nextQ.questions = nextQ.questions.map((ques: any) => {
              if (typeof ques.imageUrl === "string" && ques.imageUrl.trim().toLowerCase() === oldTag) {
                changed = true;
                return { ...ques, imageUrl: newTag };
              }
              return ques;
            });
          }
          if (changed) {
            setDoc(doc(db, "quizzes", q.id), nextQ, { merge: true }).catch(() => {});
          }
          return nextQ;
        });
        setCustomQuizzes(updatedQuizzes);
        try {
          localStorage.setItem("sr_custom_quizzes", JSON.stringify(updatedQuizzes));
        } catch (e) {}
      }

      const wasEditing = Boolean(editingImageId);
      setEditingImageId(null);
      setNewImageTag("");
      setNewImageTitle("");
      setNewImageUrl("");
      if (imageLibraryFileRef.current) {
        imageLibraryFileRef.current.value = "";
      }
      setImageStatusMsg({
        type: "success",
        text: wasEditing
          ? `Updated image "${newTag}" in Image Library.`
          : `Saved "${newTag}" to Image Library.`,
      });
    } catch (err: any) {
      console.error("Failed to save image:", err);
      setImageStatusMsg({
        type: "error",
        text: err?.message || "Failed to save image to gallery. Please try again.",
      });
    } finally {
      setImageSaving(false);
    }
  };

  const handleDeleteImage = async (idOrName: string) => {
    if (!confirm(`Are you sure you want to remove image '${idOrName}' from library?`)) return;
    const updated = await deleteImageFromLibrary(idOrName, imageAssets);
    setImageAssets(updated);
  };

  const handleCopyTag = (tag: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(tag);
      setCopiedTag(tag);
      setTimeout(() => setCopiedTag(null), 2000);
    }
  };

  // Quick question image auto-scale & upload
  const handleQuestionImageUpload = async (file: File) => {
    if (!file) return;
    try {
      const dataUrl = await scaleAndOptimizeImageFile(file, 800, 500);
      const tag = file.name.replace(/\.[^/.]+$/, "").toLowerCase().replace(/[^a-z0-9_-]/g, "-");
      const asset: ImageAsset = {
        id: `img-${Date.now()}`,
        name: tag,
        title: file.name,
        url: dataUrl,
        category: "Philosophy"
      };
      const updated = await saveImageToLibrary(asset, imageAssets);
      setImageAssets(updated);
      setQuestionFormData(prev => ({ ...prev, imageUrl: tag }));
    } catch (e) {
      console.error("Could not upload question image:", e);
    }
  };

  // --- QUIZ DETAILS EDIT HANDLERS (Requirement: Edit quiz name, details, image) ---
  const handleOpenEditQuizDetails = (quiz: any) => {
    setEditingQuizDetails(quiz);
    setEditQuizTitleEn(quiz.title?.en || (typeof quiz.title === "string" ? quiz.title : ""));
    setEditQuizTitleHi(quiz.title?.hi || "");
    setEditQuizCategory(quiz.category || "Bhagavad-gītā");
    setEditQuizDescEn(quiz.description?.en || (typeof quiz.description === "string" ? quiz.description : ""));
    setEditQuizDescHi(quiz.description?.hi || "");
    setEditQuizTimerSeconds(Number(quiz.timerSeconds) || 10);
    setEditQuizImage(quiz.image || quiz.thumbnail || "krishna");
    setEditBgMusicUrl(quiz.bgMusicUrl || "/audio/bg-music.mp3");
    setEditCorrectSoundUrl(quiz.correctSoundUrl || "/audio/correct.mp3");
    setEditWrongSoundUrl(quiz.wrongSoundUrl || "/audio/wrong.mp3");
    setEditBgMusicVolume(quiz.bgMusicVolume !== undefined ? Number(quiz.bgMusicVolume) : 0.35);
    Promise.all([
      resolveAudioUrlAsync(quiz.bgMusicUrl),
      resolveAudioUrlAsync(quiz.correctSoundUrl),
      resolveAudioUrlAsync(quiz.wrongSoundUrl),
    ]).then(([bg, corr, wrg]) => {
      if (bg) setEditBgMusicUrl(bg);
      if (corr) setEditCorrectSoundUrl(corr);
      if (wrg) setEditWrongSoundUrl(wrg);
    });
  };

  const handleSaveQuizDetails = async () => {
    if (!editingQuizDetails) return;
    const [safeBg, safeCorrect, safeWrong] = await Promise.all([
      toFirestoreSafeAudioRef(editBgMusicUrl, "bg", bgTracks),
      toFirestoreSafeAudioRef(editCorrectSoundUrl, "correct", correctSounds),
      toFirestoreSafeAudioRef(editWrongSoundUrl, "wrong", wrongSounds),
    ]);
    const updatedQuiz = {
      ...editingQuizDetails,
      title: {
        en: editQuizTitleEn.trim() || editingQuizDetails.title?.en || "Quiz",
        hi: editQuizTitleHi.trim() || editingQuizDetails.title?.hi || editQuizTitleEn.trim()
      },
      description: {
        en: editQuizDescEn.trim(),
        hi: editQuizDescHi.trim() || editQuizDescEn.trim()
      },
      category: editQuizCategory,
      timerSeconds: editQuizTimerSeconds,
      image: editQuizImage,
      thumbnail: editQuizImage,
      bgMusicUrl: safeBg,
      correctSoundUrl: safeCorrect,
      wrongSoundUrl: safeWrong,
      bgMusicVolume: editBgMusicVolume
    };

    const updatedQuizzes = customQuizzes.map(q => q.id === editingQuizDetails.id ? updatedQuiz : q);
    setCustomQuizzes(updatedQuizzes);
    try {
      localStorage.setItem("sr_custom_quizzes", JSON.stringify(updatedQuizzes));
    } catch (e) {}

    try {
      await setDoc(doc(db, "quizzes", editingQuizDetails.id), updatedQuiz, { merge: true });
    } catch (e) {
      console.warn("Could not save quiz details to Firestore:", e);
    }
    broadcastCatalogChange("quizzes", "save", editingQuizDetails.id);
    setEditingQuizDetails(null);
  };

  // --- LMS LANGUAGES HANDLERS ---
  const handleAddLmsLanguage = async () => {
    let candidate = newLmsLangInput.trim();
    if (!candidate) {
      if (typeof window !== "undefined") {
        const prompted = window.prompt("Enter new course language name (e.g. Marathi, Telugu, Bengali):", "");
        if (!prompted || !prompted.trim()) {
          newLmsLangInputRef.current?.focus();
          setLmsLangFeedback("Please type a language name to add.");
          setTimeout(() => setLmsLangFeedback(null), 3000);
          return;
        }
        candidate = prompted.trim();
      } else {
        return;
      }
    }

    const formatted = candidate.charAt(0).toUpperCase() + candidate.slice(1);
    const existing = lmsLanguages.find((l) => l.toLowerCase() === formatted.toLowerCase());
    if (existing) {
      setSelectedAdminLmsLang(existing);
      setNewLmsLangInput("");
      setLmsLangFeedback(`Switched to "${existing}" (already added).`);
      setTimeout(() => setLmsLangFeedback(null), 3000);
      return;
    }

    const nextList = sanitizeLmsLanguages([...lmsLanguages, formatted]);
    // Update UI & localStorage immediately so the tab appears instantaneously
    setLmsLanguages(nextList);
    setSelectedAdminLmsLang(formatted);
    setNewLmsLangInput("");
    setLmsLangFeedback(`Added "${formatted}" language tab!`);
    setTimeout(() => setLmsLangFeedback(null), 3000);
    broadcastCatalogChange("courses", "save", "languages");

    // Persist in background without blocking the UI
    void saveLmsLanguages(nextList);
  };

  const handleRemoveLmsLanguage = async (lang: string) => {
    if (DEFAULT_LMS_LANGUAGES.includes(lang)) return;
    if (!confirm(`Remove custom language tab "${lang}"? Courses already created will still remain accessible if switched.`)) return;
    const nextList = sanitizeLmsLanguages(lmsLanguages.filter((l) => l !== lang));
    setLmsLanguages(nextList);
    if (selectedAdminLmsLang === lang) setSelectedAdminLmsLang("English");
    broadcastCatalogChange("courses", "save", "languages");
    void saveLmsLanguages(nextList);
  };

  // --- LMS COURSES HANDLERS ---
  const handleOpenAddLms = () => {
    const targetLang = selectedAdminLmsLang || "English";
    setEditingLmsId(null);
    setLmsCourseLanguage(targetLang);
    setLmsTitleEn("");
    setLmsTitleHi("");
    setLmsDescEn("");
    setLmsDescHi("");
    setLmsInstructor("ISKCON NVCC Scholars");
    setLmsLevel("Beginner");
    setLmsDuration("4 Hours");
    setLmsLessons("1 Lesson");
    setLmsIsPaid(false);
    setLmsPrice("Free Access");
    setLmsIsCertificate(true);
    setLmsImage("bhakti-vaibhava");
    setLmsWhatsappUrl("https://chat.whatsapp.com/SelfRealizationLMS");
    setLmsModules([
      targetLang.toLowerCase() === "hindi"
        ? { titleEn: "सत्र 1: प्रस्तावना", titleHi: "सत्र 1: प्रस्तावना", length: "30 mins", videoUrl: "", quizQuestions: [] }
        : { titleEn: "Session 1: Introduction", titleHi: "Session 1: Introduction", length: "30 mins", videoUrl: "", quizQuestions: [] }
    ]);
    setShowLmsModal(true);
  };

  const handleOpenEditLms = (c: any) => {
    const courseLang = c.courseLanguage || "English";
    setEditingLmsId(c.id);
    setLmsCourseLanguage(courseLang);
    setLmsTitleEn(c.title?.en || c.title?.hi || "");
    setLmsTitleHi(c.title?.hi || c.title?.en || "");
    setLmsDescEn(c.desc?.en || c.desc?.hi || "");
    setLmsDescHi(c.desc?.hi || c.desc?.en || "");
    setLmsInstructor(c.instructor || "ISKCON NVCC Scholars");
    setLmsLevel(c.level || "Beginner");
    setLmsDuration(c.duration || "4 Hours");
    setLmsLessons(c.lessons || (c.modules ? `${c.modules.length} Lessons` : "6 Lessons"));
    setLmsIsPaid(Boolean(c.isPaid));
    setLmsPrice(c.price || "Free Access");
    setLmsIsCertificate(c.isCertificate !== false);
    setLmsImage(c.thumbnail || c.image || "bhakti-vaibhava");
    setLmsWhatsappUrl(c.whatsappGroupUrl || "https://chat.whatsapp.com/SelfRealizationLMS");
    const initialModules =
      c.modules && c.modules.length > 0
        ? c.modules.map((m: any) => ({
            titleEn: m.title?.en || m.titleEn || m.title?.hi || "",
            titleHi: m.title?.hi || m.titleHi || m.title?.en || "",
            length: m.length || "30 mins",
            videoUrl: m.videoUrl || "",
            quizQuestions: Array.isArray(m.quizQuestions) ? m.quizQuestions : [],
            quizError: "",
            showQuizPreview: false,
          }))
        : [
            {
              titleEn: courseLang.toLowerCase() === "hindi" ? "सत्र 1: प्रस्तावना" : "Session 1: Introduction",
              titleHi: courseLang.toLowerCase() === "hindi" ? "सत्र 1: प्रस्तावना" : "Session 1: Introduction",
              length: "30 mins",
              videoUrl: "",
              quizQuestions: []
            }
          ];
    setLmsModules(initialModules);
    setShowLmsModal(true);

    // Decrypt encrypted video refs only inside Admin Edit modal
    if (initialModules.some((m: any) => String(m.videoUrl || "").startsWith("enc_v1:"))) {
      fetch("/api/lms/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "admin_reveal",
          refs: initialModules.map((m: any) => m.videoUrl || ""),
        }),
      })
        .then((r) => r.json())
        .then((res) => {
          if (res?.success && Array.isArray(res.revealedUrls)) {
            setLmsModules((prev) =>
              prev.map((m, i) => ({
                ...m,
                videoUrl: res.revealedUrls[i] ?? m.videoUrl,
              }))
            );
          }
        })
        .catch(() => {});
    }
  };

  const handleAddLmsModule = () => {
    const nextIdx = lmsModules.length + 1;
    const defaultTitle =
      lmsCourseLanguage.toLowerCase() === "hindi" ? `सत्र ${nextIdx}: ` : `Session ${nextIdx}: `;
    const updated = [
      ...lmsModules,
      {
        titleEn: defaultTitle,
        titleHi: defaultTitle,
        length: "30 mins",
        videoUrl: "",
        quizQuestions: []
      }
    ];
    setLmsModules(updated);
    setLmsLessons(`${updated.length} ${updated.length === 1 ? "Lesson" : "Lessons"}`);
  };

  const handleUpdateLmsModule = (idx: number, field: "titleEn" | "titleHi" | "length" | "videoUrl", value: string) => {
    setLmsModules(prev => prev.map((m, i) => (i === idx ? { ...m, [field]: value } : m)));
  };

  const handleUploadSessionCsv = (idx: number, file: File) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = (event.target?.result as string) || "";
      const parsed = parseSingleLanguageLmsCsv(content, lmsCourseLanguage);
      setLmsModules((prev) =>
        prev.map((m, i) =>
          i === idx
            ? parsed.error
              ? { ...m, quizError: parsed.error }
              : { ...m, quizQuestions: parsed.questions, quizError: "", showQuizPreview: true }
            : m
        )
      );
    };
    reader.readAsText(file);
  };

  const handleClearSessionQuiz = (idx: number) => {
    setLmsModules((prev) =>
      prev.map((m, i) => (i === idx ? { ...m, quizQuestions: [], quizError: "", showQuizPreview: false } : m))
    );
  };

  const handleToggleSessionQuizPreview = (idx: number) => {
    setLmsModules((prev) =>
      prev.map((m, i) => (i === idx ? { ...m, showQuizPreview: !m.showQuizPreview } : m))
    );
  };

  const handleRemoveLmsModule = (idx: number) => {
    const updated = lmsModules.filter((_, i) => i !== idx);
    setLmsModules(updated);
    setLmsLessons(`${updated.length} ${updated.length === 1 ? "Lesson" : "Lessons"}`);
  };

  const handleSaveLmsCourse = async () => {
    const isHindiCourse = lmsCourseLanguage.toLowerCase() === "hindi";
    const activeTitle = (isHindiCourse ? lmsTitleHi : lmsTitleEn).trim() || lmsTitleEn.trim() || lmsTitleHi.trim();
    if (!activeTitle) return;
    const activeDesc = (isHindiCourse ? lmsDescHi : lmsDescEn).trim() || lmsDescEn.trim() || lmsDescHi.trim();
    const resolvedImage = resolveImageUrlByTag(lmsImage) || lmsImage;

    const filteredModules = lmsModules.filter(m => m.titleEn.trim() || m.titleHi.trim());
    let encryptedVideoUrls: string[] = filteredModules.map((m) => (m.videoUrl || "").trim());
    try {
      const encRes = await fetch("/api/lms/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "encrypt",
          urls: encryptedVideoUrls,
        }),
      });
      const encJson = await encRes.json();
      if (encJson?.success && Array.isArray(encJson.encryptedUrls)) {
        encryptedVideoUrls = encJson.encryptedUrls;
      }
    } catch (e) {
      console.warn("Video link encryption fallback notice:", e);
    }

    const validModules = filteredModules.map((m, idx) => {
      const modTitle = (isHindiCourse ? m.titleHi : m.titleEn).trim() || m.titleEn.trim() || m.titleHi.trim();
      return {
        title: { en: modTitle, hi: modTitle },
        length: m.length.trim() || "30 mins",
        videoUrl: encryptedVideoUrls[idx] || "",
        quizQuestions: Array.isArray(m.quizQuestions) ? m.quizQuestions : [],
      };
    });

    const courseObj = {
      id: editingLmsId || `lms-${Date.now()}`,
      courseLanguage: lmsCourseLanguage || "English",
      title: { en: activeTitle, hi: activeTitle },
      desc: { en: activeDesc, hi: activeDesc },
      instructor: lmsInstructor.trim() || "ISKCON NVCC Scholars",
      level: lmsLevel,
      duration: lmsDuration.trim() || "4 Hours",
      lessons: lmsLessons.trim() || `${validModules.length || 1} Lessons`,
      isPaid: lmsIsPaid,
      price: lmsIsPaid ? (lmsPrice.trim() || "₹499") : "Free Access",
      isCertificate: lmsIsCertificate,
      image: resolvedImage,
      thumbnail: resolvedImage,
      whatsappGroupUrl: lmsWhatsappUrl.trim(),
      modules: validModules
    };

    let updated: any[] = [];
    if (editingLmsId) {
      updated = lmsCoursesList.map(c => c.id === editingLmsId ? courseObj : c);
    } else {
      updated = [courseObj, ...lmsCoursesList];
    }
    setLmsCoursesList(updated);
    localStorage.setItem("sr_lms_courses", JSON.stringify(updated));
    localStorage.setItem("sr_custom_courses", JSON.stringify(updated));

    try {
      await setDoc(doc(db, "courses", courseObj.id), courseObj);
    } catch (e) {
      console.warn("Could not save LMS course to Firestore:", e);
    }
    broadcastCatalogChange("courses", "save", courseObj.id);
    setShowLmsModal(false);
  };

  const handleDeleteLmsCourse = async (courseId: string) => {
    if (!confirm("Are you sure you want to delete this LMS course?")) return;
    const updated = lmsCoursesList.filter(c => c.id !== courseId);
    setLmsCoursesList(updated);
    localStorage.setItem("sr_lms_courses", JSON.stringify(updated));
    localStorage.setItem("sr_custom_courses", JSON.stringify(updated));

    // Also mark in deletion blacklist for instant cross-tab and cross-device sync
    try {
      await markCourseDeleted(courseId);
      await deleteDoc(doc(db, "courses", courseId));
    } catch (e) {
      console.warn("Could not delete LMS course from Firestore:", e);
    }
  };

  // --- LMS STUDENT ENROLLMENT APPROVAL HANDLERS ---
  const handleApproveLMSEnrollment = async (rec: LMSEnrollmentRecord) => {
    await updateLMSEnrollmentStatus(rec.id, "approved");
    setLmsEnrollments((prev) =>
      prev.map((e) => (e.id === rec.id ? { ...e, status: "approved", approvedAt: new Date().toISOString() } : e))
    );

    let emailSent = false;
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "https://selfrealization-platform.vercel.app";
      const res = await fetch("/api/notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "lms_approval_confirmation",
          details: {
            name: rec.name,
            email: rec.email,
            courseTitle: rec.courseTitle,
            loginUrl: `${origin}/login`,
          },
        }),
      });
      const json = await res.json().catch(() => ({}));
      emailSent = Boolean(json?.emailDispatched);
    } catch (e) {}

    setLmsApprovalNotice({
      name: rec.name,
      email: rec.email,
      whatsapp: rec.whatsapp,
      courseTitle: rec.courseTitle,
      emailSent,
    });
  };

  const handleRejectLMSEnrollment = async (rec: LMSEnrollmentRecord) => {
    await updateLMSEnrollmentStatus(rec.id, "rejected");
    setLmsEnrollments((prev) => prev.map((e) => (e.id === rec.id ? { ...e, status: "rejected" } : e)));
  };

  const handleDeleteLMSEnrollment = async (id: string) => {
    if (!confirm("Are you sure you want to delete this LMS enrollment record?")) return;
    await deleteLMSEnrollment(id);
    setLmsEnrollments((prev) => prev.filter((e) => e.id !== id));
  };

  // --- ONGOING COURSES HANDLERS (Requirement 4) ---
  const handleOpenAddOngoing = () => {
    setEditingOngoingId(null);
    setOngoingTitleEn("");
    setOngoingTitleHi("");
    setOngoingSubtitleEn("");
    setOngoingSubtitleHi("");
    setOngoingInstructor("H.G. Gauranga Das");
    setOngoingInstructorHi("");
    setOngoingDate("Every Sunday");
    setOngoingDateHi("");
    setOngoingTime("06:00 PM – 07:30 PM IST");
    setOngoingTimeHi("");
    setOngoingMode("Both");
    setOngoingStatus("Ongoing");
    setOngoingIsPaid(false);
    setOngoingPrice("Free Access");
    setOngoingIsCertificate(true);
    setOngoingDescEn("");
    setOngoingDescHi("");
    setOngoingVenue("Main Temple Hall");
    setOngoingVenueHi("");
    setOngoingRoomNumber("Hall 204");
    setOngoingRoomNumberHi("");
    setOngoingCustomQrUrl("");
    setOngoingCustomUpiId("");
    setOngoingWhatsappUrl("https://chat.whatsapp.com/SelfRealizationGita");
    setOngoingImage("https://www.iskconpune.com/wp-content/uploads/2026/06/1-1024x683.png");
    setShowOngoingModal(true);
  };

  const handleOpenEditOngoing = (c: any) => {
    setEditingOngoingId(c.id);
    setOngoingTitleEn(c.title?.en || "");
    setOngoingTitleHi(c.title?.hi && c.title?.hi !== c.title?.en ? c.title.hi : "");
    setOngoingSubtitleEn(c.subtitle?.en || "");
    setOngoingSubtitleHi(c.subtitle?.hi || "");
    setOngoingInstructor(c.instructor || "");
    setOngoingInstructorHi(c.instructorHi || "");
    setOngoingDate(c.date || "");
    setOngoingDateHi(c.dateHi || "");
    setOngoingTime(c.time || "");
    setOngoingTimeHi(c.timeHi || "");
    setOngoingMode(c.mode || "Both");
    setOngoingStatus(c.status || "Ongoing");
    setOngoingIsPaid(c.isPaid || false);
    setOngoingPrice(c.price || "Free Access");
    setOngoingIsCertificate(c.isCertificate !== false);
    setOngoingDescEn(c.description?.en || "");
    setOngoingDescHi(c.description?.hi && c.description?.hi !== c.description?.en ? c.description.hi : "");
    setOngoingVenue(c.venue || "Main Temple Hall");
    setOngoingVenueHi(c.venueHi || "");
    setOngoingRoomNumber(c.roomNumber || "Hall 204");
    setOngoingRoomNumberHi(c.roomNumberHi || "");
    setOngoingCustomQrUrl(c.customQrUrl || "");
    setOngoingCustomUpiId(c.customUpiId || "");
    setOngoingWhatsappUrl(c.whatsappGroupUrl || "https://chat.whatsapp.com/SelfRealizationGita");
    setOngoingImage(c.image || "https://www.iskconpune.com/wp-content/uploads/2026/06/1-1024x683.png");
    setShowOngoingModal(true);
  };

  const handleSaveOngoingCourse = async () => {
    if (!ongoingTitleEn.trim()) return;
    const item = {
      id: editingOngoingId || `ongoing-${Date.now()}`,
      title: { en: ongoingTitleEn, hi: ongoingTitleHi.trim() || ongoingTitleEn },
      subtitle: { en: ongoingSubtitleEn, hi: ongoingSubtitleHi || ongoingSubtitleEn },
      instructor: ongoingInstructor,
      instructorHi: ongoingInstructorHi.trim(),
      date: ongoingDate,
      dateHi: ongoingDateHi.trim(),
      time: ongoingTime,
      timeHi: ongoingTimeHi.trim(),
      mode: ongoingMode,
      status: ongoingStatus,
      isPaid: ongoingIsPaid,
      price: ongoingIsPaid ? ongoingPrice : "Free Access",
      isCertificate: ongoingIsCertificate,
      description: { en: ongoingDescEn, hi: ongoingDescHi.trim() },
      venue: ongoingVenue,
      venueHi: ongoingVenueHi.trim(),
      roomNumber: ongoingRoomNumber,
      roomNumberHi: ongoingRoomNumberHi.trim(),
      customQrUrl: ongoingIsPaid ? ongoingCustomQrUrl.trim() : "",
      customUpiId: ongoingIsPaid ? ongoingCustomUpiId.trim() : "",
      whatsappGroupUrl: ongoingWhatsappUrl,
      image: ongoingImage,
      registrationOpen: true
    };

    let updated: any[] = [];
    if (editingOngoingId) {
      updated = ongoingCoursesList.map(c => c.id === editingOngoingId ? item : c);
    } else {
      updated = [item, ...ongoingCoursesList];
    }
    setOngoingCoursesList(updated);
    localStorage.setItem("sr_ongoing_classes", JSON.stringify(updated));

    try {
      await setDoc(doc(db, "classes", item.id), item);
    } catch (e) {
      console.warn("Could not save to Firestore:", e);
    }
    broadcastCatalogChange("classes", "save", item.id);
    setShowOngoingModal(false);
  };

  // --- WHATSAPP / DAILY DARSHAN CARDS HANDLERS ---
  const resetWhatsappForm = () => {
    setEditingWhatsappId(null);
    setWaTitle("");
    setWaDescription("");
    setWaImage("/images/deities/rv2.jpg");
    setWaUrl("");
    setWaButtonText("Join");
    setWaBadgeText("Daily Darshan • WhatsApp");
  };

  const handleSaveWhatsappCardForm = async () => {
    setWaStatusMsg(null);
    if (!waTitle.trim()) {
      alert("Please enter a Card Title (e.g. Daily Deity Darshan).");
      return;
    }
    if (!waUrl.trim()) {
      alert("Please enter the WhatsApp Group or Channel link.");
      return;
    }
    setWaSaving(true);
    const wasEditing = Boolean(editingWhatsappId);
    const savedTitle = waTitle.trim();
    try {
      const updated = await saveWhatsappCard({
        id: editingWhatsappId || `wa-${Date.now()}`,
        title: savedTitle,
        description: waDescription.trim() || "Join our official WhatsApp group to receive daily temple Deity Darshan & sacred announcements.",
        image: waImage.trim() || "/images/deities/rv2.jpg",
        whatsappUrl: waUrl.trim(),
        buttonText: waButtonText.trim() || "Join",
        badgeText: waBadgeText.trim() || "Daily Darshan • WhatsApp",
        active: true,
      });
      setWhatsappCardsList(updated);
      resetWhatsappForm();
      setWaStatusMsg(
        wasEditing
          ? `Updated WhatsApp group "${savedTitle}".`
          : `Published new WhatsApp group "${savedTitle}".`
      );
    } finally {
      setWaSaving(false);
    }
  };

  const handleOpenEditWhatsappCard = (card: WhatsappCommunityCard) => {
    setWaStatusMsg(null);
    setEditingWhatsappId(card.id);
    setWaTitle(card.title || "");
    setWaDescription(card.description || "");
    setWaImage(card.image || "/images/deities/rv2.jpg");
    setWaUrl(card.whatsappUrl || "");
    setWaButtonText(card.buttonText || "Join");
    setWaBadgeText(card.badgeText || "Daily Darshan • WhatsApp");
    setTimeout(() => {
      waFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const handleDeleteWhatsappCard = async (cardId: string) => {
    if (!confirm("Are you sure you want to delete this WhatsApp Group / Daily Darshan card?")) return;
    setWaStatusMsg(null);
    const updated = await deleteWhatsappCard(cardId);
    setWhatsappCardsList(updated);
    if (editingWhatsappId === cardId) {
      resetWhatsappForm();
    }
    setWaStatusMsg("Deleted WhatsApp group card.");
  };

  const handleDeleteOngoingCourse = async (courseId: string) => {
    if (!confirm("Are you sure you want to delete this ongoing course?")) return;
    const updated = ongoingCoursesList.filter(c => c.id !== courseId);
    setOngoingCoursesList(updated);
    localStorage.setItem("sr_ongoing_classes", JSON.stringify(updated));
    try {
      await deleteDoc(doc(db, "classes", courseId));
    } catch (e) {}
    broadcastCatalogChange("classes", "delete", courseId);
  };

  // --- QUIZZES & AUDIO HANDLERS (Requirement 2) ---
  const handleParseCsv = (rawText: string) => {
    setCsvRawText(rawText);
    setParseError(null);
    setUploadSuccess(false);

    if (!rawText.trim()) {
      setParsedQuestions([]);
      return;
    }

    try {
      const result = parseCSVToQuestions(rawText);
      if (result.error) {
        setParseError(result.error);
      } else {
        setParsedQuestions(result.questions);
      }
    } catch (err: any) {
      setParseError(err.message || "Failed to parse CSV format.");
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      handleParseCsv(content);
    };
    reader.readAsText(file);
  };

  const handlePublishQuiz = async () => {
    if (parsedQuestions.length === 0) return;
    setUploading(true);

    // Strip any undefined fields recursively so Firestore addDoc never rejects the document
    const sanitizedQuestions = JSON.parse(JSON.stringify(parsedQuestions));
    const [safeBg, safeCorrect, safeWrong] = await Promise.all([
      toFirestoreSafeAudioRef(bgMusicUrl || "/audio/bg-music.mp3", "bg", bgTracks),
      toFirestoreSafeAudioRef(correctSoundUrl || "/audio/correct.mp3", "correct", correctSounds),
      toFirestoreSafeAudioRef(wrongSoundUrl || "/audio/wrong.mp3", "wrong", wrongSounds),
    ]);

    const quizData = JSON.parse(
      JSON.stringify({
        title: { en: quizTitleEn, hi: quizTitleHi },
        category: category || "Bhagavad-gita",
        timerSeconds: Number(timerSeconds) || 10,
        bgMusicUrl: safeBg || "/audio/bg-music.mp3",
        bgMusicVolume: Number(bgMusicVolume) ?? 0.35,
        correctSoundUrl: safeCorrect || "/audio/correct.mp3",
        wrongSoundUrl: safeWrong || "/audio/wrong.mp3",
        questionCount: sanitizedQuestions.length,
        totalMarks: sanitizedQuestions.reduce((a: number, b: any) => a + (b.points || 10), 0),
        questions: sanitizedQuestions,
        isPublished: true,
        createdAt: new Date().toISOString(),
      })
    );

    try {
      const docRef = await addDoc(collection(db, "quizzes"), quizData);
      const newQuiz = { id: docRef.id, ...quizData };
      const updated = [newQuiz, ...customQuizzes];
      setCustomQuizzes(updated);
      localStorage.setItem("sr_custom_quizzes", JSON.stringify(updated));
      setUploadSuccess(true);
      broadcastCatalogChange("quizzes", "save", docRef.id);
    } catch (error) {
      console.error("Failed to publish quiz to Firestore:", error);
      const mockId = `quiz-${Date.now()}`;
      const newQuiz = { id: mockId, ...quizData };
      const updated = [newQuiz, ...customQuizzes];
      setCustomQuizzes(updated);
      localStorage.setItem("sr_custom_quizzes", JSON.stringify(updated));
      setUploadSuccess(true);
      broadcastCatalogChange("quizzes", "save", mockId);
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteQuiz = async (quizId: string) => {
    if (!confirm("Are you sure you want to delete this quiz?")) return;
    
    // Find quiz in local state to retrieve any secondary IDs
    const targetQuiz = customQuizzes.find((q) => q.id === quizId);

    // 1. Delete from Firestore
    try {
      await deleteDoc(doc(db, "quizzes", quizId));
      if (targetQuiz && (targetQuiz as any)._id && (targetQuiz as any)._id !== quizId) {
        await deleteDoc(doc(db, "quizzes", (targetQuiz as any)._id));
      }
    } catch (e) {
      console.warn("Firestore delete notice:", e);
    }

    // 2. Record in permanent deleted blacklist and sync across devices
    await markQuizDeleted(quizId);
    if (targetQuiz?.id) await markQuizDeleted(targetQuiz.id);
    if ((targetQuiz as any)?._id) await markQuizDeleted((targetQuiz as any)._id);

    // 3. Filter custom quizzes and save
    const updated = customQuizzes.filter((q) => q.id !== quizId && (q as any)._id !== quizId);
    setCustomQuizzes(updated);
    localStorage.setItem("sr_custom_quizzes", JSON.stringify(updated));
    if (activeManagingQuiz?.id === quizId) {
      setActiveManagingQuiz(null);
    }
  };

  // --- QUESTION-LEVEL MANAGEMENT HANDLERS (Requirement 1: Add, edit, delete individual questions in quiz) ---
  const handleOpenManageQuestions = (quiz: any) => {
    setActiveManagingQuiz(quiz);
    setBulkQuizImageTag(
      quiz.defaultQuestionImage || quiz.questions?.[0]?.imageUrl || quiz.image || "krishna"
    );
    setBulkImageNotice(null);
    setEditingQuestionIndex(null);
    setIsAddingNewQuestion(false);
  };

  const applyImageToAllQuestionsInQuiz = async (imageTagOrUrl: string) => {
    if (!activeManagingQuiz) return;
    const targetVal = imageTagOrUrl.trim();
    if (!targetVal) return;

    const existingQuestions = Array.isArray(activeManagingQuiz.questions)
      ? activeManagingQuiz.questions
      : [];
    const updatedQuestions = existingQuestions.map((q: any) => ({
      ...q,
      imageUrl: targetVal,
    }));

    const updatedQuiz = {
      ...activeManagingQuiz,
      defaultQuestionImage: targetVal,
      questions: updatedQuestions,
    };

    const updatedQuizzes = customQuizzes.map((q) =>
      q.id === activeManagingQuiz.id ? updatedQuiz : q
    );
    setCustomQuizzes(updatedQuizzes);
    try {
      localStorage.setItem("sr_custom_quizzes", JSON.stringify(updatedQuizzes));
    } catch (e) {}
    setActiveManagingQuiz(updatedQuiz);
    setBulkQuizImageTag(targetVal);

    if (editingQuestionIndex !== null || isAddingNewQuestion) {
      setQuestionFormData((prev) => ({ ...prev, imageUrl: targetVal }));
    }

    try {
      await setDoc(doc(db, "quizzes", updatedQuiz.id), updatedQuiz, { merge: true });
    } catch (e) {
      console.warn("Could not save bulk question image to Firestore:", e);
    }
    broadcastCatalogChange("quizzes", "save", updatedQuiz.id);
    setBulkImageNotice(
      `Applied to all ${updatedQuestions.length} question(s)! You can still edit any individual question below to give it a custom image.`
    );
  };

  const handleBulkUploadQuizImage = async (file: File) => {
    if (!file || !activeManagingQuiz) return;
    setBulkImageUploading(true);
    setBulkImageNotice(null);
    try {
      const dataUrl = await scaleAndOptimizeImageFile(file, 800, 500);
      const rawBase = file.name.replace(/\.[^/.]+$/, "").toLowerCase().replace(/[^a-z0-9_-]/g, "-");
      const tag = rawBase || `quiz-img-${Date.now()}`;
      const asset: ImageAsset = {
        id: `img-${Date.now()}`,
        name: tag,
        title: file.name,
        url: dataUrl,
        category: "Philosophy",
        targetType: "question",
      };
      const updatedLib = await saveImageToLibrary(asset, imageAssets);
      setImageAssets(updatedLib);
      await applyImageToAllQuestionsInQuiz(tag);
    } catch (e) {
      console.error("Could not upload quiz-wide image:", e);
      setBulkImageNotice("Failed to upload image. Please try again.");
    } finally {
      setBulkImageUploading(false);
    }
  };

  const handleOpenEditQuestion = (index: number) => {
    if (!activeManagingQuiz || !activeManagingQuiz.questions) return;
    const q = activeManagingQuiz.questions[index];
    setQuestionFormData({
      id: q.id || index + 1,
      question: {
        en: q.question?.en || "",
        hi: q.question?.hi || ""
      },
      options: {
        A: { en: q.options?.A?.en || "", hi: q.options?.A?.hi || "" },
        B: { en: q.options?.B?.en || "", hi: q.options?.B?.hi || "" },
        C: { en: q.options?.C?.en || "", hi: q.options?.C?.hi || "" },
        D: { en: q.options?.D?.en || "", hi: q.options?.D?.hi || "" }
      },
      correctAnswer: q.correctAnswer || "A",
      explanation: {
        en: q.explanation?.en || "",
        hi: q.explanation?.hi || ""
      },
      points: q.points || 10,
      imageUrl: q.imageUrl || "https://www.iskconpune.com/wp-content/uploads/2026/06/1-1024x683.png"
    });
    setEditingQuestionIndex(index);
    setIsAddingNewQuestion(false);
  };

  const handleOpenAddNewQuestion = () => {
    if (!activeManagingQuiz) return;
    const nextId = (activeManagingQuiz.questions?.length || 0) + 1;
    setQuestionFormData({
      id: nextId,
      question: { en: "", hi: "" },
      options: {
        A: { en: "", hi: "" },
        B: { en: "", hi: "" },
        C: { en: "", hi: "" },
        D: { en: "", hi: "" }
      },
      correctAnswer: "A",
      explanation: { en: "", hi: "" },
      points: 10,
      imageUrl:
        activeManagingQuiz.defaultQuestionImage ||
        activeManagingQuiz.questions?.[0]?.imageUrl ||
        "https://www.iskconpune.com/wp-content/uploads/2026/06/1-1024x683.png"
    });
    setEditingQuestionIndex(null);
    setIsAddingNewQuestion(true);
  };

  const handleSaveQuestion = async () => {
    if (!activeManagingQuiz) return;
    let questionsList = [...(activeManagingQuiz.questions || [])];

    if (isAddingNewQuestion) {
      questionsList.push(questionFormData);
    } else if (editingQuestionIndex !== null) {
      questionsList[editingQuestionIndex] = questionFormData;
    }

    const updatedQuiz = {
      ...activeManagingQuiz,
      questionCount: questionsList.length,
      totalMarks: questionsList.reduce((acc: number, curr: any) => acc + (Number(curr.points) || 10), 0),
      questions: questionsList
    };

    const updatedQuizzes = customQuizzes.map((q) => q.id === activeManagingQuiz.id ? updatedQuiz : q);
    setCustomQuizzes(updatedQuizzes);
    localStorage.setItem("sr_custom_quizzes", JSON.stringify(updatedQuizzes));
    setActiveManagingQuiz(updatedQuiz);

    try {
      await setDoc(doc(db, "quizzes", updatedQuiz.id), updatedQuiz);
    } catch (e) {
      console.warn("Could not save updated quiz to Firestore:", e);
    }

    setEditingQuestionIndex(null);
    setIsAddingNewQuestion(false);
  };

  const handleDeleteQuestion = async (index: number) => {
    if (!activeManagingQuiz) return;
    if (!confirm(`Are you sure you want to delete Question #${index + 1}?`)) return;

    const questionsList = activeManagingQuiz.questions.filter((_: any, idx: number) => idx !== index);
    const updatedQuiz = {
      ...activeManagingQuiz,
      questionCount: questionsList.length,
      totalMarks: questionsList.reduce((acc: number, curr: any) => acc + (Number(curr.points) || 10), 0),
      questions: questionsList
    };

    const updatedQuizzes = customQuizzes.map((q) => q.id === activeManagingQuiz.id ? updatedQuiz : q);
    setCustomQuizzes(updatedQuizzes);
    localStorage.setItem("sr_custom_quizzes", JSON.stringify(updatedQuizzes));
    setActiveManagingQuiz(updatedQuiz);

    try {
      await setDoc(doc(db, "quizzes", updatedQuiz.id), updatedQuiz);
    } catch (e) {
      console.warn("Could not delete question from Firestore:", e);
    }
  };

  // Open & Save Audio Settings for existing quiz
  const handleOpenEditQuizAudio = (quiz: any) => {
    setEditingQuizAudio(quiz);
    setEditBgMusicUrl(quiz.bgMusicUrl || "/audio/bg-music.mp3");
    setEditCorrectSoundUrl(quiz.correctSoundUrl || "/audio/correct.mp3");
    setEditWrongSoundUrl(quiz.wrongSoundUrl || "/audio/wrong.mp3");
    setEditBgMusicVolume(quiz.bgMusicVolume !== undefined ? Number(quiz.bgMusicVolume) : 0.35);
    Promise.all([
      resolveAudioUrlAsync(quiz.bgMusicUrl),
      resolveAudioUrlAsync(quiz.correctSoundUrl),
      resolveAudioUrlAsync(quiz.wrongSoundUrl),
    ]).then(([bg, corr, wrg]) => {
      if (bg) setEditBgMusicUrl(bg);
      if (corr) setEditCorrectSoundUrl(corr);
      if (wrg) setEditWrongSoundUrl(wrg);
    });
  };

  const handleSaveQuizAudio = async () => {
    if (!editingQuizAudio) return;
    const [safeBg, safeCorrect, safeWrong] = await Promise.all([
      toFirestoreSafeAudioRef(editBgMusicUrl, "bg", bgTracks),
      toFirestoreSafeAudioRef(editCorrectSoundUrl, "correct", correctSounds),
      toFirestoreSafeAudioRef(editWrongSoundUrl, "wrong", wrongSounds),
    ]);
    const updated = customQuizzes.map((q) => {
      if (q.id === editingQuizAudio.id) {
        return {
          ...q,
          bgMusicUrl: safeBg,
          correctSoundUrl: safeCorrect,
          wrongSoundUrl: safeWrong,
          bgMusicVolume: editBgMusicVolume,
        };
      }
      return q;
    });

    setCustomQuizzes(updated);
    try {
      localStorage.setItem("sr_custom_quizzes", JSON.stringify(updated));
    } catch (e) {}

    try {
      await setDoc(doc(db, "quizzes", editingQuizAudio.id), {
        bgMusicUrl: safeBg,
        correctSoundUrl: safeCorrect,
        wrongSoundUrl: safeWrong,
        bgMusicVolume: editBgMusicVolume,
      }, { merge: true });
    } catch (e) {}
    broadcastCatalogChange("quizzes", "save", editingQuizAudio.id);
    setEditingQuizAudio(null);
  };

  const handleDeleteRegistration = async (regId: string) => {
    if (!confirm("Are you sure you want to delete this registration?")) return;
    try {
      await deleteDoc(doc(db, "classRegistrations", regId));
    } catch (e) {
      console.warn("Could not delete registration from Firestore:", e);
    }
    const updated = registrations.filter((r) => r.id !== regId);
    setRegistrations(updated);
    localStorage.setItem("sr_class_registrations", JSON.stringify(updated));
  };

  const handleDeleteInquiry = async (inqId: string) => {
    if (!confirm("Are you sure you want to delete this inquiry?")) return;
    try {
      await deleteDoc(doc(db, "inquiries", inqId));
    } catch (e) {}
    setInquiries((prev) => prev.filter((i) => i.id !== inqId));
  };

  // --- QUIZ ATTENDEES EDIT & DELETE HANDLERS ---
  const handleOpenEditAttendee = (att: any) => {
    setEditingAttendee(att);
    setEditAttendeeName(att.name || "");
    setEditAttendeeMobile(att.mobile || att.phone || "");
    setEditAttendeeQuizTitle(att.quizTitle || "");
    setEditAttendeeScore(att.score || 0);
  };

  const handleSaveEditAttendee = async () => {
    if (!editingAttendee) return;
    const totalM = editingAttendee.totalMarks || 50;
    const safeScore = Math.min(totalM, Math.max(0, Number(editAttendeeScore)));
    const safePct = totalM > 0 ? Math.min(100, Math.round((safeScore / totalM) * 100)) : 0;

    const updated = {
      ...editingAttendee,
      name: editAttendeeName.trim(),
      mobile: editAttendeeMobile.trim(),
      phone: editAttendeeMobile.trim(),
      quizTitle: editAttendeeQuizTitle.trim(),
      score: safeScore,
      percentage: safePct,
    };

    try {
      await updateDoc(doc(db, "quiz_attendees", editingAttendee.id), {
        name: updated.name,
        mobile: updated.mobile,
        phone: updated.phone,
        quizTitle: updated.quizTitle,
        score: updated.score,
        percentage: updated.percentage,
      });
    } catch (e) {
      console.warn("Error updating attendee in Firestore:", e);
    }

    setQuizAttendees((prev) => prev.map((a) => (a.id === editingAttendee.id ? updated : a)));
    if (typeof window !== "undefined") {
      const existing: any[] = JSON.parse(localStorage.getItem("sr_quiz_attendees") || "[]");
      const updatedList = existing.map((a) => (a.id === editingAttendee.id ? updated : a));
      localStorage.setItem("sr_quiz_attendees", JSON.stringify(updatedList));
    }
    setEditingAttendee(null);
  };

  const handleDeleteAttendee = async (attId: string) => {
    if (!confirm("Are you sure you want to delete this quiz attendee? This cannot be undone.")) return;
    try {
      await deleteDoc(doc(db, "quiz_attendees", attId));
    } catch (e) {
      console.warn("Error deleting attendee from Firestore:", e);
    }

    setQuizAttendees((prev) => prev.filter((a) => a.id !== attId));
    setSelectedAttendeeIds((prev) => prev.filter((id) => id !== attId));
    if (typeof window !== "undefined") {
      const existing: any[] = JSON.parse(localStorage.getItem("sr_quiz_attendees") || "[]");
      const updatedList = existing.filter((a) => a.id !== attId);
      localStorage.setItem("sr_quiz_attendees", JSON.stringify(updatedList));
    }
  };

  const toggleAttendeeSelection = (attId: string) => {
    if (!attId) return;
    setSelectedAttendeeIds((prev) =>
      prev.includes(attId) ? prev.filter((id) => id !== attId) : [...prev, attId]
    );
  };

  const toggleSelectAllFilteredAttendees = () => {
    const filteredIds = filteredAttendees.map((a) => a.id).filter(Boolean);
    if (filteredIds.length === 0) return;
    const allSelected = filteredIds.every((id) => selectedAttendeeIds.includes(id));
    if (allSelected) {
      setSelectedAttendeeIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedAttendeeIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const bulkDeleteAttendees = async (idsToDelete: string[], confirmMsg: string, clearAll = false) => {
    if (clearAll && quizAttendees.length === 0) return;
    if (!clearAll && idsToDelete.length === 0) return;
    if (!confirm(confirmMsg)) return;

    setIsDeletingAttendees(true);
    try {
      // If clearing all, also fetch all Firestore doc IDs in case more exist beyond live query limit
      let targetIds = idsToDelete.filter(Boolean);
      if (clearAll) {
        try {
          const allSnap = await getDocs(collection(db, "quiz_attendees"));
          const snapIds = allSnap.docs.map((d) => d.id);
          targetIds = Array.from(new Set([...targetIds, ...snapIds]));
        } catch (err) {
          console.warn("Error listing all quiz_attendees docs:", err);
        }
      }

      // Delete in Firestore batches of up to 400
      for (let i = 0; i < targetIds.length; i += 400) {
        const chunk = targetIds.slice(i, i + 400);
        try {
          const batch = writeBatch(db);
          chunk.forEach((id) => batch.delete(doc(db, "quiz_attendees", id)));
          await batch.commit();
        } catch (batchErr) {
          console.warn("Batch delete fallback to single deleteDoc:", batchErr);
          await Promise.allSettled(chunk.map((id) => deleteDoc(doc(db, "quiz_attendees", id))));
        }
      }

      const deletedSet = new Set(targetIds);
      if (clearAll) {
        setQuizAttendees([]);
        setSelectedAttendeeIds([]);
        if (typeof window !== "undefined") {
          localStorage.setItem("sr_quiz_attendees", JSON.stringify([]));
        }
      } else {
        setQuizAttendees((prev) => prev.filter((a) => !deletedSet.has(a.id)));
        setSelectedAttendeeIds((prev) => prev.filter((id) => !deletedSet.has(id)));
        if (typeof window !== "undefined") {
          const existing: any[] = JSON.parse(localStorage.getItem("sr_quiz_attendees") || "[]");
          const updatedList = existing.filter((a) => !deletedSet.has(a.id));
          localStorage.setItem("sr_quiz_attendees", JSON.stringify(updatedList));
        }
      }
    } finally {
      setIsDeletingAttendees(false);
    }
  };

  const handleDeleteSelectedAttendees = () => {
    const count = selectedAttendeeIds.length;
    if (count === 0) return;
    bulkDeleteAttendees(
      selectedAttendeeIds,
      `Are you sure you want to delete the ${count} selected quiz attendee${count === 1 ? "" : "s"}? This cannot be undone.`,
      false
    );
  };

  const handleDeleteAllAttendees = () => {
    const count = quizAttendees.length;
    if (count === 0) return;
    bulkDeleteAttendees(
      quizAttendees.map((a) => a.id).filter(Boolean),
      `Are you sure you want to DELETE ALL ${count} quiz attendees' details? This cannot be undone.`,
      true
    );
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#F6EFE3] flex items-center justify-center p-4">
        <div className="flex items-center gap-3 text-amber-900 font-bold">
          <Loader2 className="w-6 h-6 animate-spin text-amber-600" />
          <span>Verifying Administrator Session...</span>
        </div>
      </div>
    );
  }

  // Sidebar Vertical Navigation Tabs
  const sidebarNavItems = [
    { id: "overview", label: "Console Overview", icon: BarChart3, count: null },
    { id: "courses", label: "Manage Course LMS", icon: GraduationCap, count: lmsCoursesList.length },
    { id: "lms-approvals", label: "LMS Approvals", icon: ShieldCheck, count: lmsEnrollments.filter((e) => e.status === "pending").length },
    { id: "ongoing-courses", label: "Courses & Live Classes", icon: BookOpen, count: ongoingCoursesList.length },
    { id: "quizzes", label: "Quizzes & Audio", icon: Award, count: customQuizzes.length },
    { id: "media-library", label: "🎵 Media & Asset Library", icon: Music, count: bgTracks.length + correctSounds.length + wrongSounds.length + imageAssets.length },
    { id: "whatsapp-cards", label: "💬 Daily Darshan / WhatsApp", icon: MessageCircle, count: whatsappCardsList.length },
    { id: "classes", label: "Seeker Registrations", icon: Calendar, count: registrations.length },
    { id: "inquiries", label: "Contact Enquiries", icon: Mail, count: inquiries.length },
    { id: "quiz-attendees", label: "Quiz Attended", icon: UserCheck, count: quizAttendees.length },
  ] as const;

  return (
    <div className="min-h-screen bg-[#F6EFE3] flex flex-col lg:flex-row text-gray-900">
      
      {/* =========================================================================
          LEFT VERTICAL SIDEBAR MENU (Requirement 5)
          ========================================================================= */}
      <aside className="w-full lg:w-72 bg-[#FFFDF8] border-r border-amber-200/90 shrink-0 lg:min-h-screen flex flex-col justify-between shadow-sm z-30">
        
        {/* Top Brand Section */}
        <div>
          <div className="p-5 border-b border-amber-200/80 flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2.5 group">
              <div className="relative w-10 h-10 shrink-0">
                <Image src="/images/logo.png" alt="SelfRealization" fill className="object-contain" priority />
              </div>
              <div>
                <span className="text-base font-black text-gray-900 tracking-tight block">
                  Self<span className="text-amber-600">Realization</span>
                </span>
                <span className="text-[10px] text-amber-800 font-bold uppercase tracking-wider block">
                  Admin Console
                </span>
              </div>
            </Link>

            {/* Mobile Toggle Button */}
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
              className="lg:hidden p-2 rounded-xl text-gray-700 hover:bg-amber-100/60"
            >
              {mobileSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>

          {/* Admin User Chip */}
          <div className="px-5 py-3 bg-amber-50/70 border-b border-amber-200/60 flex items-center justify-between">
            <div className="truncate text-xs">
              <span className="text-gray-500 font-medium block text-[10px]">Logged in as:</span>
              <span className="font-bold text-amber-950 truncate block">{adminEmail}</span>
            </div>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-4 ring-emerald-100 shrink-0" title="Active" />
          </div>

          {/* PURE VERTICAL MENU NAVIGATION (Requirement 5) */}
          <nav className={`p-4 space-y-1.5 ${mobileSidebarOpen ? "block" : "hidden lg:block"}`}>
            {sidebarNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    handleSelectTab(item.id as any);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-3 rounded-2xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                    isActive
                      ? "bg-amber-600 text-white shadow-md shadow-amber-900/15"
                      : "text-gray-700 hover:text-amber-900 hover:bg-amber-100/60"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`w-4 h-4 ${isActive ? "text-white" : "text-amber-700"}`} />
                    <span>{item.label}</span>
                  </div>
                  {item.count !== null && (
                    <span className={`text-[11px] px-2 py-0.5 rounded-full font-black ${
                      isActive ? "bg-white/25 text-white" : "bg-amber-100 text-amber-900"
                    }`}>
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Sidebar Action Buttons */}
        <div className={`p-4 border-t border-amber-200/80 space-y-2 bg-[#FFFDF8] ${mobileSidebarOpen ? "block" : "hidden lg:block"}`}>
          <Link
            href="/"
            target="_blank"
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 transition-all"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>View Live Website</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-all cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* =========================================================================
          RIGHT CONTENT PANE
          ========================================================================= */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
        <div className="max-w-6xl mx-auto space-y-6">

          {/* Top Status Header */}
          <div className="flex items-center justify-between pb-4 border-b border-amber-200/70">
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-gray-900 capitalize flex items-center gap-2">
                {activeTab === "overview" && "📊 Console Overview"}
                {activeTab === "courses" && "🎓 Manage Course LMS"}
                {activeTab === "lms-approvals" && "✅ LMS Student Approvals"}
                {activeTab === "ongoing-courses" && "📅 Manage Ongoing Courses & Live Classes"}
                {activeTab === "quizzes" && "🏆 Vedic Quizzes & Audio Settings"}
                {activeTab === "media-library" && "🎵 Central Media & Devotional Asset Library"}
                {activeTab === "whatsapp-cards" && "💬 Daily Darshan & WhatsApp Community Cards"}
                {activeTab === "classes" && "📋 Seeker Registrations"}
                {activeTab === "inquiries" && "✉️ Contact Enquiries"}
                {activeTab === "quiz-attendees" && "🎯 Quiz Attendees & Analytics"}
              </h1>
              <p className="text-xs text-amber-800 font-medium mt-0.5">
                SelfRealization Central Administrative Console
              </p>
            </div>

            <button
              type="button"
              onClick={fetchDashboardData}
              disabled={loadingData}
              className="px-3.5 py-2 rounded-xl bg-amber-100/70 hover:bg-amber-200/70 text-amber-950 font-bold text-xs flex items-center gap-1.5 border border-amber-300 transition-all cursor-pointer shadow-xs"
            >
              {loadingData ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "↻"}
              <span>{loadingData ? "Syncing..." : "Sync Cloud"}</span>
            </button>
          </div>

          {/* =========================================================================
              TAB 1: CONSOLE OVERVIEW (STRICTLY 4 STATS - Requirement 3)
              ========================================================================= */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                
                {/* 1. Total Course Details */}
                <div 
                  onClick={() => handleSelectTab("courses")}
                  className="bg-white p-5 rounded-3xl border border-amber-200/90 shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-500">Total Course Details</p>
                    <p className="text-3xl font-black text-gray-900 mt-1">{lmsCoursesList.length + ongoingCoursesList.length}</p>
                    <p className="text-[11px] text-amber-800 font-semibold mt-1">
                      {lmsCoursesList.length} LMS • {ongoingCoursesList.length} Ongoing
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center">
                    <GraduationCap className="w-6 h-6" />
                  </div>
                </div>

                {/* 2. Live Quizzes */}
                <div 
                  onClick={() => handleSelectTab("quizzes")}
                  className="bg-white p-5 rounded-3xl border border-amber-200/90 shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-500">Live Quizzes</p>
                    <p className="text-3xl font-black text-gray-900 mt-1">{customQuizzes.length}</p>
                    <p className="text-[11px] text-amber-800 font-semibold mt-1">
                      {customQuizzes.length === 0 ? "0 Active Quizzes" : `${customQuizzes.length} Active Quizzes`}
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center">
                    <Award className="w-6 h-6" />
                  </div>
                </div>

                {/* 3. Registrations */}
                <div 
                  onClick={() => handleSelectTab("classes")}
                  className="bg-white p-5 rounded-3xl border border-amber-200/90 shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-500">Registration</p>
                    <p className="text-3xl font-black text-emerald-600 mt-1">{registrations.length}</p>
                    <p className="text-[11px] text-emerald-800 font-semibold mt-1">Enrolled Seekers</p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                    <Users className="w-6 h-6" />
                  </div>
                </div>

                {/* 4. Inquiries Received Details */}
                <div 
                  onClick={() => handleSelectTab("inquiries")}
                  className="bg-white p-5 rounded-3xl border border-amber-200/90 shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-500">Inquiries Received</p>
                    <p className="text-3xl font-black text-blue-600 mt-1">{inquiries.length}</p>
                    <p className="text-[11px] text-blue-800 font-semibold mt-1">Direct Contacts</p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center">
                    <Mail className="w-6 h-6" />
                  </div>
                </div>

                {/* 5. Quiz Attended Details */}
                <div 
                  onClick={() => handleSelectTab("quiz-attendees")}
                  className="bg-white p-5 rounded-3xl border border-amber-200/90 shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-500">Quiz Attended</p>
                    <p className="text-3xl font-black text-purple-600 mt-1">{quizAttendees.length}</p>
                    <p className="text-[11px] text-purple-800 font-semibold mt-1">
                      {attendeeMetrics.today} today • {attendeeMetrics.week} this week
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-600 flex items-center justify-center">
                    <UserCheck className="w-6 h-6" />
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* =========================================================================
              TAB 2: MANAGE COURSE LMS (VIDEO SYLLABUS COURSES)
              ========================================================================= */}
          {activeTab === "courses" && (
            <div className="space-y-6">
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-amber-200 shadow-sm space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100">
                  <div>
                    <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                      <GraduationCap className="w-5 h-5 text-orange-600" />
                      <span>Self-Paced E-Learning LMS Courses ({selectedAdminLmsLang})</span>
                    </h2>
                    <p className="text-xs text-gray-500">
                      Select a language tab below to manage courses and single-language quizzes for that language.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenAddLms}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 shadow-sm flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add {selectedAdminLmsLang} Course</span>
                  </button>
                </div>

                {/* Horizontal Language Tabs + Add Language */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-amber-50/60 border border-amber-200/80">
                  <div className="flex flex-wrap items-center gap-2">
                    {lmsLanguages.map((langName) => {
                      const count = lmsCoursesList.filter(
                        (c) => (c.courseLanguage || "English").toLowerCase() === langName.toLowerCase()
                      ).length;
                      const isActiveLang = selectedAdminLmsLang.toLowerCase() === langName.toLowerCase();
                      const isCustom = !DEFAULT_LMS_LANGUAGES.includes(langName);
                      return (
                        <div key={langName} className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedAdminLmsLang(langName)}
                            className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 border ${
                              isActiveLang
                                ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                                : "bg-white text-gray-700 border-amber-200 hover:bg-amber-100/60"
                            }`}
                          >
                            <span>{langName}</span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                                isActiveLang ? "bg-white/20 text-white" : "bg-amber-100 text-amber-900"
                              }`}
                            >
                              {count}
                            </span>
                          </button>
                          {isCustom && (
                            <button
                              type="button"
                              onClick={() => handleRemoveLmsLanguage(langName)}
                              className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
                              title={`Remove ${langName}`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Add Custom Language Input */}
                  <div className="flex flex-col items-end gap-1">
                    <div className="flex items-center gap-1.5">
                      <input
                        ref={newLmsLangInputRef}
                        type="text"
                        value={newLmsLangInput}
                        onChange={(e) => setNewLmsLangInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddLmsLanguage();
                          }
                        }}
                        placeholder="Add language (e.g. Marathi)"
                        className="px-3 py-1.5 rounded-xl border border-amber-300 focus:border-emerald-500 outline-none text-xs bg-white w-44"
                      />
                      <button
                        type="button"
                        onClick={handleAddLmsLanguage}
                        className="px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-bold cursor-pointer shrink-0 transition-colors"
                      >
                        + Add Language
                      </button>
                    </div>
                    {lmsLangFeedback && (
                      <span className="text-[11px] font-bold text-emerald-700 px-1">
                        {lmsLangFeedback}
                      </span>
                    )}
                  </div>
                </div>

                {(() => {
                  const filteredLmsCourses = lmsCoursesList.filter(
                    (c) => (c.courseLanguage || "English").toLowerCase() === selectedAdminLmsLang.toLowerCase()
                  );
                  if (filteredLmsCourses.length === 0) {
                    return (
                      <div className="p-8 rounded-2xl bg-amber-50/40 border border-dashed border-amber-300 text-center space-y-2">
                        <p className="text-sm font-bold text-gray-700">
                          No {selectedAdminLmsLang} LMS courses added yet.
                        </p>
                        <p className="text-xs text-gray-500">
                          Click &quot;+ Add {selectedAdminLmsLang} Course&quot; above to upload a course and {selectedAdminLmsLang} session quizzes.
                        </p>
                      </div>
                    );
                  }
                  return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredLmsCourses.map((course) => {
                    const resolvedThumb =
                      resolveImageUrlByTag(course.thumbnail || course.image) ||
                      course.thumbnail ||
                      course.image ||
                      "https://www.iskconpune.com/wp-content/uploads/2026/06/1-1024x683.png";
                    const displayTitle =
                      (course.courseLanguage || "").toLowerCase() === "hindi"
                        ? course.title?.hi || course.title?.en
                        : course.title?.en || course.title?.hi;
                    const displayDesc =
                      (course.courseLanguage || "").toLowerCase() === "hindi"
                        ? course.desc?.hi || course.desc?.en
                        : course.desc?.en || course.desc?.hi;
                    return (
                    <div key={course.id} className="rounded-2xl border border-amber-200/80 bg-stone-50/60 overflow-hidden flex flex-col justify-between shadow-xs">
                      <div>
                        <div className="relative w-full h-40 bg-slate-900 overflow-hidden">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={resolvedThumb}
                            alt={displayTitle || "LMS Course Thumbnail"}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />
                          <span className="absolute top-2.5 left-2.5 text-[10px] font-black uppercase tracking-wider text-amber-200 bg-black/65 px-2 py-0.5 rounded-md border border-amber-400/30">
                            {course.courseLanguage || "English"} • {course.level || "Beginner"} • {course.duration || "4 Hours"}
                          </span>
                          <span className={`absolute top-2.5 right-2.5 text-[10px] font-black px-2 py-0.5 rounded-md ${course.isPaid ? "bg-amber-600 text-white" : "bg-emerald-600 text-white"}`}>
                            {course.isPaid ? (course.price || "Paid") : "Free Access"}
                          </span>
                        </div>
                        <div className="p-5 pb-3 space-y-2">
                          <h3 className="text-sm font-bold text-gray-900 leading-snug">{displayTitle}</h3>
                          <p className="text-xs text-gray-600 line-clamp-2">{displayDesc}</p>
                          <div className="text-[11px] text-gray-700 space-y-0.5 pt-1">
                            {course.instructor && <p><span className="font-bold">Speaker:</span> {course.instructor}</p>}
                            <p className="text-amber-900 font-semibold pt-0.5">
                              {course.modules?.length || 0} Curriculum Sessions • {course.lessons || "Self-Paced"}
                            </p>
                          </div>
                        </div>
                      </div>
                      <div className="px-5 pb-5 pt-2 flex items-center gap-2 border-t border-gray-200">
                        <button
                          type="button"
                          onClick={() => handleOpenEditLms(course)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold text-amber-800 bg-amber-100 hover:bg-amber-200 flex items-center gap-1 cursor-pointer"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLmsCourse(course.id)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  )})}
                </div>
                  );
                })()}
              </div>
            </div>
          )}

          {/* =========================================================================
              TAB 2B: LMS STUDENT ENROLLMENTS & APPROVALS
              ========================================================================= */}
          {activeTab === "lms-approvals" && (
            <div className="space-y-6">
              {lmsApprovalNotice && (
                <div className="bg-emerald-50 border-2 border-emerald-400 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
                  <div className="space-y-1">
                    <h3 className="text-sm font-black text-emerald-950 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Approved: {lmsApprovalNotice.name} for &quot;{lmsApprovalNotice.courseTitle}&quot;</span>
                    </h3>
                    <p className="text-xs text-emerald-800">
                      {lmsApprovalNotice.emailSent
                        ? `Confirmation email dispatched via Resend to ${lmsApprovalNotice.email}.`
                        : `Course access unlocked immediately on Student Login! You can also notify ${lmsApprovalNotice.name} directly via WhatsApp or Email:`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {lmsApprovalNotice.whatsapp && (
                      <a
                        href={`https://wa.me/91${lmsApprovalNotice.whatsapp.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(
                          `Hare Krishna ${lmsApprovalNotice.name}! Your LMS registration for "${lmsApprovalNotice.courseTitle}" is approved. Please log in at ${typeof window !== "undefined" ? window.location.origin : "https://selfrealization-platform.vercel.app"}/login with your email (${lmsApprovalNotice.email}) and password to begin your course.`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                      >
                        💬 Notify on WhatsApp
                      </a>
                    )}
                    <a
                      href={`mailto:${lmsApprovalNotice.email}?subject=${encodeURIComponent(`Approved: ${lmsApprovalNotice.courseTitle} - SelfRealization LMS`)}&body=${encodeURIComponent(
                        `Hare Krishna ${lmsApprovalNotice.name},\n\nYour LMS registration for "${lmsApprovalNotice.courseTitle}" has been approved! Log in at ${typeof window !== "undefined" ? window.location.origin : "https://selfrealization-platform.vercel.app"}/login using your registered email and password to start learning.\n\nHare Krishna!`
                      )}`}
                      className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs"
                    >
                      ✉️ Send Email Notice
                    </a>
                    <button
                      type="button"
                      onClick={() => setLmsApprovalNotice(null)}
                      className="p-1.5 rounded-lg text-gray-500 hover:bg-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-amber-200 shadow-sm space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-100">
                  <div>
                    <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-emerald-600" />
                      <span>LMS Student Registrations &amp; Course Approvals</span>
                    </h2>
                    <p className="text-xs text-gray-500">
                      Students cannot start an LMS course until you approve their individual registration here.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(["all", "pending", "approved", "rejected"] as const).map((st) => {
                      const cnt =
                        st === "all"
                          ? lmsEnrollments.length
                          : lmsEnrollments.filter((e) => e.status === st).length;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setLmsApprovalFilter(st)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize cursor-pointer border transition-all ${
                            lmsApprovalFilter === st
                              ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                              : "bg-stone-50 text-gray-700 border-gray-200 hover:bg-amber-50"
                          }`}
                        >
                          {st} ({cnt})
                        </button>
                      );
                    })}
                  </div>
                </div>

                {lmsEnrollments.filter((e) => lmsApprovalFilter === "all" || e.status === lmsApprovalFilter).length === 0 ? (
                  <p className="text-xs text-gray-500 italic p-5 bg-amber-50/50 rounded-2xl text-center">
                    No {lmsApprovalFilter === "all" ? "" : lmsApprovalFilter} LMS student registrations found.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {lmsEnrollments
                      .filter((e) => lmsApprovalFilter === "all" || e.status === lmsApprovalFilter)
                      .map((rec) => {
                        const cleanWa = (rec.whatsapp || "").replace(/\D/g, "");
                        return (
                          <div
                            key={rec.id}
                            className="p-5 rounded-2xl border border-amber-200/80 bg-gradient-to-br from-white to-amber-50/30 space-y-3 shadow-xs"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-amber-100">
                              <div className="space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-black text-base text-gray-900">{rec.name}</span>
                                  <span
                                    className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                                      rec.status === "approved"
                                        ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                        : rec.status === "rejected"
                                        ? "bg-rose-100 text-rose-800 border border-rose-300"
                                        : "bg-amber-100 text-amber-900 border border-amber-300 animate-pulse"
                                    }`}
                                  >
                                    {rec.status === "pending"
                                      ? "⏳ Pending Approval"
                                      : rec.status === "approved"
                                      ? "✅ Approved"
                                      : "❌ Rejected"}
                                  </span>
                                </div>
                                <p className="text-xs font-bold text-emerald-800">
                                  📚 Course: {rec.courseTitle}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                {rec.status !== "approved" && (
                                  <button
                                    type="button"
                                    onClick={() => handleApproveLMSEnrollment(rec)}
                                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1 cursor-pointer shadow-xs"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Approve</span>
                                  </button>
                                )}
                                {rec.status !== "rejected" && (
                                  <button
                                    type="button"
                                    onClick={() => handleRejectLMSEnrollment(rec)}
                                    className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold cursor-pointer"
                                  >
                                    {rec.status === "approved" ? "Revoke Access" : "Reject"}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLMSEnrollment(rec.id)}
                                  className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
                                  title="Delete Record"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs text-gray-700">
                              <p><strong>✉️ Email:</strong> {rec.email}</p>
                              <p>
                                <strong>📱 WhatsApp:</strong>{" "}
                                <a
                                  href={`https://wa.me/91${cleanWa.slice(-10)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-emerald-700 font-bold underline"
                                >
                                  {rec.whatsapp}
                                </a>
                              </p>
                              <p><strong>🎂 Age &amp; Gender:</strong> {rec.age} yrs • {rec.gender}</p>
                              <p><strong>💼 Occupation:</strong> {rec.occupation}</p>
                              <p><strong>📍 Staying:</strong> {rec.currentLocation}</p>
                              <p><strong>🏡 Native Place:</strong> {rec.nativePlace}</p>
                              <p className="text-gray-500">
                                <strong>⏰ Applied:</strong> {rec.createdAt ? new Date(rec.createdAt).toLocaleString("en-IN") : "N/A"}
                              </p>
                              {(rec.paymentUtr || rec.paymentAmount) && (
                                <p className="sm:col-span-2 lg:col-span-3 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 font-bold">
                                  💳 Paid {rec.paymentAmount || "Fee"} • UTR / Ref: <span className="font-mono">{rec.paymentUtr || "Pending"}</span>
                                </p>
                              )}
                            </div>

                            {rec.status === "approved" && (() => {
                              const prog = lmsProgressMap[makeEnrollmentDocId(rec.email, rec.courseId)];
                              const matchedCourse = lmsCoursesList.find((c) => c.id === rec.courseId);
                              const totalSessions = matchedCourse?.modules?.length || 1;
                              const watchedCount = prog?.completedSessionIds?.length || 0;
                              const passedCount = prog?.passedSessionIds?.length || 0;
                              const pct = Math.min(100, Math.round((passedCount / totalSessions) * 100));
                              return (
                                <div className="mt-2 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                                  <div className="flex flex-wrap items-center gap-3">
                                    <span className="font-bold text-emerald-950">
                                      📊 Live Attendance &amp; Progress:
                                    </span>
                                    <span className="px-2 py-0.5 rounded-md bg-white border border-emerald-200 font-bold text-slate-700">
                                      🎬 Videos Watched: {watchedCount}/{totalSessions}
                                    </span>
                                    <span className="px-2 py-0.5 rounded-md bg-white border border-emerald-200 font-bold text-emerald-800">
                                      ✅ Quizzes Passed (70%+): {passedCount}/{totalSessions} ({pct}%)
                                    </span>
                                  </div>
                                  {prog?.completedAt && (
                                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-black text-[10px]">
                                      🎓 Course Completed &amp; Certified
                                    </span>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* =========================================================================
              TAB 3: MANAGE ONGOING COURSES & LIVE CLASSES (Requirement 4)
              ========================================================================= */}
          {activeTab === "ongoing-courses" && (
            <div className="space-y-6">
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-amber-200 shadow-sm space-y-6">
                <div className="flex items-center justify-between pb-4 border-b border-gray-100">
                  <div>
                    <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                      <BookOpen className="w-5 h-5 text-amber-600" />
                      <span>Live Ongoing Courses & Weekly Classes</span>
                    </h2>
                    <p className="text-xs text-gray-500">Currently active sessions displayed on /live-classes and homepage</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenAddOngoing}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 shadow-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>+ Add Ongoing Course</span>
                  </button>
                </div>

                {/* Global PhonePe Business / UPI QR Payment Configuration Card */}
                <div className="p-4 sm:p-5 rounded-2xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-amber-50/50 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black text-emerald-950 flex items-center gap-2">
                        <QrCode className="w-4 h-4 text-emerald-600" />
                        <span>PhonePe Business / UPI QR Payment Setup (Paid Classes &amp; Paid LMS)</span>
                      </h3>
                      <p className="text-[11px] text-slate-600">
                        Upload your PhonePe Business QR code and enter your Business UPI ID so paid bookings (e.g. ₹500) let students scan QR or tap PhonePe/GPay directly on mobile.
                      </p>
                    </div>
                    {upiStatusMsg && (
                      <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-3 py-1 rounded-full shrink-0">
                        {upiStatusMsg}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                    <div className="space-y-3 md:col-span-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            PhonePe Business UPI ID (for Direct PhonePe/GPay Button)
                          </label>
                          <input
                            type="text"
                            value={upiId}
                            onChange={(e) => setUpiId(e.target.value)}
                            placeholder="e.g. Q123456789@ybl"
                            className="w-full px-3 py-2 rounded-xl border border-emerald-300 text-xs font-mono bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            Payee / Business Name
                          </label>
                          <input
                            type="text"
                            value={upiPayeeName}
                            onChange={(e) => setUpiPayeeName(e.target.value)}
                            placeholder="e.g. SelfRealization Outreach"
                            className="w-full px-3 py-2 rounded-xl border border-emerald-300 text-xs bg-white"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow-xs">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload PhonePe Business QR Image</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const reader = new FileReader();
                              reader.onload = () => {
                                const img = new window.Image();
                                img.onload = () => {
                                  const maxDim = 520;
                                  let w = img.width;
                                  let h = img.height;
                                  if (w > maxDim || h > maxDim) {
                                    const ratio = Math.min(maxDim / w, maxDim / h);
                                    w = Math.round(w * ratio);
                                    h = Math.round(h * ratio);
                                  }
                                  const canvas = document.createElement("canvas");
                                  canvas.width = w;
                                  canvas.height = h;
                                  const ctx = canvas.getContext("2d");
                                  if (ctx) {
                                    ctx.fillStyle = "#FFFFFF";
                                    ctx.fillRect(0, 0, w, h);
                                    ctx.drawImage(img, 0, 0, w, h);
                                    const compressed = canvas.toDataURL("image/png");
                                    setUpiQrUrl(compressed);
                                  }
                                };
                                img.src = String(reader.result || "");
                              };
                              reader.readAsDataURL(file);
                            }}
                          />
                        </label>
                        {upiQrUrl && (
                          <button
                            type="button"
                            onClick={() => setUpiQrUrl("")}
                            className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
                          >
                            Remove QR Image
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={upiSaving}
                          onClick={async () => {
                            setUpiSaving(true);
                            setUpiStatusMsg(null);
                            await savePaymentSettings({
                              upiId,
                              payeeName: upiPayeeName,
                              qrImageUrl: upiQrUrl,
                            });
                            setUpiSaving(false);
                            setUpiStatusMsg("Saved Payment Settings!");
                            setTimeout(() => setUpiStatusMsg(null), 3000);
                          }}
                          className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60"
                        >
                          {upiSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                          <span>Save Payment QR &amp; UPI</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col items-center justify-center bg-white rounded-2xl p-3 border border-emerald-200 min-h-[120px]">
                      {upiQrUrl ? (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={upiQrUrl}
                            alt="Uploaded PhonePe Business QR Preview"
                            className="w-28 h-28 object-contain rounded-lg"
                          />
                          <span className="text-[10px] font-bold text-emerald-700 mt-1">Active QR Preview</span>
                        </>
                      ) : (
                        <div className="text-center text-[11px] text-slate-400 space-y-1">
                          <QrCode className="w-8 h-8 mx-auto opacity-40" />
                          <p>{upiId ? "Auto-QR from UPI ID ready" : "No QR uploaded yet"}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {ongoingCoursesList.map((item) => {
                    const resolvedThumb =
                      resolveImageUrlByTag(item.image || item.thumbnail) ||
                      item.image ||
                      item.thumbnail ||
                      "https://www.iskconpune.com/wp-content/uploads/2026/06/1-1024x683.png";
                    return (
                      <div key={item.id} className="rounded-2xl border border-amber-200/80 bg-stone-50/60 overflow-hidden flex flex-col justify-between shadow-xs">
                        <div>
                          {/* Course Thumbnail Banner */}
                          <div className="relative w-full h-36 bg-slate-900 overflow-hidden">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={resolvedThumb}
                              alt={item.title?.en || item.title?.hi || "Ongoing Course"}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20 pointer-events-none" />
                            <span className={`absolute top-2.5 left-2.5 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md ${
                              item.status === "Ongoing" ? "bg-emerald-600 text-white" : "bg-amber-600 text-white"
                            }`}>
                              {item.status} • {item.mode?.trim().toLowerCase() === "both" ? "Online and Offline" : item.mode}
                            </span>
                            <span className="absolute top-2.5 right-2.5 text-[11px] font-black text-amber-950 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-md">
                              {item.price || (item.isPaid ? "Paid" : "Free")}
                            </span>
                          </div>

                          <div className="p-4 space-y-1.5">
                            <div>
                              <h3 className="text-sm font-black text-gray-900 leading-snug">{item.title?.en}</h3>
                              {item.title?.hi && item.title.hi.trim() !== (item.title?.en || "").trim() && (
                                <p className="text-xs font-bold text-amber-800">{item.title.hi}</p>
                              )}
                            </div>
                            <p className="text-xs text-amber-900 font-semibold">🎙️ {item.instructor}</p>
                            <p className="text-xs text-gray-600">⏰ {item.date} • {item.time}</p>
                            {(item.venue || item.roomNumber) && (
                              <p className="text-xs text-emerald-800 font-semibold">
                                📍 {item.venue || "Main Hall"} {item.roomNumber ? `• ${item.roomNumber}` : ""}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 px-4 py-3 border-t border-gray-200 bg-white/60">
                          <button
                            type="button"
                            onClick={() => handleOpenEditOngoing(item)}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold text-amber-800 bg-amber-100 hover:bg-amber-200 flex items-center gap-1 cursor-pointer"
                          >
                            <Edit className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteOngoingCourse(item.id)}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* =========================================================================
              TAB 4: QUIZZES & AUDIO SETTINGS (Requirement 2)
              ========================================================================= */}
          {activeTab === "quizzes" && (
            <div className="space-y-6">
              
              {/* Published Custom Quizzes with Individual Audio Control */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-amber-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                  <div>
                    <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                      <Award className="w-5 h-5 text-amber-600" />
                      <span>Published Quizzes (Manage Sounds & Questions)</span>
                    </h3>
                    <p className="text-xs text-gray-500">Each quiz has its own background music, correct answer sound, and wrong answer sound</p>
                  </div>
                </div>

                {customQuizzes.length === 0 ? (
                  <p className="text-xs text-gray-500 italic p-4 bg-amber-50/50 rounded-xl">
                    No custom quizzes uploaded yet. Use the Bulk CSV Importer below to upload one.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {customQuizzes.map((q) => (
                      <div
                        key={q.id}
                        className="p-4 rounded-2xl border border-amber-200/80 bg-stone-50/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <p className="text-sm font-bold text-gray-900">{q.title?.en}</p>
                          <p className="text-xs text-gray-500">
                            {q.questionCount || q.questions?.length || 0} Questions • {q.timerSeconds || 10}s Timer • {q.totalMarks || 100} Points
                          </p>
                          <div className="flex items-center gap-2 text-[10px] text-amber-800 font-semibold pt-1">
                            <span className="bg-amber-100 px-2 py-0.5 rounded-md">🎵 Custom Sounds Configured</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {/* Edit Quiz Details Button (Name, Hindi Name, Description, Image, Timer) */}
                          <button
                            type="button"
                            onClick={() => handleOpenEditQuizDetails(q)}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold text-sky-900 bg-sky-100 hover:bg-sky-200 flex items-center gap-1.5 cursor-pointer shadow-xs"
                          >
                            <Edit className="w-3.5 h-3.5 text-sky-700" />
                            <span>Edit Details</span>
                          </button>

                          {/* Manage Individual Questions Button */}
                          <button
                            type="button"
                            onClick={() => handleOpenManageQuestions(q)}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 flex items-center gap-1.5 cursor-pointer shadow-xs"
                          >
                            <HelpCircle className="w-3.5 h-3.5" />
                            <span>Manage Questions ({q.questions?.length || 0})</span>
                          </button>

                          {/* Audio Edit Button */}
                          <button
                            type="button"
                            onClick={() => handleOpenEditQuizAudio(q)}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 flex items-center gap-1.5 cursor-pointer shadow-xs"
                          >
                            <Music className="w-3.5 h-3.5 text-amber-700" />
                            <span>Edit Audio</span>
                          </button>

                          <Link
                            href={`/quiz/play?id=${q.id}`}
                            target="_blank"
                            className="px-3 py-1.5 rounded-lg text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 flex items-center gap-1"
                          >
                            <span>Play</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>

                          <button
                            type="button"
                            onClick={() => handleDeleteQuiz(q.id)}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Add New Quiz & Bulk CSV Importer (Requirement: Download sample CSV first, edit, and upload) */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-amber-200 shadow-sm space-y-6">
                
                {/* 1. Download Sample CSV File Header Banner */}
                <div className="bg-gradient-to-r from-amber-500/10 via-orange-500/15 to-amber-600/10 p-5 rounded-2xl border-2 border-amber-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <FileText className="w-5 h-5 text-amber-700" />
                      <h4 className="text-sm font-black text-amber-950">
                        Step 1: Download Sample Quiz CSV Template
                      </h4>
                    </div>
                    <p className="text-xs text-amber-900 font-medium">
                      Download this sample CSV template. Edit it in Excel, Google Sheets, or Notepad to add your questions, then upload below.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadSampleCsvTemplate()}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white font-black text-xs shadow-md transition-all flex items-center gap-2 shrink-0 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Sample CSV File</span>
                  </button>
                </div>

                <div>
                  <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
                    <Upload className="w-5 h-5 text-amber-600" />
                    <span>Step 2: Add Quiz Details & Select Audio / Banner</span>
                  </h3>
                  <p className="text-xs text-gray-600 mt-1">
                    Configure the quiz title, description, thumbnail banner, and select audio tracks from your media library.
                  </p>
                </div>

                {/* Audio Customization for New Quiz */}
                <div className="p-4 bg-gradient-to-r from-amber-50 to-orange-50 rounded-2xl border border-amber-200 space-y-4">
                  <div className="flex items-center gap-2">
                    <Music className="w-4 h-4 text-amber-700" />
                    <h4 className="text-xs font-bold text-amber-950 uppercase tracking-wider">
                      Audio & Sound FX for this Quiz (Upload or Select)
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* 1. Background Music from Library */}
                    <div className="space-y-1.5 bg-white/80 p-3 rounded-xl border border-amber-200">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-gray-700">Select Background Music</label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => togglePlayAudioPreview(bgMusicUrl, bgMusicVolume)}
                            className="text-[11px] font-bold text-amber-700 flex items-center gap-1 hover:underline cursor-pointer"
                          >
                            {playingPreviewUrl === bgMusicUrl ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                            <span>{playingPreviewUrl === bgMusicUrl ? "Stop" : "Test"}</span>
                          </button>
                          {(() => {
                            const selectedTrack = bgTracks.find((t) => t.url === bgMusicUrl);
                            if (!selectedTrack) return null;
                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  handleDeleteAudioTrack(selectedTrack.id, "bg");
                                  setBgMusicUrl("");
                                }}
                                className="text-[10px] text-rose-600 hover:text-rose-800 font-bold flex items-center gap-0.5 cursor-pointer bg-rose-50 hover:bg-rose-100 px-1.5 py-0.5 rounded border border-rose-200"
                                title="Delete this background track from library"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            );
                          })()}
                          {bgMusicUrl && (
                            <button
                              type="button"
                              onClick={() => handleClearAudio("bg")}
                              className="text-[10px] text-rose-600 hover:text-rose-800 font-bold cursor-pointer"
                              title="Clear background music"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                      <select
                        value={bgMusicUrl}
                        onChange={(e) => setBgMusicUrl(e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-xs bg-white"
                      >
                        <option value="">No Background Music (Mute)</option>
                        {bgTracks.map((trk) => (
                          <option key={trk.id} value={trk.url}>
                            {trk.title}
                          </option>
                        ))}
                      </select>
                      <div className="pt-1">
                        <label className="text-[10px] text-gray-500 font-semibold block">Or Upload New Music File:</label>
                        <input
                          type="file"
                          accept="audio/*"
                          onChange={(e) => e.target.files?.[0] && handleAudioUpload(e.target.files[0], "bg")}
                          className="text-[10px] text-gray-500 file:mr-2 file:py-1 file:px-2 file:rounded-md file:border-0 file:text-[10px] file:bg-amber-100 file:text-amber-800 cursor-pointer"
                        />
                      </div>

                      {/* Delete already uploaded background music list */}
                      {bgTracks.length > 0 && (
                        <div className="pt-1.5 border-t border-amber-200/60 space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-bold text-gray-600">
                            <span>Uploaded Tracks ({bgTracks.length})</span>
                            <span className="text-[9px] text-gray-400">Click 🗑️ to delete</span>
                          </div>
                          <div className="max-h-24 overflow-y-auto space-y-1">
                            {bgTracks.map((trk) => (
                              <div key={trk.id} className="flex items-center justify-between text-[10px] bg-white px-2 py-1 rounded-md border border-gray-100">
                                <span className="truncate max-w-[140px] font-medium text-gray-800" title={trk.title}>{trk.title}</span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => togglePlayAudioPreview(trk.url, bgMusicVolume)}
                                    className="text-amber-700 hover:text-amber-900"
                                    title="Test track"
                                  >
                                    {playingPreviewUrl === trk.url ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleDeleteAudioTrack(trk.id, "bg");
                                      if (bgMusicUrl === trk.url) setBgMusicUrl("");
                                    }}
                                    className="text-rose-600 hover:text-rose-800 cursor-pointer p-0.5 rounded hover:bg-rose-50"
                                    title="Delete this audio track"
                                  >
                                    <Trash2 className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 2. Right Answer Sound from Library */}
                    <div className="space-y-1.5 bg-white/80 p-3 rounded-xl border border-amber-200">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-gray-700">Select Right Answer Sound</label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => togglePlayAudioPreview(correctSoundUrl)}
                            className="text-[11px] font-bold text-emerald-700 flex items-center gap-1 hover:underline cursor-pointer"
                          >
                            {playingPreviewUrl === correctSoundUrl ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                            <span>{playingPreviewUrl === correctSoundUrl ? "Stop" : "Test"}</span>
                          </button>
                          {(() => {
                            const selectedTrack = correctSounds.find((s) => s.url === correctSoundUrl);
                            if (!selectedTrack) return null;
                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  handleDeleteAudioTrack(selectedTrack.id, "correct");
                                  setCorrectSoundUrl("");
                                }}
                                className="text-[10px] text-rose-600 hover:text-rose-800 font-bold flex items-center gap-0.5 cursor-pointer bg-rose-50 hover:bg-rose-100 px-1.5 py-0.5 rounded border border-rose-200"
                                title="Delete this right answer sound from library"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            );
                          })()}
                          {correctSoundUrl && (
                            <button
                              type="button"
                              onClick={() => handleClearAudio("correct")}
                              className="text-[10px] text-rose-600 hover:text-rose-800 font-bold cursor-pointer"
                              title="Clear sound"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                      <select
                        value={correctSoundUrl}
                        onChange={(e) => setCorrectSoundUrl(e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-xs bg-white"
                      >
                        {correctSounds.map((snd) => (
                          <option key={snd.id} value={snd.url}>
                            {snd.title}
                          </option>
                        ))}
                      </select>
                      <div className="pt-1">
                        <label className="text-[10px] text-gray-500 font-semibold block">Or Upload Sound File:</label>
                        <input
                          type="file"
                          accept="audio/*"
                          onChange={(e) => e.target.files?.[0] && handleAudioUpload(e.target.files[0], "correct")}
                          className="text-[10px] text-gray-500 file:mr-2 file:py-1 file:px-2 file:rounded-md file:border-0 file:text-[10px] file:bg-amber-100 file:text-amber-800 cursor-pointer"
                        />
                      </div>

                      {/* Delete already uploaded right answer music list */}
                      {correctSounds.length > 0 && (
                        <div className="pt-1.5 border-t border-amber-200/60 space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-bold text-gray-600">
                            <span>Uploaded Sounds ({correctSounds.length})</span>
                            <span className="text-[9px] text-gray-400">Click 🗑️ to delete</span>
                          </div>
                          <div className="max-h-24 overflow-y-auto space-y-1">
                            {correctSounds.map((snd) => (
                              <div key={snd.id} className="flex items-center justify-between text-[10px] bg-white px-2 py-1 rounded-md border border-gray-100">
                                <span className="truncate max-w-[140px] font-medium text-gray-800" title={snd.title}>{snd.title}</span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => togglePlayAudioPreview(snd.url)}
                                    className="text-emerald-700 hover:text-emerald-900"
                                    title="Test sound"
                                  >
                                    {playingPreviewUrl === snd.url ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleDeleteAudioTrack(snd.id, "correct");
                                      if (correctSoundUrl === snd.url) setCorrectSoundUrl("");
                                    }}
                                    className="text-rose-600 hover:text-rose-800 cursor-pointer p-0.5 rounded hover:bg-rose-50"
                                    title="Delete this sound"
                                  >
                                    <Trash2 className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 3. Wrong Answer Sound from Library */}
                    <div className="space-y-1.5 bg-white/80 p-3 rounded-xl border border-amber-200">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-gray-700">Select Wrong Answer Sound</label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => togglePlayAudioPreview(wrongSoundUrl)}
                            className="text-[11px] font-bold text-rose-700 flex items-center gap-1 hover:underline cursor-pointer"
                          >
                            {playingPreviewUrl === wrongSoundUrl ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                            <span>{playingPreviewUrl === wrongSoundUrl ? "Stop" : "Test"}</span>
                          </button>
                          {(() => {
                            const selectedTrack = wrongSounds.find((s) => s.url === wrongSoundUrl);
                            if (!selectedTrack) return null;
                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  handleDeleteAudioTrack(selectedTrack.id, "wrong");
                                  setWrongSoundUrl("");
                                }}
                                className="text-[10px] text-rose-600 hover:text-rose-800 font-bold flex items-center gap-0.5 cursor-pointer bg-rose-50 hover:bg-rose-100 px-1.5 py-0.5 rounded border border-rose-200"
                                title="Delete this wrong answer sound from library"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            );
                          })()}
                          {wrongSoundUrl && (
                            <button
                              type="button"
                              onClick={() => handleClearAudio("wrong")}
                              className="text-[10px] text-rose-600 hover:text-rose-800 font-bold cursor-pointer"
                              title="Clear sound"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                      <select
                        value={wrongSoundUrl}
                        onChange={(e) => setWrongSoundUrl(e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-xs bg-white"
                      >
                        {wrongSounds.map((snd) => (
                          <option key={snd.id} value={snd.url}>
                            {snd.title}
                          </option>
                        ))}
                      </select>
                      <div className="pt-1">
                        <label className="text-[10px] text-gray-500 font-semibold block">Or Upload Sound File:</label>
                        <input
                          type="file"
                          accept="audio/*"
                          onChange={(e) => e.target.files?.[0] && handleAudioUpload(e.target.files[0], "wrong")}
                          className="text-[10px] text-gray-500 file:mr-2 file:py-1 file:px-2 file:rounded-md file:border-0 file:text-[10px] file:bg-amber-100 file:text-amber-800 cursor-pointer"
                        />
                      </div>

                      {/* Delete already uploaded wrong answer music list */}
                      {wrongSounds.length > 0 && (
                        <div className="pt-1.5 border-t border-amber-200/60 space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-bold text-gray-600">
                            <span>Uploaded Sounds ({wrongSounds.length})</span>
                            <span className="text-[9px] text-gray-400">Click 🗑️ to delete</span>
                          </div>
                          <div className="max-h-24 overflow-y-auto space-y-1">
                            {wrongSounds.map((snd) => (
                              <div key={snd.id} className="flex items-center justify-between text-[10px] bg-white px-2 py-1 rounded-md border border-gray-100">
                                <span className="truncate max-w-[140px] font-medium text-gray-800" title={snd.title}>{snd.title}</span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => togglePlayAudioPreview(snd.url)}
                                    className="text-rose-700 hover:text-rose-900"
                                    title="Test sound"
                                  >
                                    {playingPreviewUrl === snd.url ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleDeleteAudioTrack(snd.id, "wrong");
                                      if (wrongSoundUrl === snd.url) setWrongSoundUrl("");
                                    }}
                                    className="text-rose-600 hover:text-rose-800 cursor-pointer p-0.5 rounded hover:bg-rose-50"
                                    title="Delete this sound"
                                  >
                                    <Trash2 className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Volume Slider (Background Music Only — Right & Wrong SFX stay full volume) */}
                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    <Volume2 className="w-4 h-4 text-amber-700 shrink-0" />
                    <span className="text-xs font-bold text-gray-700 shrink-0">Background Music Volume:</span>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={bgMusicVolume}
                      onChange={(e) => setBgMusicVolume(parseFloat(e.target.value))}
                      className="w-36 accent-amber-600"
                    />
                    <span className="text-xs font-black text-amber-900">{Math.round(bgMusicVolume * 100)}%</span>
                    <span className="text-[11px] text-gray-500">(Affects only background music — Right &amp; Wrong sounds always play cleanly at full volume)</span>
                  </div>
                </div>

                {/* Quiz Metadata */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Quiz Title (English)</label>
                    <input
                      type="text"
                      value={quizTitleEn}
                      onChange={(e) => setQuizTitleEn(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Quiz Title (Hindi)</label>
                    <input
                      type="text"
                      value={quizTitleHi}
                      onChange={(e) => setQuizTitleHi(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Timer per Question</label>
                    <select
                      value={timerSeconds}
                      onChange={(e) => setTimerSeconds(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs bg-white"
                    >
                      <option value={10}>10 Seconds (Standard)</option>
                      <option value={15}>15 Seconds (Relaxed)</option>
                      <option value={20}>20 Seconds (Deep Study)</option>
                    </select>
                  </div>
                </div>

                {/* CSV File Upload or Paste */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-gray-700">Paste CSV Content</label>
                    <label className="px-3 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold cursor-pointer">
                      <span>Browse .CSV File</span>
                      <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
                    </label>
                  </div>
                  <textarea
                    rows={6}
                    value={csvRawText}
                    onChange={(e) => handleParseCsv(e.target.value)}
                    placeholder="Paste CSV rows here..."
                    className="w-full font-mono text-xs p-3 rounded-2xl border border-gray-200 bg-stone-50/50"
                  />
                </div>

                {parseError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-bold">
                    ⚠️ {parseError}
                  </div>
                )}

                {parsedQuestions.length > 0 && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs font-bold flex items-center justify-between">
                    <span>✓ Successfully parsed {parsedQuestions.length} questions!</span>
                    <button
                      type="button"
                      onClick={handlePublishQuiz}
                      disabled={uploading}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer shadow-sm"
                    >
                      {uploading ? "Publishing..." : "Publish Live Quiz ➔"}
                    </button>
                  </div>
                )}

                {uploadSuccess && (
                  <div className="p-3 bg-emerald-100 text-emerald-950 rounded-xl text-xs font-bold">
                    🎉 Quiz published successfully! It is now live in the Vedic Quiz catalog.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* =========================================================================
              TAB: MEDIA & DEVOTIONAL ASSET LIBRARY (Requirement 2: Separate options for
              background music, right answer music, wrong answer music, thumbnail banner images,
              and individual quiz question images with proper size specifications)
              ========================================================================= */}
          {activeTab === "media-library" && (
            <div className="space-y-6">

              {/* Media Sub-Navigation Tabs */}
              <div className="bg-white rounded-2xl p-2 border border-amber-200 shadow-xs flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setMediaActiveSubTab("audio")}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                    mediaActiveSubTab === "audio"
                      ? "bg-amber-600 text-white shadow-sm"
                      : "text-gray-700 hover:bg-amber-50"
                  }`}
                >
                  <Music className="w-3.5 h-3.5" />
                  <span>Audio & Sounds Library ({bgTracks.length + correctSounds.length + wrongSounds.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMediaActiveSubTab("banners");
                    setNewImageTargetType("banner");
                    setImageStatusMsg(null);
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                    mediaActiveSubTab === "banners"
                      ? "bg-amber-600 text-white shadow-sm"
                      : "text-gray-700 hover:bg-amber-50"
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Thumbnail & Banner Images (1200 × 675 px)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMediaActiveSubTab("questions");
                    setNewImageTargetType("question");
                    setImageStatusMsg(null);
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                    mediaActiveSubTab === "questions"
                      ? "bg-amber-600 text-white shadow-sm"
                      : "text-gray-700 hover:bg-amber-50"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Quiz Question Images (600 × 400 px)</span>
                </button>
              </div>

              {/* SUB-SECTION 1: AUDIO TRACKS LIBRARY */}
              {mediaActiveSubTab === "audio" && (
                <div className="space-y-6">
                  {/* Upload Audio Form */}
                  <div className="bg-white rounded-3xl p-6 sm:p-8 border border-amber-200 shadow-sm space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                      <div>
                        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                          <Music className="w-4 h-4 text-amber-600" />
                          <span>Upload Music / Sound FX to Library</span>
                        </h3>
                        <p className="text-xs text-gray-500">Upload multiple background tracks, right answer chimes, and wrong answer sounds</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">Sound Type</label>
                        <select
                          value={audioUploadType}
                          onChange={(e) => setAudioUploadType(e.target.value as any)}
                          className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs bg-white font-medium"
                        >
                          <option value="bg">Background Music (MP3/WAV)</option>
                          <option value="correct">Right Answer Sound</option>
                          <option value="wrong">Wrong Answer Sound</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">Track Title</label>
                        <input
                          type="text"
                          value={newAudioTitle}
                          onChange={(e) => setNewAudioTitle(e.target.value)}
                          placeholder="e.g. Flute Meditation V2"
                          className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">Upload Audio File (MP3 / WAV)</label>
                        <input
                          ref={audioLibraryFileRef}
                          type="file"
                          accept="audio/*"
                          onChange={(e) => e.target.files?.[0] && handleUploadAudioFileToLibrary(e.target.files[0])}
                          className="w-full text-xs text-gray-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:bg-amber-100 file:text-amber-900 cursor-pointer"
                        />
                        {selectedAudioFileInfo && (
                          <p className="text-[11px] font-semibold mt-1 text-emerald-700">
                            {audioUploading ? `Loading ${selectedAudioFileInfo}...` : `✓ Ready: ${selectedAudioFileInfo}`}
                          </p>
                        )}
                      </div>
                    </div>

                    {audioStatusMsg && (
                      <div
                        className={`p-3 rounded-xl text-xs font-bold border ${
                          audioStatusMsg.type === "success"
                            ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                            : "bg-rose-50 border-rose-300 text-rose-800"
                        }`}
                      >
                        {audioStatusMsg.text}
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                      <button
                        type="button"
                        onClick={handleSaveAudioTrack}
                        disabled={audioUploading || audioSaving || !newAudioUrl}
                        className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer shadow-md flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {audioSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                        <span>{audioSaving ? "Saving Track..." : audioUploading ? "Reading File..." : "Add to Audio Library"}</span>
                      </button>
                    </div>
                  </div>

                  {/* Audio Library Lists */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Background Music List */}
                    <div className="bg-white rounded-3xl p-5 border border-amber-200 shadow-sm space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                        <h4 className="text-xs font-black uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                          <Music className="w-4 h-4 text-amber-600" />
                          <span>Background Music ({bgTracks.length})</span>
                        </h4>
                      </div>
                      <div className="space-y-2">
                        {bgTracks.map((trk) => (
                          <div key={trk.id} className="p-2.5 rounded-xl border border-amber-100 bg-amber-50/40 flex items-center justify-between gap-2">
                            <div className="truncate flex-1">
                              <p className="text-xs font-bold text-gray-900 truncate">{trk.title}</p>
                              <span className="text-[10px] text-gray-500 font-mono">{trk.name}</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => togglePlayAudioPreview(trk.url, 0.4)}
                                className="p-1.5 rounded-lg bg-white border border-amber-200 text-amber-800 hover:bg-amber-100 cursor-pointer"
                                title="Test audio"
                              >
                                {playingPreviewUrl === trk.url ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAudioTrack(trk.id, "bg")}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Right Answer Sounds List */}
                    <div className="bg-white rounded-3xl p-5 border border-emerald-200 shadow-sm space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                        <h4 className="text-xs font-black uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>Right Answer Sounds ({correctSounds.length})</span>
                        </h4>
                      </div>
                      <div className="space-y-2">
                        {correctSounds.map((snd) => (
                          <div key={snd.id} className="p-2.5 rounded-xl border border-emerald-100 bg-emerald-50/40 flex items-center justify-between gap-2">
                            <div className="truncate flex-1">
                              <p className="text-xs font-bold text-gray-900 truncate">{snd.title}</p>
                              <span className="text-[10px] text-gray-500 font-mono">{snd.name}</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => togglePlayAudioPreview(snd.url, 0.5)}
                                className="p-1.5 rounded-lg bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                                title="Test sound"
                              >
                                {playingPreviewUrl === snd.url ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAudioTrack(snd.id, "correct")}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Wrong Answer Sounds List */}
                    <div className="bg-white rounded-3xl p-5 border border-rose-200 shadow-sm space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                        <h4 className="text-xs font-black uppercase tracking-wider text-rose-900 flex items-center gap-1.5">
                          <AlertCircle className="w-4 h-4 text-rose-600" />
                          <span>Wrong Answer Sounds ({wrongSounds.length})</span>
                        </h4>
                      </div>
                      <div className="space-y-2">
                        {wrongSounds.map((snd) => (
                          <div key={snd.id} className="p-2.5 rounded-xl border border-rose-100 bg-rose-50/40 flex items-center justify-between gap-2">
                            <div className="truncate flex-1">
                              <p className="text-xs font-bold text-gray-900 truncate">{snd.title}</p>
                              <span className="text-[10px] text-gray-500 font-mono">{snd.name}</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => togglePlayAudioPreview(snd.url, 0.5)}
                                className="p-1.5 rounded-lg bg-white border border-rose-200 text-rose-800 hover:bg-rose-100 cursor-pointer"
                                title="Test sound"
                              >
                                {playingPreviewUrl === snd.url ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAudioTrack(snd.id, "wrong")}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SUB-SECTION 2 & 3: IMAGES LIBRARY (BANNERS OR QUESTIONS) */}
              {(mediaActiveSubTab === "banners" || mediaActiveSubTab === "questions") && (
                <div className="space-y-6">
              
              {/* Size Guidelines Banner */}
              <div className="bg-gradient-to-r from-amber-500/10 via-amber-400/15 to-orange-500/10 p-5 rounded-3xl border-2 border-amber-300 shadow-sm space-y-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-700" />
                  <h3 className="text-base font-black text-amber-950">
                    Central Devotional Image Library & Automatic 16:9 Resizer
                  </h3>
                </div>
                <p className="text-xs text-amber-900 leading-relaxed font-medium">
                  Upload images separately and assign them reusable names/tags (e.g. <span className="font-bold underline">krishna</span>, <span className="font-bold underline">rama</span>, <span className="font-bold underline">vishnu</span>, <span className="font-bold underline">temple</span>). When you specify that tag in any quiz question or course card, the respective image will appear automatically.
                </p>
                <div className="p-4 bg-white/95 rounded-2xl border border-amber-200 text-xs text-gray-800 space-y-2">
                  {mediaActiveSubTab === "banners" ? (
                    <>
                      <p className="font-bold text-amber-950 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                        <span>Thumbnail & Banner Recommended Dimensions: <strong className="underline">1200 × 675 px</strong> (16:9 Aspect Ratio) • Max 2MB</span>
                      </p>
                      <p className="text-[11px] text-gray-600">
                        📸 Used for Quiz Catalog Cover Banners, Course Cards, and LMS Headers. Uploaded banners are automatically scaled to high-resolution 16:9 ratio.
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-bold text-amber-950 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block" />
                        <span>Individual Quiz Question Recommended Dimensions: <strong className="underline">600 × 400 px</strong> (3:2 / 4:3 Aspect Ratio) • Max 1.5MB</span>
                      </p>
                      <p className="text-[11px] text-gray-600">
                        🎯 Used inside quiz questions (e.g. Krishna, Rama, Vishnu, Kurukshetra, Temple). Assign a tag like <strong>krishna</strong> to display in questions automatically.
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* Upload / Edit Image to Library */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-amber-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                  <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                    {editingImageId ? <Edit className="w-4 h-4 text-emerald-600" /> : <Upload className="w-4 h-4 text-amber-600" />}
                    <span>{editingImageId ? "Edit Uploaded Image Name & Details" : "Upload Image to Library"}</span>
                  </h3>
                  <span className="text-xs text-gray-500">Auto-scales to 800 × 500 px</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Image Name / Tag * (e.g. krishna, rama, vishnu, temple)
                    </label>
                    <input
                      type="text"
                      value={newImageTag}
                      onChange={(e) => setNewImageTag(e.target.value)}
                      placeholder="e.g. krishna"
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-mono bg-stone-50"
                    />
                    <span className="text-[10px] text-gray-500 mt-0.5 block">Use this tag in quiz questions to show this image</span>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Image Title / Description</label>
                    <input
                      type="text"
                      value={newImageTitle}
                      onChange={(e) => setNewImageTitle(e.target.value)}
                      placeholder="e.g. Lord Sri Krishna with flute"
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Category</label>
                    <select
                      value={newImageCategory}
                      onChange={(e) => setNewImageCategory(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs bg-white"
                    >
                      <option value="Deity">Deity (Krishna, Rama, Vishnu)</option>
                      <option value="Philosophy">Philosophy (Bhagavad-gita, Prabhupada)</option>
                      <option value="Temple">Temple & Holy Places</option>
                      <option value="Course">Course & LMS</option>
                    </select>
                  </div>
                </div>

                {/* Upload or Direct URL */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div className="p-4 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/40 text-center space-y-2">
                    <label className="cursor-pointer block">
                      <ImageIcon className="w-8 h-8 text-amber-600 mx-auto mb-1" />
                      <span className="text-xs font-bold text-amber-900 block">Choose Image File from Computer</span>
                      <span className="text-[10px] text-gray-500 block mt-0.5">Auto-converts to 800 × 500 px (16:9)</span>
                      <input
                        ref={imageLibraryFileRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => e.target.files?.[0] && handleUploadImageFile(e.target.files[0])}
                        className="hidden"
                      />
                    </label>
                    {imageUploading && (
                      <p className="text-xs font-bold text-amber-700 flex items-center justify-center gap-1">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Scaling & Optimizing...</span>
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-gray-700">Or Paste Image URL directly:</label>
                    <input
                      type="text"
                      value={newImageUrl}
                      onChange={(e) => setNewImageUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                    />
                    {newImageUrl && (
                      <div className="relative w-full h-24 rounded-xl overflow-hidden border border-amber-200 mt-2 bg-stone-900">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={newImageUrl} alt="Preview" className="w-full h-full object-contain" />
                      </div>
                    )}
                  </div>
                </div>

                {imageStatusMsg && (
                  <div
                    className={`p-3 rounded-xl text-xs font-bold border ${
                      imageStatusMsg.type === "success"
                        ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                        : "bg-rose-50 border-rose-300 text-rose-800"
                    }`}
                  >
                    {imageStatusMsg.text}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                  {editingImageId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingImageId(null);
                        setNewImageTag("");
                        setNewImageTitle("");
                        setNewImageUrl("");
                        setImageStatusMsg(null);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveNewImage}
                    disabled={imageUploading || imageSaving}
                    className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer shadow-md flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {imageSaving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : editingImageId ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <Plus className="w-4 h-4" />
                    )}
                    <span>
                      {imageSaving
                        ? "Saving Image..."
                        : imageUploading
                        ? "Optimizing..."
                        : editingImageId
                        ? "Update Image"
                        : "Save to Image Library"}
                    </span>
                  </button>
                </div>
              </div>

              {/* Gallery of Available Tagged Images */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-amber-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                  <div>
                    <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-600" />
                      <span>Available Tagged Images ({imageAssets.length})</span>
                    </h3>
                    <p className="text-xs text-gray-500">Click any tag to copy it, or click Edit to rename without duplicating.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {imageAssets.map((asset) => (
                    <div
                      key={asset.id}
                      className="group rounded-2xl border border-amber-200 overflow-hidden bg-white shadow-xs hover:shadow-md transition-all flex flex-col"
                    >
                      <div className="relative w-full h-36 bg-stone-900 overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={asset.url}
                          alt={asset.title}
                          className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                        />
                        <span className="absolute top-2 right-2 text-[9px] font-bold px-2 py-0.5 rounded-full bg-black/75 text-amber-300 border border-amber-400/40">
                          {asset.category}
                        </span>
                      </div>

                      <div className="p-3 flex-1 flex flex-col justify-between space-y-2">
                        <div>
                          <p className="text-xs font-bold text-gray-900 line-clamp-1">{asset.title}</p>
                          <div className="mt-1 flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopyTag(asset.name)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 hover:bg-amber-200 text-amber-950 font-mono text-[11px] font-bold cursor-pointer"
                              title="Click to copy tag"
                            >
                              <Copy className="w-3 h-3 text-amber-700" />
                              <span>{asset.name}</span>
                            </button>
                            {copiedTag === asset.name && (
                              <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5">
                                <Check className="w-3 h-3" /> Copied!
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-[10px] text-gray-500">
                          <button
                            type="button"
                            onClick={() => handleOpenEditImage(asset)}
                            className="text-amber-700 hover:text-amber-900 font-bold flex items-center gap-0.5 cursor-pointer"
                            title="Rename or edit image"
                          >
                            <Edit className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteImage(asset.id)}
                            className="text-rose-600 hover:text-rose-800 font-bold flex items-center gap-0.5 cursor-pointer"
                            title="Remove from library"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

                </div>
              )}

            </div>
          )}

          {/* =========================================================================
              TAB 4B: DAILY DARSHAN & WHATSAPP COMMUNITY CARDS (HOME PAGE FIRST SECTION)
              ========================================================================= */}
          {activeTab === "whatsapp-cards" && (
            <div className="space-y-6">
              {/* Saved WhatsApp Groups / Cards First (Immediate Edit & Delete visibility) */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-amber-200 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-gray-100">
                  <div>
                    <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                      <MessageCircle className="w-5 h-5 text-emerald-600" />
                      <span>Published WhatsApp Groups &amp; Daily Darshan Cards ({whatsappCardsList.length})</span>
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Add, edit, or delete WhatsApp group links shown on the Homepage and post-quiz banner.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      resetWhatsappForm();
                      setWaStatusMsg(null);
                      waFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add New WhatsApp Group</span>
                  </button>
                </div>

                {waStatusMsg && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold">
                    ✓ {waStatusMsg}
                  </div>
                )}

                {whatsappCardsList.length === 0 ? (
                  <p className="text-xs text-gray-500 italic p-4 bg-emerald-50/40 rounded-xl">
                    No WhatsApp groups added yet. Use the form below to publish your first WhatsApp group or Daily Darshan card.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {whatsappCardsList.map((card) => (
                      <div
                        key={card.id}
                        className={`rounded-2xl border-2 bg-white overflow-hidden shadow-sm flex flex-col justify-between transition-all ${
                          editingWhatsappId === card.id ? "border-amber-500 ring-2 ring-amber-300" : "border-emerald-400"
                        }`}
                      >
                        <div>
                          <div className="relative w-full aspect-video bg-slate-900">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={resolveImageUrlByTag(card.image) || card.image || "/images/deities/rv2.jpg"}
                              alt={card.title}
                              className="w-full h-full object-cover object-top"
                            />
                            <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                              {card.badgeText || "Daily Darshan • WhatsApp"}
                            </span>
                          </div>
                          <div className="p-4 space-y-1.5">
                            <h4 className="font-black text-sm text-gray-900">{card.title}</h4>
                            <p className="text-xs text-gray-600 line-clamp-2">{card.description}</p>
                            <p className="text-[11px] text-emerald-700 font-mono truncate">{card.whatsappUrl}</p>
                          </div>
                        </div>
                        <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between gap-2 bg-stone-50">
                          <a
                            href={card.whatsappUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Test Link</span>
                          </a>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditWhatsappCard(card)}
                              className="px-3 py-1.5 rounded-lg bg-amber-100 text-amber-900 hover:bg-amber-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Edit className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteWhatsappCard(card.id)}
                              className="px-3 py-1.5 rounded-lg bg-rose-100 text-rose-700 hover:bg-rose-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Add / Edit WhatsApp Group Form */}
              <div
                ref={waFormRef}
                className={`bg-white rounded-3xl p-6 sm:p-8 border-2 shadow-sm space-y-5 ${
                  editingWhatsappId ? "border-amber-400 ring-2 ring-amber-200/70" : "border-emerald-200"
                }`}
              >
                <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                  <div>
                    <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                      <MessageCircle className="w-5 h-5 text-emerald-600" />
                      <span>{editingWhatsappId ? "Edit WhatsApp Group / Daily Darshan Card" : "Add WhatsApp Group / Daily Darshan Card"}</span>
                    </h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      These cards appear at the top of the Homepage right below the Deity Darshan showcase with a Join button that opens your WhatsApp group or channel.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Card Title *</label>
                    <input
                      type="text"
                      value={waTitle}
                      onChange={(e) => setWaTitle(e.target.value)}
                      placeholder="e.g. Daily Deity Darshan WhatsApp Group"
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Badge Label</label>
                    <input
                      type="text"
                      value={waBadgeText}
                      onChange={(e) => setWaBadgeText(e.target.value)}
                      placeholder="e.g. Daily Darshan • WhatsApp"
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-emerald-900 mb-1">WhatsApp Group / Channel Link *</label>
                    <input
                      type="url"
                      value={waUrl}
                      onChange={(e) => setWaUrl(e.target.value)}
                      placeholder="https://chat.whatsapp.com/... or https://whatsapp.com/channel/..."
                      className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50/30 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Button Text</label>
                    <input
                      type="text"
                      value={waButtonText}
                      onChange={(e) => setWaButtonText(e.target.value)}
                      placeholder="Join"
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Short Details / Description</label>
                  <textarea
                    rows={2}
                    value={waDescription}
                    onChange={(e) => setWaDescription(e.target.value)}
                    placeholder="e.g. Receive daily morning and evening darshan of Sri Sri Radha Vrindavanchandra, Gaura Nitai, Jagannath & Balaji directly on WhatsApp."
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                  />
                </div>

                {/* Thumbnail Selector + Upload + Preview */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start bg-emerald-50/40 p-4 rounded-2xl border border-emerald-200">
                  <div className="space-y-2.5">
                    <label className="block text-xs font-bold text-emerald-950">Card Thumbnail Image (Deity Preset, Tag, URL, or Upload)</label>
                    <select
                      value={waImage}
                      onChange={(e) => setWaImage(resolveImageUrlByTag(e.target.value) || e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs bg-white font-semibold"
                    >
                      <option value="/images/deities/rv2.jpg">Radha Vrindavanchandra (rv2)</option>
                      <option value="/images/deities/gv.jpg">Gaura Nitai (GV)</option>
                      <option value="/images/deities/jbs2.jpg">Jagannath Baladev Subhadra (JBS2)</option>
                      <option value="/images/deities/balaji.jpg">Sri Balaji</option>
                      {imageAssets.map((asset) => (
                        <option key={asset.id} value={asset.name}>
                          Tag: {asset.name} ({asset.title.slice(0, 25)})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={waImage}
                      onChange={(e) => setWaImage(e.target.value)}
                      placeholder="https://... or /images/deities/rv2.jpg or tag"
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs bg-white"
                    />
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-50 text-xs font-bold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Custom Image</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const dataUrl = await scaleAndOptimizeImageFile(file, 800, 450, 0.85);
                            setWaImage(dataUrl);
                          } catch (err) {}
                        }}
                      />
                    </label>
                  </div>

                  <div>
                    <span className="block text-[11px] font-bold text-gray-600 mb-1.5">Thumbnail Preview (16:9)</span>
                    <div className="relative w-full aspect-video rounded-xl overflow-hidden border-2 border-emerald-400 bg-slate-900 shadow-sm">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={resolveImageUrlByTag(waImage) || waImage || "/images/deities/rv2.jpg"}
                        alt="WhatsApp Card Preview"
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                  {editingWhatsappId && (
                    <button
                      type="button"
                      onClick={resetWhatsappForm}
                      className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={waSaving}
                    onClick={handleSaveWhatsappCardForm}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-black shadow-md flex items-center gap-1.5 cursor-pointer"
                  >
                    {waSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    <span>{editingWhatsappId ? "Save Changes" : "Publish WhatsApp Card"}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* =========================================================================
              TAB 5: SEEKER REGISTRATIONS (Live Like a Monk, Courses, Post-Quiz)
              ========================================================================= */}
          {activeTab === "classes" && (
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-amber-200 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100">
                <div>
                  <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-amber-600" />
                    <span>Seeker Registrations</span>
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Captures all seekers who registered through Live Like a Monk, Courses (/live-classes), or Post-Quiz Free Classes.
                  </p>
                </div>
                <span className="text-xs font-bold text-amber-800 bg-amber-100 px-3 py-1 rounded-full self-start sm:self-auto">
                  Total: {registrations.length}
                </span>
              </div>

              {(() => {
                const classifyReg = (reg: any) => {
                  const rawTitle =
                    typeof reg.classTitle === "object"
                      ? `${reg.classTitle.en || ""} ${reg.classTitle.hi || ""}`
                      : String(reg.classTitle || "");
                  if (
                    reg.source === "Live Like a Monk" ||
                    reg.classId === "live-like-a-monk" ||
                    rawTitle.toLowerCase().includes("live like a monk")
                  ) {
                    return "monk" as const;
                  }
                  if (reg.quizTitle || reg.source === "Vedic Quiz Challenge") {
                    return "quiz" as const;
                  }
                  return "courses" as const;
                };

                const parseMonkFields = (reg: any) => {
                  const q = String(reg.questions || "");
                  let nativeAddr = reg.nativePlace || "";
                  let currentAddr = reg.currentLocation || "";
                  let noteText = reg.note || "";
                  if (!nativeAddr || !currentAddr || !noteText) {
                    const nativeMatch = q.match(/Native:\s*([^|]*)/i);
                    const currentMatch = q.match(/Current:\s*([^|]*)/i);
                    const noteMatch = q.match(/Note:\s*(.*)$/i);
                    if (!nativeAddr && nativeMatch) nativeAddr = nativeMatch[1].trim();
                    if (!currentAddr && currentMatch) currentAddr = currentMatch[1].trim();
                    if (!noteText && noteMatch) noteText = noteMatch[1].trim();
                  }
                  if (!noteText && q && !q.includes("Native:") && !q.includes("Current:")) {
                    noteText = q;
                  }
                  return { nativeAddr, currentAddr, noteText };
                };

                const monkCount = registrations.filter((r) => classifyReg(r) === "monk").length;
                const coursesCount = registrations.filter((r) => classifyReg(r) === "courses").length;
                const quizCount = registrations.filter((r) => classifyReg(r) === "quiz").length;

                const visibleRegistrations = registrations.filter((r) =>
                  seekerSourceFilter === "all" ? true : classifyReg(r) === seekerSourceFilter
                );

                return (
                  <div className="space-y-4">
                    {/* Source Filter Tabs */}
                    <div className="flex flex-wrap items-center gap-2">
                      {[
                        { id: "all", label: `All (${registrations.length})` },
                        { id: "monk", label: `🧘 Live Like a Monk (${monkCount})` },
                        { id: "courses", label: `📖 Courses (${coursesCount})` },
                        { id: "quiz", label: `🏆 Post-Quiz (${quizCount})` },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSeekerSourceFilter(tab.id as any)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                            seekerSourceFilter === tab.id
                              ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                              : "bg-stone-50 text-gray-700 border-gray-200 hover:bg-amber-50"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {visibleRegistrations.length === 0 ? (
                      <p className="text-xs text-gray-500 italic p-4 bg-amber-50/50 rounded-xl">
                        No registrations recorded for this category yet.
                      </p>
                    ) : (
                      <div className="space-y-4">
                        {visibleRegistrations.map((reg) => {
                          const srcKind = classifyReg(reg);
                          const cleanPhone = (reg.phone || reg.whatsapp || "").replace(/\D/g, "");
                          const { nativeAddr, currentAddr, noteText } = parseMonkFields(reg);
                          const targetLabel =
                            typeof reg.classTitle === "object"
                              ? reg.classTitle.en || reg.classTitle.hi
                              : reg.classTitle || reg.track || reg.quizTitle || "Free Devotional Sessions";

                          const sourceMeta =
                            srcKind === "monk"
                              ? {
                                  bannerBg: "bg-orange-600 text-white",
                                  cardBorder: "border-2 border-orange-300 bg-gradient-to-br from-white to-orange-50/40",
                                  titleText: "🧘 Registered From: Live Like a Monk",
                                }
                              : srcKind === "quiz"
                              ? {
                                  bannerBg: "bg-purple-700 text-white",
                                  cardBorder: "border-2 border-purple-300 bg-gradient-to-br from-white to-purple-50/30",
                                  titleText: "🏆 Registered From: Vedic Quiz Free-Class",
                                }
                              : {
                                  bannerBg: "bg-emerald-700 text-white",
                                  cardBorder: "border-2 border-emerald-300 bg-gradient-to-br from-white to-emerald-50/30",
                                  titleText: "📖 Registered From: Courses / Live Class",
                                };

                          return (
                            <div
                              key={reg.id}
                              className={`rounded-2xl overflow-hidden shadow-xs transition-all ${sourceMeta.cardBorder}`}
                            >
                              {/* Prominent Top Source Header */}
                              <div className={`px-4 py-2 flex flex-wrap items-center justify-between gap-2 ${sourceMeta.bannerBg}`}>
                                <span className="text-xs font-black tracking-wide">
                                  {sourceMeta.titleText}
                                </span>
                                <div className="flex items-center gap-2">
                                  {reg.createdAt && (
                                    <span className="text-[11px] font-semibold opacity-90">
                                      {new Date(reg.createdAt).toLocaleDateString("en-IN", {
                                        day: "numeric",
                                        month: "short",
                                        year: "numeric",
                                        hour: "2-digit",
                                        minute: "2-digit",
                                      })}
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteRegistration(reg.id)}
                                    className="text-[11px] font-bold bg-white/20 hover:bg-rose-600 text-white px-2.5 py-0.5 rounded-lg transition-colors cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </div>

                              {/* Complete Details Grid */}
                              <div className="p-4 sm:p-5 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <h3 className="font-black text-gray-900 text-base">
                                    {reg.fullName || reg.name || "Unnamed Seeker"}
                                  </h3>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {(reg.status || reg.occupation || reg.preferredMode || reg.classMode) && (
                                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-950 border border-amber-300">
                                        {reg.status || reg.occupation || reg.preferredMode || reg.classMode}
                                      </span>
                                    )}
                                    {reg.price && (
                                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 border border-slate-200">
                                        {reg.price}
                                      </span>
                                    )}
                                    {reg.paymentUtr && (
                                      <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 font-mono">
                                        UTR: {reg.paymentUtr}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {/* All Contact, Personal, Course/Track Fields */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs bg-white/90 p-3 rounded-xl border border-gray-200/80">
                                  <div>
                                    <span className="font-bold text-gray-500 block text-[10px] uppercase">Mobile / WhatsApp</span>
                                    {reg.whatsapp || reg.phone ? (
                                      <a
                                        href={`https://wa.me/91${cleanPhone.slice(-10)}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="text-emerald-700 hover:text-emerald-900 font-black underline underline-offset-2"
                                      >
                                        {reg.phone || reg.whatsapp}
                                      </a>
                                    ) : (
                                      <span className="text-gray-400">Not provided</span>
                                    )}
                                  </div>

                                  <div>
                                    <span className="font-bold text-gray-500 block text-[10px] uppercase">Email Address</span>
                                    <span className="font-semibold text-gray-800 break-all">
                                      {reg.email || "Not provided"}
                                    </span>
                                  </div>

                                  <div>
                                    <span className="font-bold text-gray-500 block text-[10px] uppercase">Age &amp; Gender</span>
                                    <span className="font-semibold text-gray-800">
                                      {reg.age ? `${reg.age} yrs` : "N/A"}
                                      {reg.gender ? ` • ${reg.gender}` : ""}
                                    </span>
                                  </div>

                                  <div>
                                    <span className="font-bold text-gray-500 block text-[10px] uppercase">Course / Track / Quiz</span>
                                    <span className="font-bold text-amber-950">{targetLabel}</span>
                                  </div>

                                  <div>
                                    <span className="font-bold text-gray-500 block text-[10px] uppercase">Status / Occupation / Mode</span>
                                    <span className="font-semibold text-gray-800">
                                      {[reg.status, reg.occupation, reg.preferredMode || reg.classMode]
                                        .filter((v, i, arr) => v && arr.indexOf(v) === i)
                                        .join(" • ") || "N/A"}
                                    </span>
                                  </div>

                                  {(reg.courseVenue || reg.courseRoom || reg.score || reg.language) && (
                                    <div>
                                      <span className="font-bold text-gray-500 block text-[10px] uppercase">
                                        {reg.score ? "Quiz Score" : reg.courseVenue ? "Venue & Room" : "Language"}
                                      </span>
                                      <span className="font-bold text-emerald-800">
                                        {reg.score
                                          ? `Score: ${reg.score}`
                                          : reg.courseVenue
                                          ? `${reg.courseVenue}${reg.courseRoom ? ` • ${reg.courseRoom}` : ""}`
                                          : reg.language}
                                      </span>
                                    </div>
                                  )}
                                </div>

                                {/* Residence, Native Address, Notes */}
                                {(currentAddr || nativeAddr || noteText) && (
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                                    {currentAddr && (
                                      <div className="bg-white p-2.5 rounded-xl border border-gray-200/80">
                                        <span className="font-bold text-gray-500 block text-[10px] uppercase">📍 Current Residence / Address</span>
                                        <span className="text-gray-800 font-medium">{currentAddr}</span>
                                      </div>
                                    )}
                                    {nativeAddr && (
                                      <div className="bg-white p-2.5 rounded-xl border border-gray-200/80">
                                        <span className="font-bold text-gray-500 block text-[10px] uppercase">🏡 Native Address / Hometown</span>
                                        <span className="text-gray-800 font-medium">{nativeAddr}</span>
                                      </div>
                                    )}
                                    {noteText && (
                                      <div className="md:col-span-2 bg-amber-50/70 p-2.5 rounded-xl border border-amber-200/70">
                                        <span className="font-bold text-amber-900 block text-[10px] uppercase">✍️ Questions / Spiritual Notes</span>
                                        <span className="text-gray-800 font-medium">{noteText}</span>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* =========================================================================
              TAB 6: ENQUIRIES
              ========================================================================= */}
          {activeTab === "inquiries" && (
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-amber-200 shadow-sm space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <Mail className="w-5 h-5 text-amber-600" />
                  <span>Contact & Spiritual Inquiries</span>
                </h2>
                <span className="text-xs font-bold text-blue-800 bg-blue-100 px-2.5 py-1 rounded-full">
                  Total: {inquiries.length}
                </span>
              </div>

              {inquiries.length === 0 ? (
                <p className="text-xs text-gray-500 italic p-4 bg-amber-50/50 rounded-xl">No inquiries recorded yet.</p>
              ) : (
                <div className="space-y-3">
                  {inquiries.map((inq) => (
                    <div key={inq.id} className="p-4 rounded-2xl border border-gray-200 space-y-1.5 bg-stone-50/50">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-gray-900 text-sm">{inq.fullName || inq.name}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteInquiry(inq.id)}
                          className="text-[11px] font-bold text-rose-600 hover:text-rose-800 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                      <p className="text-xs text-gray-600">📱 {inq.phone} • ✉️ {inq.email}</p>
                      <p className="text-xs font-bold text-amber-950">Subject: {inq.subject}</p>
                      <p className="text-xs text-gray-700 bg-white p-2 rounded-lg border border-gray-100">{inq.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* =========================================================================
              TAB 7: QUIZ ATTENDED (Attendees Analytics & Participation)
              ========================================================================= */}
          {activeTab === "quiz-attendees" && (
            <div className="space-y-6">
              {/* Header Box */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-amber-200 shadow-sm space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100">
                  <div>
                    <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
                      <UserCheck className="w-6 h-6 text-purple-600" />
                      <span>Quiz Attendees & Participation Analytics</span>
                    </h2>
                    <p className="text-xs text-gray-500 mt-1">
                      Track who attended quizzes, daily/weekly/monthly stats, and manage attendee records.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-purple-800 bg-purple-100 px-3 py-1.5 rounded-full border border-purple-200">
                      Total Attendees: {quizAttendees.length}
                    </span>
                    {quizAttendees.length > 0 && (
                      <button
                        type="button"
                        disabled={isDeletingAttendees}
                        onClick={handleDeleteAllAttendees}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                      >
                        {isDeletingAttendees ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        Delete All ({quizAttendees.length})
                      </button>
                    )}
                  </div>
                </div>

                {/* 4 Cards: Total, Daily (Today), Weekly (Mon - Sun), Monthly (Whole Month) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Card 1: Total */}
                  <div className="p-5 rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50/50 border border-amber-200/90 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-800">Total Attended</span>
                      <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                        <Users className="w-4 h-4" />
                      </div>
                    </div>
                    <p className="text-3xl font-black text-amber-950 mt-2">{attendeeMetrics.total}</p>
                    <p className="text-[11px] text-amber-700 font-medium mt-1">All-time Quiz Players</p>
                  </div>

                  {/* Card 2: Daily (Today) */}
                  <div className="p-5 rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50/50 border border-blue-200/90 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-blue-800">Daily Attended</span>
                      <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                        <Calendar className="w-4 h-4" />
                      </div>
                    </div>
                    <p className="text-3xl font-black text-blue-950 mt-2">{attendeeMetrics.today}</p>
                    <p className="text-[11px] text-blue-700 font-medium mt-1">Today ({new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" })})</p>
                  </div>

                  {/* Card 3: Weekly (Monday to Sunday) */}
                  <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50/50 border border-emerald-200/90 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">Weekly Attended</span>
                      <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                        <CalendarDays className="w-4 h-4" />
                      </div>
                    </div>
                    <p className="text-3xl font-black text-emerald-950 mt-2">{attendeeMetrics.week}</p>
                    <p className="text-[11px] text-emerald-700 font-medium mt-1">
                      Mon – Sun ({attendeeMetrics.mondayStr} – {attendeeMetrics.sundayStr})
                    </p>
                  </div>

                  {/* Card 4: Monthly (Whole Month with Month Selector) */}
                  <div className="p-5 rounded-2xl bg-gradient-to-br from-purple-50 to-fuchsia-50/50 border border-purple-200/90 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-purple-800">Monthly Attended</span>
                      <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
                        <Award className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="flex items-baseline justify-between mt-2">
                      <p className="text-3xl font-black text-purple-950">{attendeeMetrics.month}</p>
                      <select
                        value={selectedMonth}
                        onChange={(e) => setSelectedMonth(e.target.value)}
                        className="text-[11px] font-bold px-2 py-1 rounded-lg border border-purple-200 bg-white text-purple-900 outline-none cursor-pointer"
                        title="Choose month"
                      >
                        {Array.from({ length: 12 }).map((_, idx) => {
                          const d = new Date();
                          d.setMonth(d.getMonth() - idx);
                          const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
                          const label = d.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
                          return (
                            <option key={val} value={val}>
                              {label}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <p className="text-[11px] text-purple-700 font-medium mt-1">
                      Whole {attendeeMetrics.monthName}
                    </p>
                  </div>
                </div>

                {/* Filter and Search Bar */}
                <div className="pt-2 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-stone-50/80 p-4 rounded-2xl border border-stone-200">
                  {/* Search Box */}
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={attendeeSearchQuery}
                      onChange={(e) => setAttendeeSearchQuery(e.target.value)}
                      placeholder="Search attendee by name, mobile number, or quiz..."
                      className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-white rounded-xl border border-gray-200 focus:border-purple-500 focus:ring-1 focus:ring-purple-400 outline-none"
                    />
                    {attendeeSearchQuery && (
                      <button
                        onClick={() => setAttendeeSearchQuery("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs font-bold"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {/* Filter by Period Tabs */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAttendeePeriodFilter("all")}
                      className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                        attendeePeriodFilter === "all"
                          ? "bg-purple-600 text-white shadow-xs"
                          : "bg-white text-gray-700 border border-gray-200 hover:bg-gray-100"
                      }`}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setAttendeePeriodFilter("today")}
                      className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                        attendeePeriodFilter === "today"
                          ? "bg-blue-600 text-white shadow-xs"
                          : "bg-white text-gray-700 border border-gray-200 hover:bg-gray-100"
                      }`}
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => setAttendeePeriodFilter("week")}
                      className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                        attendeePeriodFilter === "week"
                          ? "bg-emerald-600 text-white shadow-xs"
                          : "bg-white text-gray-700 border border-gray-200 hover:bg-gray-100"
                      }`}
                    >
                      This Week (Mon-Sun)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAttendeePeriodFilter("month")}
                      className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                        attendeePeriodFilter === "month"
                          ? "bg-purple-700 text-white shadow-xs"
                          : "bg-white text-gray-700 border border-gray-200 hover:bg-gray-100"
                      }`}
                    >
                      This Month
                    </button>
                    <button
                      type="button"
                      onClick={() => setAttendeePeriodFilter("custom")}
                      className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                        attendeePeriodFilter === "custom"
                          ? "bg-amber-600 text-white shadow-xs"
                          : "bg-white text-gray-700 border border-gray-200 hover:bg-gray-100"
                      }`}
                    >
                      Custom Date
                    </button>

                    {attendeePeriodFilter === "custom" && (
                      <input
                        type="date"
                        value={customDateFilter}
                        onChange={(e) => setCustomDateFilter(e.target.value)}
                        className="px-2 py-1 text-xs bg-white border border-gray-300 rounded-xl outline-none"
                      />
                    )}
                  </div>
                </div>

                {/* Attendees Details List (Below one after another) */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-gray-600 px-1">
                    <div className="flex flex-wrap items-center gap-3">
                      {filteredAttendees.length > 0 && (() => {
                        const filteredIds = filteredAttendees.map((a) => a.id).filter(Boolean);
                        const allSelected = filteredIds.length > 0 && filteredIds.every((id) => selectedAttendeeIds.includes(id));
                        return (
                          <button
                            type="button"
                            onClick={toggleSelectAllFilteredAttendees}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-gray-300 hover:border-purple-400 text-gray-800 cursor-pointer transition-colors"
                          >
                            {allSelected ? (
                              <CheckSquare className="w-4 h-4 text-purple-600" />
                            ) : (
                              <Square className="w-4 h-4 text-gray-400" />
                            )}
                            <span>{allSelected ? "Deselect All" : "Select All"}</span>
                          </button>
                        );
                      })()}
                      <span>Showing {filteredAttendees.length} of {quizAttendees.length} Attendees</span>
                      {selectedAttendeeIds.length > 0 && (
                        <button
                          type="button"
                          disabled={isDeletingAttendees}
                          onClick={handleDeleteSelectedAttendees}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold shadow-xs cursor-pointer transition-all"
                        >
                          {isDeletingAttendees ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                          Delete Selected ({selectedAttendeeIds.length})
                        </button>
                      )}
                    </div>
                    {(attendeeSearchQuery || attendeePeriodFilter !== "all" || attendeeQuizFilter !== "all" || customDateFilter) && (
                      <button
                        onClick={() => {
                          setAttendeeSearchQuery("");
                          setAttendeePeriodFilter("all");
                          setAttendeeQuizFilter("all");
                          setCustomDateFilter("");
                        }}
                        className="text-purple-600 hover:text-purple-800 cursor-pointer"
                      >
                        Reset All Filters
                      </button>
                    )}
                  </div>

                  {filteredAttendees.length === 0 ? (
                    <div className="text-center py-12 px-4 bg-amber-50/40 rounded-2xl border border-amber-200/60">
                      <UserCheck className="w-10 h-10 text-amber-500 mx-auto mb-2 opacity-60" />
                      <p className="text-sm font-bold text-gray-800">No Quiz Attendees Found</p>
                      <p className="text-xs text-gray-500 mt-1">
                        {quizAttendees.length === 0
                          ? "When seekers enter their name and mobile number to attend a quiz, their records and statistics will appear here automatically."
                          : "No attendees match your current search query or active filter."}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {filteredAttendees.map((att, idx) => {
                        const dateFormatted = att.attendedAt
                          ? new Date(att.attendedAt).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : att.date || "Recent";

                        const cleanPhone = (att.mobile || att.phone || "").replace(/\D/g, "");
                        const isSelected = Boolean(att.id && selectedAttendeeIds.includes(att.id));

                        return (
                          <div
                            key={att.id || idx}
                            className={`bg-white p-4 sm:p-5 rounded-2xl border shadow-xs hover:shadow-md transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                              isSelected ? "border-purple-500 ring-1 ring-purple-300 bg-purple-50/20" : "border-gray-200 hover:border-amber-300"
                            }`}
                          >
                            {/* Left: Checkbox, Avatar, Name, Mobile, Quiz */}
                            <div className="flex items-start gap-3.5">
                              {att.id && (
                                <button
                                  type="button"
                                  onClick={() => toggleAttendeeSelection(att.id)}
                                  className="mt-2.5 shrink-0 text-gray-400 hover:text-purple-600 cursor-pointer"
                                  title={isSelected ? "Unselect attendee" : "Select attendee"}
                                  aria-label={isSelected ? "Unselect attendee" : "Select attendee"}
                                >
                                  {isSelected ? (
                                    <CheckSquare className="w-5 h-5 text-purple-600" />
                                  ) : (
                                    <Square className="w-5 h-5" />
                                  )}
                                </button>
                              )}
                              <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-purple-600 to-amber-500 text-white font-black text-base flex items-center justify-center shrink-0 shadow-xs">
                                {(att.name || "A").charAt(0).toUpperCase()}
                              </div>
                              <div className="space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-bold text-gray-900 text-sm sm:text-base">
                                    {att.name || "Unnamed Attendee"}
                                  </span>
                                  {att.status === "Completed" ? (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                                      Completed
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                                      Attended / Started
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-3 text-xs text-gray-600 flex-wrap">
                                  {att.mobile || att.phone ? (
                                    <span className="flex items-center gap-1 font-semibold text-gray-800">
                                      <Phone className="w-3.5 h-3.5 text-emerald-600" />
                                      {att.mobile || att.phone}
                                      {cleanPhone && (
                                        <a
                                          href={`https://wa.me/${cleanPhone}`}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 hover:bg-emerald-100"
                                        >
                                          WhatsApp
                                        </a>
                                      )}
                                    </span>
                                  ) : (
                                    <span className="text-gray-400 italic">No mobile number provided</span>
                                  )}

                                  <span className="text-gray-300">•</span>
                                  <span className="text-gray-600">
                                    Quiz: <strong className="text-gray-800">{att.quizTitle || "Vedic Quiz"}</strong>
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Right: Score, Date, Actions (Edit & Delete) */}
                            <div className="flex items-center justify-between md:justify-end gap-4 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-gray-100">
                              <div className="text-left md:text-right">
                                <p className="text-xs font-bold text-purple-900">
                                  Score: {att.score !== undefined ? Math.min(att.totalMarks || 50, att.score) : "—"} / {att.totalMarks || 50}
                                  {att.percentage !== undefined && (
                                    <span className="ml-1 text-[11px] text-purple-700">({Math.min(100, Math.round(Number(att.percentage)))}%)</span>
                                  )}
                                </p>
                                <p className="text-[11px] text-gray-500 font-medium flex items-center gap-1 md:justify-end mt-0.5">
                                  <Clock className="w-3 h-3 text-gray-400" />
                                  {dateFormatted}
                                </p>
                              </div>

                              <div className="flex items-center gap-1.5">
                                {/* Edit Option */}
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditAttendee(att)}
                                  className="p-2 rounded-xl text-amber-700 hover:bg-amber-100 hover:text-amber-900 border border-amber-200 cursor-pointer transition-colors"
                                  title="Edit Attendee Details"
                                >
                                  <Edit className="w-4 h-4" />
                                </button>

                                {/* Delete Option */}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAttendee(att.id)}
                                  className="p-2 rounded-xl text-rose-600 hover:bg-rose-100 hover:text-rose-800 border border-rose-200 cursor-pointer transition-colors"
                                  title="Delete Attendee Record"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

        </div>
      </main>

      {/* =========================================================================
          MODAL: EDIT QUIZ ATTENDEE (Edit Name, Mobile, Quiz, Score)
          ========================================================================= */}
      {editingAttendee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full border-2 border-purple-400 shadow-2xl relative space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="text-lg font-black text-gray-900 flex items-center gap-2">
                <Edit className="w-5 h-5 text-purple-600" />
                <span>Edit Attendee Details</span>
              </h3>
              <button
                type="button"
                onClick={() => setEditingAttendee(null)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs sm:text-sm">
              <div>
                <label className="block font-bold text-gray-700 mb-1">Attendee Name *</label>
                <input
                  type="text"
                  value={editAttendeeName}
                  onChange={(e) => setEditAttendeeName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 focus:border-purple-500 focus:ring-1 focus:ring-purple-400 outline-none font-semibold text-gray-900"
                  placeholder="Full Name"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Mobile / WhatsApp Number *</label>
                <input
                  type="text"
                  value={editAttendeeMobile}
                  onChange={(e) => setEditAttendeeMobile(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 focus:border-purple-500 focus:ring-1 focus:ring-purple-400 outline-none font-semibold text-gray-900"
                  placeholder="+91 98765 43210"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Quiz Title</label>
                <input
                  type="text"
                  value={editAttendeeQuizTitle}
                  onChange={(e) => setEditAttendeeQuizTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 focus:border-purple-500 focus:ring-1 focus:ring-purple-400 outline-none text-gray-900"
                  placeholder="Quiz Title"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Score</label>
                <input
                  type="number"
                  value={editAttendeeScore}
                  onChange={(e) => setEditAttendeeScore(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 focus:border-purple-500 focus:ring-1 focus:ring-purple-400 outline-none text-gray-900"
                  placeholder="Score"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setEditingAttendee(null)}
                className="px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEditAttendee}
                className="px-5 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl shadow-xs cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 0: QUIZ QUESTIONS MANAGER (View, Add, Edit, Delete Question by Question)
          ========================================================================= */}
      {activeManagingQuiz && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <div className="bg-white rounded-3xl p-5 sm:p-8 max-w-4xl w-full max-h-[92vh] flex flex-col justify-between border-2 border-amber-400 shadow-2xl relative my-auto">
            
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-amber-200 shrink-0">
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                  Quiz Questions Manager
                </span>
                <h3 className="text-lg sm:text-xl font-black text-gray-900 mt-1">
                  {activeManagingQuiz.title?.en}
                </h3>
                <p className="text-xs text-gray-500">
                  {activeManagingQuiz.questions?.length || 0} Total Questions • Click any question to edit or delete it
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenAddNewQuestion}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Question</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveManagingQuiz(null);
                    setEditingQuestionIndex(null);
                    setIsAddingNewQuestion(false);
                  }}
                  className="p-1.5 rounded-full text-gray-500 hover:bg-gray-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Content: Form vs Questions List */}
            <div className="overflow-y-auto py-4 space-y-4 grow pr-1">

              {/* Upload / Apply 1 Common Image Across All Questions in This Quiz */}
              <div className="p-4 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-orange-50/70 to-amber-50 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs sm:text-sm font-black text-amber-950 flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4 text-amber-700" />
                      <span>Upload Image for All Questions in This Quiz</span>
                    </h4>
                    <p className="text-[11px] text-amber-900/80">
                      Upload or pick one image to apply across all {activeManagingQuiz.questions?.length || 0} questions at once. You can still change any individual question&apos;s image separately below.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="relative w-24 h-16 rounded-xl overflow-hidden border border-amber-300 bg-stone-900 shrink-0 flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveImageUrlByTag(
                        bulkQuizImageTag ||
                          activeManagingQuiz.defaultQuestionImage ||
                          activeManagingQuiz.questions?.[0]?.imageUrl ||
                          activeManagingQuiz.image
                      )}
                      alt="All questions preview"
                      className="w-full h-full object-contain"
                    />
                  </div>

                  <div className="grow space-y-2 w-full">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow-sm">
                        {bulkImageUploading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {bulkImageUploading
                            ? "Uploading & Applying..."
                            : "Upload Image for All Questions"}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={bulkImageUploading}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleBulkUploadQuizImage(f);
                            e.currentTarget.value = "";
                          }}
                          className="hidden"
                        />
                      </label>

                      <span className="text-[11px] text-gray-500 font-semibold">or pick from library:</span>

                      <select
                        value={bulkQuizImageTag}
                        onChange={(e) => setBulkQuizImageTag(e.target.value)}
                        className="px-2.5 py-1.5 rounded-xl border border-amber-300 text-xs font-mono bg-white text-amber-950"
                      >
                        {imageAssets.map((asset) => (
                          <option key={asset.id} value={asset.name}>
                            {asset.name} ({asset.title.slice(0, 22)})
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => applyImageToAllQuestionsInQuiz(bulkQuizImageTag)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                      >
                        Apply to All
                      </button>
                    </div>

                    {bulkImageNotice && (
                      <p className="text-[11px] font-bold text-emerald-800 bg-emerald-100/80 border border-emerald-300 px-3 py-1.5 rounded-lg">
                        ✓ {bulkImageNotice}
                      </p>
                    )}
                  </div>
                </div>
              </div>
              
              {/* Question Add / Edit Form */}
              {(isAddingNewQuestion || editingQuestionIndex !== null) ? (
                <div className="p-5 rounded-2xl bg-amber-50/70 border-2 border-amber-400 space-y-4 animate-fade-in">
                  <div className="flex items-center justify-between border-b border-amber-200 pb-2">
                    <h4 className="text-sm font-bold text-amber-950 flex items-center gap-2">
                      <Edit className="w-4 h-4 text-amber-700" />
                      <span>{isAddingNewQuestion ? "Add New Question" : `Edit Question #${editingQuestionIndex! + 1}`}</span>
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQuestionIndex(null);
                        setIsAddingNewQuestion(false);
                      }}
                      className="text-xs font-bold text-gray-500 hover:text-gray-800"
                    >
                      Cancel
                    </button>
                  </div>

                  {/* Hindi & English Question Text */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-800">Question in English *</label>
                      <textarea
                        rows={2}
                        value={questionFormData.question.en}
                        onChange={(e) => setQuestionFormData({
                          ...questionFormData,
                          question: { ...questionFormData.question, en: e.target.value }
                        })}
                        placeholder="e.g. According to Bhagavad-gita, what is the soul?"
                        className="w-full p-2.5 rounded-xl border border-gray-200 text-xs bg-white focus:ring-1 focus:ring-amber-500 outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-800">Question in Hindi *</label>
                      <textarea
                        rows={2}
                        value={questionFormData.question.hi}
                        onChange={(e) => setQuestionFormData({
                          ...questionFormData,
                          question: { ...questionFormData.question, hi: e.target.value }
                        })}
                        placeholder="उदा. भगवद्गीता के अनुसार आत्मा का क्या स्वभाव है?"
                        className="w-full p-2.5 rounded-xl border border-gray-200 text-xs bg-white focus:ring-1 focus:ring-amber-500 outline-none"
                      />
                    </div>
                  </div>

                  {/* 4 Options Grid */}
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-gray-800">4 Answer Options & Mark Correct Option:</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(['A', 'B', 'C', 'D'] as const).map((opt) => (
                        <div key={opt} className={`p-3 rounded-xl border ${questionFormData.correctAnswer === opt ? "bg-emerald-50 border-emerald-500 ring-1 ring-emerald-400" : "bg-white border-gray-200"}`}>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="w-5 h-5 rounded-full bg-amber-600 text-white font-bold text-xs flex items-center justify-center">
                              {opt}
                            </span>
                            <label className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 cursor-pointer">
                              <input
                                type="radio"
                                name="correctOptionRadio"
                                checked={questionFormData.correctAnswer === opt}
                                onChange={() => setQuestionFormData({ ...questionFormData, correctAnswer: opt })}
                                className="accent-emerald-600 cursor-pointer"
                              />
                              <span>Correct Answer</span>
                            </label>
                          </div>
                          <input
                            type="text"
                            value={questionFormData.options[opt].en}
                            onChange={(e) => setQuestionFormData({
                              ...questionFormData,
                              options: {
                                ...questionFormData.options,
                                [opt]: { ...questionFormData.options[opt], en: e.target.value }
                              }
                            })}
                            placeholder={`Option ${opt} (English)`}
                            className="w-full p-2 rounded-lg border border-gray-200 text-xs mb-1.5 bg-white"
                          />
                          <input
                            type="text"
                            value={questionFormData.options[opt].hi}
                            onChange={(e) => setQuestionFormData({
                              ...questionFormData,
                              options: {
                                ...questionFormData.options,
                                [opt]: { ...questionFormData.options[opt], hi: e.target.value }
                              }
                            })}
                            placeholder={`विकल्प ${opt} (हिन्दी)`}
                            className="w-full p-2 rounded-lg border border-gray-200 text-xs bg-white"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Question Image (Image Name Tag e.g. Krishna, Rama, Vishnu, Temple or Direct Upload) */}
                  <div className="p-3.5 rounded-2xl border border-amber-200 bg-amber-50/40 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5 text-amber-700" />
                        <span>Question Illustration Image (Select Tag or Upload)</span>
                      </label>
                      <span className="text-[10px] text-amber-800 font-semibold">Recommended: 800 × 500 px (16:9)</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                      <div className="sm:col-span-3">
                        <div className="relative w-full h-20 rounded-xl overflow-hidden border border-amber-300 bg-stone-900 flex items-center justify-center">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={resolveImageUrlByTag(questionFormData.imageUrl)}
                            alt="Question preview"
                            className="w-full h-full object-contain"
                          />
                        </div>
                      </div>

                      <div className="sm:col-span-9 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs text-gray-700 font-semibold">Pick Image Tag:</span>
                          <select
                            value={questionFormData.imageUrl || "krishna"}
                            onChange={(e) => setQuestionFormData({ ...questionFormData, imageUrl: e.target.value })}
                            className="px-2.5 py-1 rounded-lg border border-amber-300 text-xs font-mono bg-white text-amber-950"
                          >
                            {imageAssets.map((asset) => (
                              <option key={asset.id} value={asset.name}>
                                {asset.name} ({asset.title.slice(0, 22)})
                              </option>
                            ))}
                          </select>

                          <span className="text-xs text-gray-400">or type tag/URL:</span>
                          <input
                            type="text"
                            value={questionFormData.imageUrl || ""}
                            onChange={(e) => setQuestionFormData({ ...questionFormData, imageUrl: e.target.value })}
                            placeholder="e.g. krishna, rama, or URL"
                            className="px-2.5 py-1 rounded-lg border border-gray-200 text-xs flex-1 min-w-[120px] bg-white"
                          />
                        </div>

                        <div className="flex items-center gap-2">
                          <label className="px-3 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold cursor-pointer inline-flex items-center gap-1">
                            <Upload className="w-3 h-3 text-amber-700" />
                            <span>Upload & Auto-resize for this Question</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => e.target.files?.[0] && handleQuestionImageUpload(e.target.files[0])}
                              className="hidden"
                            />
                          </label>
                          <span className="text-[10px] text-gray-500">Auto-scales to 800 × 500 px and saves to library</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Explanation & Points */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-xs font-bold text-gray-800">Explanation Note (Hindi / English)</label>
                      <input
                        type="text"
                        value={questionFormData.explanation.hi}
                        onChange={(e) => setQuestionFormData({
                          ...questionFormData,
                          explanation: { ...questionFormData.explanation, hi: e.target.value, en: questionFormData.explanation.en || e.target.value }
                        })}
                        placeholder="उदा. अध्याय 2 श्लोक 20 के अनुसार आत्मा शाश्वत है।"
                        className="w-full p-2 rounded-xl border border-gray-200 text-xs bg-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-800">Points Awarded</label>
                      <input
                        type="number"
                        min={1}
                        value={questionFormData.points}
                        onChange={(e) => setQuestionFormData({ ...questionFormData, points: Number(e.target.value) || 10 })}
                        className="w-full p-2 rounded-xl border border-gray-200 text-xs bg-white"
                      />
                    </div>
                  </div>

                  {/* Save Question Actions */}
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQuestionIndex(null);
                        setIsAddingNewQuestion(false);
                      }}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-gray-700 bg-gray-100 hover:bg-gray-200"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveQuestion}
                      className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-md cursor-pointer"
                    >
                      Save Question
                    </button>
                  </div>
                </div>
              ) : null}

              {/* List of Current Questions */}
              {(!activeManagingQuiz.questions || activeManagingQuiz.questions.length === 0) ? (
                <div className="p-8 text-center text-gray-500 italic bg-stone-50 rounded-2xl border border-gray-200">
                  No questions in this quiz yet. Click "+ Add Question" above to add the first question.
                </div>
              ) : (
                <div className="space-y-3">
                  {activeManagingQuiz.questions.map((q: any, idx: number) => (
                    <div
                      key={idx}
                      className="p-4 rounded-2xl border border-gray-200 bg-stone-50/70 hover:bg-white hover:border-amber-300 transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs"
                    >
                      <div className="flex items-start gap-3 grow">
                        <div className="relative w-14 h-10 rounded-lg overflow-hidden border border-amber-200 bg-stone-900 shrink-0 mt-0.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={resolveImageUrlByTag(q.imageUrl || activeManagingQuiz.defaultQuestionImage)}
                            alt={`Q${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="space-y-1.5 grow">
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-amber-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <span className="text-xs font-black text-gray-900 line-clamp-1">
                              {q.question?.hi || q.question?.en}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
                              Correct: Option {q.correctAnswer}
                            </span>
                          </div>
                          <p className="text-xs text-gray-500 italic pl-8 line-clamp-1">
                            {q.question?.en}
                          </p>
                          <div className="pl-8 text-[11px] text-gray-600 flex flex-wrap gap-2 pt-0.5">
                            <span className="bg-white px-2 py-0.5 rounded border border-gray-200">A: {q.options?.A?.hi || q.options?.A?.en}</span>
                            <span className="bg-white px-2 py-0.5 rounded border border-gray-200">B: {q.options?.B?.hi || q.options?.B?.en}</span>
                            <span className="bg-white px-2 py-0.5 rounded border border-gray-200">C: {q.options?.C?.hi || q.options?.C?.en}</span>
                            <span className="bg-white px-2 py-0.5 rounded border border-gray-200">D: {q.options?.D?.hi || q.options?.D?.en}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => handleOpenEditQuestion(idx)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 flex items-center gap-1 cursor-pointer"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(idx)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-100 cursor-pointer"
                          title="Delete Question"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

            </div>

            {/* Footer */}
            <div className="pt-3 border-t border-gray-200 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveManagingQuiz(null);
                  setEditingQuestionIndex(null);
                  setIsAddingNewQuestion(false);
                }}
                className="px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm bg-gray-900 hover:bg-black text-white shadow-sm cursor-pointer"
              >
                Close & Return
              </button>
            </div>

          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 1: EDIT QUIZ AUDIO SETTINGS (Requirement 2: Responsive Modal with Pinned Header & Footer)
          ========================================================================= */}
      {editingQuizAudio && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/70 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-lg w-full max-h-[92dvh] sm:max-h-[85vh] flex flex-col border-2 border-amber-400 shadow-2xl relative my-auto overflow-hidden">
            
            {/* Sticky Pinned Header */}
            <div className="p-4 sm:p-6 pb-3 sm:pb-4 border-b border-gray-100 flex items-center justify-between shrink-0 bg-white">
              <div>
                <h3 className="text-base sm:text-lg font-black text-gray-900 flex items-center gap-2">
                  <Music className="w-4 h-4 text-amber-600" />
                  <span>Custom Audio Settings</span>
                </h3>
                <p className="text-xs text-amber-800 font-semibold truncate max-w-xs">{editingQuizAudio.title?.en}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingQuizAudio(null)}
                className="p-1.5 rounded-full text-gray-500 hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Modal Content */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">

            {/* Background Music */}
            <div className="space-y-1 bg-amber-50/60 p-3 rounded-2xl border border-amber-200">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-gray-800">Background Music</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => togglePlayAudioPreview(editBgMusicUrl, editBgMusicVolume)}
                    className="text-xs font-bold text-amber-700 flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    {playingPreviewUrl === editBgMusicUrl ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{playingPreviewUrl === editBgMusicUrl ? "Stop" : "Test Audio"}</span>
                  </button>
                  {editBgMusicUrl && (
                    <button
                      type="button"
                      onClick={() => handleClearAudio("edit-bg")}
                      className="text-[10px] text-rose-600 hover:text-rose-800 font-bold cursor-pointer"
                      title="Clear/delete music"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <select
                value={editBgMusicUrl}
                onChange={(e) => setEditBgMusicUrl(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-gray-200 text-xs bg-white"
              >
                <option value="/audio/bg-music.mp3">Divine Flute (Default)</option>
                <option value="https://assets.mixkit.co/music/preview/mixkit-serene-view-443.mp3">Sacred Sitar & Bells</option>
                <option value="https://assets.mixkit.co/music/preview/mixkit-meditation-flute-247.mp3">Ambient Flute</option>
              </select>
              <div className="pt-1">
                <label className="text-[10px] text-gray-500 font-semibold block">Or Upload MP3/WAV from Computer:</label>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={(e) => e.target.files?.[0] && handleAudioUpload(e.target.files[0], "edit-bg")}
                  className="text-[10px] text-gray-500 file:mr-2 file:py-1 file:px-2 file:rounded-md file:border-0 file:text-[10px] file:bg-amber-100 file:text-amber-800 cursor-pointer"
                />
              </div>
            </div>

            {/* Right Answer Sound */}
            <div className="space-y-1 bg-emerald-50/60 p-3 rounded-2xl border border-emerald-200">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-emerald-900">Right Answer Sound</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => togglePlayAudioPreview(editCorrectSoundUrl)}
                    className="text-xs font-bold text-emerald-700 flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    {playingPreviewUrl === editCorrectSoundUrl ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{playingPreviewUrl === editCorrectSoundUrl ? "Stop" : "Test Sound"}</span>
                  </button>
                  {editCorrectSoundUrl && (
                    <button
                      type="button"
                      onClick={() => handleClearAudio("edit-correct")}
                      className="text-[10px] text-rose-600 hover:text-rose-800 font-bold cursor-pointer"
                      title="Clear sound"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <select
                value={editCorrectSoundUrl}
                onChange={(e) => setEditCorrectSoundUrl(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-gray-200 text-xs bg-white"
              >
                <option value="/audio/correct.mp3">Harinam Chime (Default)</option>
                <option value="https://assets.mixkit.co/active_storage/sfx/2019/2019-preview.mp3">Temple Bell Ding</option>
                <option value="https://assets.mixkit.co/active_storage/sfx/1435/1435-preview.mp3">Celestial Flute Note</option>
              </select>
              <div className="pt-1">
                <label className="text-[10px] text-gray-500 font-semibold block">Or Upload Sound File:</label>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={(e) => e.target.files?.[0] && handleAudioUpload(e.target.files[0], "edit-correct")}
                  className="text-[10px] text-gray-500 file:mr-2 file:py-1 file:px-2 file:rounded-md file:border-0 file:text-[10px] file:bg-emerald-100 file:text-emerald-800 cursor-pointer"
                />
              </div>
            </div>

            {/* Wrong Answer Sound */}
            <div className="space-y-1 bg-rose-50/60 p-3 rounded-2xl border border-rose-200">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-rose-900">Wrong Answer Sound</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => togglePlayAudioPreview(editWrongSoundUrl)}
                    className="text-xs font-bold text-rose-700 flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    {playingPreviewUrl === editWrongSoundUrl ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{playingPreviewUrl === editWrongSoundUrl ? "Stop" : "Test Sound"}</span>
                  </button>
                  {editWrongSoundUrl && (
                    <button
                      type="button"
                      onClick={() => handleClearAudio("edit-wrong")}
                      className="text-[10px] text-rose-600 hover:text-rose-800 font-bold cursor-pointer"
                      title="Clear sound"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <select
                value={editWrongSoundUrl}
                onChange={(e) => setEditWrongSoundUrl(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-gray-200 text-xs bg-white"
              >
                <option value="/audio/wrong.mp3">Soft Temple Gong (Default)</option>
                <option value="https://assets.mixkit.co/active_storage/sfx/2955/2955-preview.mp3">Deep Resonance Bell</option>
                <option value="https://assets.mixkit.co/active_storage/sfx/2578/2578-preview.mp3">Low Meditation Tone</option>
              </select>
              <div className="pt-1">
                <label className="text-[10px] text-gray-500 font-semibold block">Or Upload Sound File:</label>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={(e) => e.target.files?.[0] && handleAudioUpload(e.target.files[0], "edit-wrong")}
                  className="text-[10px] text-gray-500 file:mr-2 file:py-1 file:px-2 file:rounded-md file:border-0 file:text-[10px] file:bg-rose-100 file:text-rose-800 cursor-pointer"
                />
              </div>
            </div>

            {/* Volume Control (BGM Only) */}
            <div className="space-y-1 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-700">Background Music Volume: {Math.round(editBgMusicVolume * 100)}%</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={editBgMusicVolume}
                  onChange={(e) => setEditBgMusicVolume(parseFloat(e.target.value))}
                  className="w-48 accent-amber-600"
                />
              </div>
              <p className="text-[10px] text-gray-500">Applies only to background music; Right &amp; Wrong answer sounds play at full volume.</p>
            </div>

            </div>

            {/* Sticky Pinned Footer (Always visible on mobile & desktop) */}
            <div className="p-3 sm:p-4 border-t border-gray-100 bg-stone-50/90 flex items-center justify-end gap-2.5 shrink-0 shadow-xs">
              <button
                type="button"
                onClick={() => setEditingQuizAudio(null)}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-gray-700 hover:bg-gray-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveQuizAudio}
                className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black text-white bg-amber-600 hover:bg-amber-700 shadow-md cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Save Audio for this Quiz</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL: EDIT QUIZ NAME & DETAILS (Requirement 1: Responsive Modal with Pinned Header, Scrolling Body & Pinned Submit Button)
          ========================================================================= */}
      {editingQuizDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/70 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-xl w-full max-h-[92dvh] sm:max-h-[88vh] flex flex-col border-2 border-amber-400 shadow-2xl relative my-auto overflow-hidden">
            
            {/* Sticky Pinned Header */}
            <div className="p-4 sm:p-6 pb-3 sm:pb-4 border-b border-gray-100 flex items-center justify-between shrink-0 bg-white">
              <div>
                <h3 className="text-base sm:text-lg font-black text-gray-900 flex items-center gap-2">
                  <Edit className="w-4 h-4 text-amber-600" />
                  <span>Edit Quiz Name & Details</span>
                </h3>
                <p className="text-xs text-amber-800 font-medium">Update title, description, category, banner, and sounds</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingQuizDetails(null)}
                className="p-1.5 rounded-full text-gray-500 hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Modal Content (Touch-friendly scrolling for mobile and desktop) */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Quiz Title (English) *</label>
                <input
                  type="text"
                  value={editQuizTitleEn}
                  onChange={(e) => setEditQuizTitleEn(e.target.value)}
                  placeholder="e.g. Bhagavad-gita Wisdom Challenge"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Quiz Title (Hindi)</label>
                <input
                  type="text"
                  value={editQuizTitleHi}
                  onChange={(e) => setEditQuizTitleHi(e.target.value)}
                  placeholder="उदा. श्रीमद्भगवद्गीता ज्ञान प्रश्नोत्तरी"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Category</label>
                  <input
                    type="text"
                    value={editQuizCategory}
                    onChange={(e) => setEditQuizCategory(e.target.value)}
                    placeholder="e.g. Bhagavad-gita"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Timer per Question (Seconds)</label>
                  <select
                    value={editQuizTimerSeconds}
                    onChange={(e) => setEditQuizTimerSeconds(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs bg-white"
                  >
                    <option value={10}>10 Seconds (Standard)</option>
                    <option value={15}>15 Seconds (Relaxed)</option>
                    <option value={20}>20 Seconds (Deep Study)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Short Description (English)</label>
                <textarea
                  rows={2}
                  value={editQuizDescEn}
                  onChange={(e) => setEditQuizDescEn(e.target.value)}
                  placeholder="Brief description for catalog card..."
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Short Description (Hindi)</label>
                <textarea
                  rows={2}
                  value={editQuizDescHi}
                  onChange={(e) => setEditQuizDescHi(e.target.value)}
                  placeholder="संक्षिप्त विवरण..."
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>

              {/* Thumbnail / Banner Image from Library */}
              <div className="p-3 bg-amber-50/50 rounded-2xl border border-amber-200 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-amber-950">Thumbnail Banner (Select from Banner Library)</label>
                  <span className="text-[10px] text-gray-500">1200 × 675 px (16:9)</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="relative w-20 h-14 rounded-lg overflow-hidden border border-amber-300 bg-stone-900 shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveImageUrlByTag(editQuizImage)}
                      alt="Thumbnail"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="flex-1 space-y-1">
                    <select
                      value={editQuizImage}
                      onChange={(e) => setEditQuizImage(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs bg-white font-mono"
                    >
                      {imageAssets.map((asset) => (
                        <option key={asset.id} value={asset.name}>
                          {asset.name} ({asset.title.slice(0, 25)})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={editQuizImage}
                      onChange={(e) => setEditQuizImage(e.target.value)}
                      placeholder="Or enter image tag/URL"
                      className="w-full px-2.5 py-1 rounded-lg border border-gray-200 text-xs bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Individual Audio Settings inside Edit Quiz Details */}
              <div className="p-3 bg-gradient-to-r from-amber-50 to-orange-50 rounded-2xl border border-amber-200 space-y-3">
                <div className="flex items-center gap-2">
                  <Music className="w-4 h-4 text-amber-700" />
                  <span className="text-xs font-black text-amber-950 uppercase tracking-wider">
                    Quiz Audio & Sounds Selection
                  </span>
                </div>

                <div className="space-y-2">
                  {/* Select Background Music */}
                  <div>
                    <div className="flex items-center justify-between mb-0.5">
                      <label className="text-[11px] font-bold text-gray-700">Background Music Track</label>
                      <button
                        type="button"
                        onClick={() => togglePlayAudioPreview(editBgMusicUrl, editBgMusicVolume)}
                        className="text-[10px] text-amber-700 hover:underline font-bold flex items-center gap-1 cursor-pointer"
                      >
                        {playingPreviewUrl === editBgMusicUrl ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                        <span>{playingPreviewUrl === editBgMusicUrl ? "Stop" : "Test"}</span>
                      </button>
                    </div>
                    <select
                      value={editBgMusicUrl}
                      onChange={(e) => setEditBgMusicUrl(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs bg-white"
                    >
                      <option value="">No Background Music (Mute)</option>
                      {bgTracks.map((trk) => (
                        <option key={trk.id} value={trk.url}>
                          {trk.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Select Right Answer Sound */}
                  <div>
                    <div className="flex items-center justify-between mb-0.5">
                      <label className="text-[11px] font-bold text-gray-700">Right Answer Sound FX</label>
                      <button
                        type="button"
                        onClick={() => togglePlayAudioPreview(editCorrectSoundUrl)}
                        className="text-[10px] text-emerald-700 hover:underline font-bold flex items-center gap-1 cursor-pointer"
                      >
                        {playingPreviewUrl === editCorrectSoundUrl ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                        <span>{playingPreviewUrl === editCorrectSoundUrl ? "Stop" : "Test"}</span>
                      </button>
                    </div>
                    <select
                      value={editCorrectSoundUrl}
                      onChange={(e) => setEditCorrectSoundUrl(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs bg-white"
                    >
                      {correctSounds.map((snd) => (
                        <option key={snd.id} value={snd.url}>
                          {snd.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Select Wrong Answer Sound */}
                  <div>
                    <div className="flex items-center justify-between mb-0.5">
                      <label className="text-[11px] font-bold text-gray-700">Wrong Answer Sound FX</label>
                      <button
                        type="button"
                        onClick={() => togglePlayAudioPreview(editWrongSoundUrl)}
                        className="text-[10px] text-rose-700 hover:underline font-bold flex items-center gap-1 cursor-pointer"
                      >
                        {playingPreviewUrl === editWrongSoundUrl ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                        <span>{playingPreviewUrl === editWrongSoundUrl ? "Stop" : "Test"}</span>
                      </button>
                    </div>
                    <select
                      value={editWrongSoundUrl}
                      onChange={(e) => setEditWrongSoundUrl(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs bg-white"
                    >
                      {wrongSounds.map((snd) => (
                        <option key={snd.id} value={snd.url}>
                          {snd.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Sticky Pinned Footer (Always 100% visible on mobile and desktop, never cut off) */}
            <div className="p-3 sm:p-4 border-t border-gray-100 bg-stone-50/90 flex items-center justify-end gap-2.5 shrink-0 shadow-xs">
              <button
                type="button"
                onClick={() => setEditingQuizDetails(null)}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-gray-700 hover:bg-gray-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveQuizDetails}
                className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black text-white bg-amber-600 hover:bg-amber-700 shadow-md cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Save Quiz Details</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 2: ADD/EDIT ONGOING COURSE (Responsive Modal with Pinned Header & Sticky Footer)
          ========================================================================= */}
      {showOngoingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/70 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-xl w-full max-h-[92dvh] sm:max-h-[88vh] flex flex-col border-2 border-amber-400 shadow-2xl relative my-auto overflow-hidden">
            
            {/* Sticky Pinned Header */}
            <div className="p-4 sm:p-6 pb-3 sm:pb-4 border-b border-gray-100 flex items-center justify-between shrink-0 bg-white">
              <h3 className="text-base sm:text-lg font-black text-gray-900 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-amber-600" />
                <span>{editingOngoingId ? "Edit Ongoing Course" : "Add New Ongoing Course"}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowOngoingModal(false)}
                className="p-1.5 rounded-full text-gray-500 hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Modal Content */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Title (English) *</label>
                <input
                  type="text"
                  value={ongoingTitleEn}
                  onChange={(e) => setOngoingTitleEn(e.target.value)}
                  placeholder="e.g. Bhagavad-gītā Unveiled"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Title (Hindi)</label>
                <input
                  type="text"
                  value={ongoingTitleHi}
                  onChange={(e) => setOngoingTitleHi(e.target.value)}
                  placeholder="e.g. श्रीमद्भगवद्गीता का रहस्य"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Instructor / Speaker (English)</label>
                <input
                  type="text"
                  value={ongoingInstructor}
                  onChange={(e) => setOngoingInstructor(e.target.value)}
                  placeholder="e.g. H.G. Gauranga Das"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Instructor / Speaker (Hindi)</label>
                <input
                  type="text"
                  value={ongoingInstructorHi}
                  onChange={(e) => setOngoingInstructorHi(e.target.value)}
                  placeholder="उदा. माधव चरण दास"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Date / Day (English)</label>
                <input
                  type="text"
                  value={ongoingDate}
                  onChange={(e) => setOngoingDate(e.target.value)}
                  placeholder="e.g. Every Sunday"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Date / Day (Hindi)</label>
                <input
                  type="text"
                  value={ongoingDateHi}
                  onChange={(e) => setOngoingDateHi(e.target.value)}
                  placeholder="उदा. हर रविवार"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Timing (English)</label>
                <input
                  type="text"
                  value={ongoingTime}
                  onChange={(e) => setOngoingTime(e.target.value)}
                  placeholder="06:00 PM – 07:30 PM IST"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Timing (Hindi)</label>
                <input
                  type="text"
                  value={ongoingTimeHi}
                  onChange={(e) => setOngoingTimeHi(e.target.value)}
                  placeholder="उदा. शाम 07:00 – 08:30 बजे"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Attendance Mode</label>
                <select
                  value={ongoingMode}
                  onChange={(e) => setOngoingMode(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs bg-white"
                >
                  <option value="Both">Online and Offline</option>
                  <option value="Online">Online Only</option>
                  <option value="Offline">Offline Only</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Status</label>
                <select
                  value={ongoingStatus}
                  onChange={(e) => setOngoingStatus(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs bg-white"
                >
                  <option value="Ongoing">Ongoing</option>
                  <option value="Upcoming">Upcoming</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Pricing Access</label>
                <div className="flex items-center gap-3 pt-1">
                  <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                    <input
                      type="radio"
                      name="pricing"
                      checked={!ongoingIsPaid}
                      onChange={() => setOngoingIsPaid(false)}
                    />
                    <span>Free Access</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                    <input
                      type="radio"
                      name="pricing"
                      checked={ongoingIsPaid}
                      onChange={() => setOngoingIsPaid(true)}
                    />
                    <span>Paid Masterclass</span>
                  </label>
                </div>
              </div>
              {ongoingIsPaid && (
                <div className="space-y-2">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Fee Amount</label>
                    <input
                      type="text"
                      value={ongoingPrice}
                      onChange={(e) => setOngoingPrice(e.target.value)}
                      placeholder="e.g. ₹499"
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-emerald-800 mb-1">
                      Course-Specific UPI ID (Optional — leave blank for Global PhonePe Business QR)
                    </label>
                    <input
                      type="text"
                      value={ongoingCustomUpiId}
                      onChange={(e) => setOngoingCustomUpiId(e.target.value)}
                      placeholder="Leave blank to use global PhonePe Business UPI / QR"
                      className="w-full px-3 py-1.5 rounded-xl border border-emerald-200 text-xs font-mono"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center justify-between gap-3">
              <label className="flex items-center gap-2.5 text-xs font-bold text-amber-950 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={ongoingIsCertificate}
                  onChange={(e) => setOngoingIsCertificate(e.target.checked)}
                  className="w-4 h-4 accent-amber-600 rounded cursor-pointer"
                />
                <span>🏆 Certificate Course</span>
              </label>
              <span className="text-[11px] font-semibold text-amber-800">
                {ongoingIsCertificate ? "Certificate badge enabled" : "No certificate badge"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Description (English)</label>
                <textarea
                  rows={3}
                  value={ongoingDescEn}
                  onChange={(e) => setOngoingDescEn(e.target.value)}
                  placeholder="Overview of this weekly course or masterclass..."
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Description (Hindi)</label>
                <textarea
                  rows={3}
                  value={ongoingDescHi}
                  onChange={(e) => setOngoingDescHi(e.target.value)}
                  placeholder="वैदिक दर्शन, भक्तिमय जीवनशैली और भगवद्गीता के ज्ञान का विस्तृत अध्ययन..."
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Conducting Venue (English)</label>
                <input
                  type="text"
                  value={ongoingVenue}
                  onChange={(e) => setOngoingVenue(e.target.value)}
                  placeholder="e.g. Main Temple Hall / Online Zoom"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Conducting Venue (Hindi)</label>
                <input
                  type="text"
                  value={ongoingVenueHi}
                  onChange={(e) => setOngoingVenueHi(e.target.value)}
                  placeholder="उदा. मुख्य मंदिर हॉल / ऑनलाइन ज़ूम"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Room Number Details (English)</label>
                <input
                  type="text"
                  value={ongoingRoomNumber}
                  onChange={(e) => setOngoingRoomNumber(e.target.value)}
                  placeholder="e.g. Room no. 25"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Room Number Details (Hindi)</label>
                <input
                  type="text"
                  value={ongoingRoomNumberHi}
                  onChange={(e) => setOngoingRoomNumberHi(e.target.value)}
                  placeholder="उदा. कक्ष क्र. 25"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-emerald-800 mb-1">Course WhatsApp Group Link 💬</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={ongoingWhatsappUrl}
                  onChange={(e) => setOngoingWhatsappUrl(e.target.value)}
                  placeholder="https://chat.whatsapp.com/..."
                  className="w-full px-3 py-2 rounded-xl border border-emerald-300 text-xs bg-emerald-50/30"
                />
                {ongoingWhatsappUrl && (
                  <button
                    type="button"
                    onClick={() => setOngoingWhatsappUrl("")}
                    className="px-2.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold shrink-0 cursor-pointer"
                    title="Remove WhatsApp link"
                  >
                    Clear
                  </button>
                )}
              </div>
              <span className="text-[10px] text-gray-500 mt-0.5 block">Seekers can directly join this WhatsApp group upon registration</span>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-gray-700">Course Card Banner Image (Tag or URL)</label>
                <span className="text-[10px] text-gray-500">800 × 500 px (16:9)</span>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={ongoingImage}
                  onChange={(e) => setOngoingImage(resolveImageUrlByTag(e.target.value))}
                  className="px-2.5 py-2 rounded-xl border border-gray-200 text-xs bg-white font-mono"
                >
                  {imageAssets.map((asset) => (
                    <option key={asset.id} value={asset.name}>
                      {asset.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={ongoingImage}
                  onChange={(e) => setOngoingImage(e.target.value)}
                  placeholder="https://... or image tag"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>
              {ongoingImage && (
                <div className="mt-2 rounded-xl overflow-hidden border border-amber-200 h-28 bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={resolveImageUrlByTag(ongoingImage) || ongoingImage}
                    alt="Banner preview"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>

            </div>

            {/* Sticky Pinned Footer */}
            <div className="p-3 sm:p-4 border-t border-gray-100 bg-stone-50/90 flex items-center justify-end gap-2.5 shrink-0 shadow-xs">
              <button
                type="button"
                onClick={() => setShowOngoingModal(false)}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-gray-700 hover:bg-gray-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveOngoingCourse}
                className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black text-white bg-amber-600 hover:bg-amber-700 shadow-md cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Save Ongoing Course</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 3: ADD/EDIT LMS COURSE (Responsive Modal with Pinned Header & Sticky Footer)
          ========================================================================= */}
      {showLmsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/70 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-2xl w-full max-h-[92dvh] sm:max-h-[90vh] flex flex-col border-2 border-amber-400 shadow-2xl relative my-auto overflow-hidden">
            
            {/* Sticky Pinned Header */}
            <div className="p-4 sm:p-6 pb-3 sm:pb-4 border-b border-gray-100 flex items-center justify-between shrink-0 bg-white">
              <h3 className="text-base sm:text-lg font-black text-gray-900 flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-orange-600" />
                <span>{editingLmsId ? "Edit LMS Video Course" : "Add New LMS Video Course"}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowLmsModal(false)}
                className="p-1.5 rounded-full text-gray-500 hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Modal Content */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">

            {/* Course Language & Title */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-emerald-900 mb-1">Course Language *</label>
                <select
                  value={lmsCourseLanguage}
                  onChange={(e) => setLmsCourseLanguage(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-300 text-xs font-bold bg-emerald-50/40"
                >
                  {lmsLanguages.map((langOpt) => (
                    <option key={langOpt} value={langOpt}>
                      {langOpt}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Course Title ({lmsCourseLanguage}) *
                </label>
                {lmsCourseLanguage.toLowerCase() === "hindi" ? (
                  <input
                    type="text"
                    value={lmsTitleHi}
                    onChange={(e) => setLmsTitleHi(e.target.value)}
                    placeholder="उदा. आत्म-साक्षात्कार का विज्ञान"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                  />
                ) : (
                  <input
                    type="text"
                    value={lmsTitleEn}
                    onChange={(e) => setLmsTitleEn(e.target.value)}
                    placeholder={`e.g. Science of Self-Realization (${lmsCourseLanguage})`}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                  />
                )}
              </div>
            </div>

            {/* Instructor, Level, Duration & Lesson Count */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Instructor / Speaker</label>
                <input
                  type="text"
                  value={lmsInstructor}
                  onChange={(e) => setLmsInstructor(e.target.value)}
                  placeholder="e.g. ISKCON NVCC Scholars"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Difficulty Level</label>
                <select
                  value={lmsLevel}
                  onChange={(e) => setLmsLevel(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs bg-white"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Total Duration</label>
                <input
                  type="text"
                  value={lmsDuration}
                  onChange={(e) => setLmsDuration(e.target.value)}
                  placeholder="e.g. 4 Hours"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Lesson Count Label</label>
                <input
                  type="text"
                  value={lmsLessons}
                  onChange={(e) => setLmsLessons(e.target.value)}
                  placeholder="e.g. 8 Lessons"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              </div>
            </div>

            {/* Pricing Access */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-amber-50/60 border border-amber-200/80">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Pricing Access</label>
                <div className="flex items-center gap-4 pt-1">
                  <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                    <input
                      type="radio"
                      name="lmsPricing"
                      checked={!lmsIsPaid}
                      onChange={() => {
                        setLmsIsPaid(false);
                        setLmsPrice("Free Access");
                      }}
                    />
                    <span>Free Access</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                    <input
                      type="radio"
                      name="lmsPricing"
                      checked={lmsIsPaid}
                      onChange={() => {
                        setLmsIsPaid(true);
                        if (lmsPrice === "Free Access") setLmsPrice("₹499");
                      }}
                    />
                    <span>Paid Course</span>
                  </label>
                </div>
              </div>
              {lmsIsPaid && (
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Fee Amount</label>
                  <input
                    type="text"
                    value={lmsPrice}
                    onChange={(e) => setLmsPrice(e.target.value)}
                    placeholder="e.g. ₹499"
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs bg-white"
                  />
                </div>
              )}
            </div>

            {/* Certificate Course Option */}
            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-3">
              <label className="flex items-center gap-2.5 text-xs font-bold text-emerald-950 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={lmsIsCertificate}
                  onChange={(e) => setLmsIsCertificate(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                />
                <span>🏆 Certificate Course</span>
              </label>
              <span className="text-[11px] font-semibold text-emerald-800">
                {lmsIsCertificate ? "Final certificate & badge enabled" : "No certificate issued"}
              </span>
            </div>

            {/* Single-Language Description */}
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Description ({lmsCourseLanguage})
              </label>
              {lmsCourseLanguage.toLowerCase() === "hindi" ? (
                <textarea
                  rows={2}
                  value={lmsDescHi}
                  onChange={(e) => setLmsDescHi(e.target.value)}
                  placeholder="पाठ्यक्रम का संक्षिप्त विवरण..."
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              ) : (
                <textarea
                  rows={2}
                  value={lmsDescEn}
                  onChange={(e) => setLmsDescEn(e.target.value)}
                  placeholder={`Course summary and learning outcomes in ${lmsCourseLanguage}...`}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                />
              )}
            </div>

            {/* CURRICULUM / SYLLABUS MODULES BUILDER */}
            <div className="p-3.5 rounded-2xl border border-amber-300 bg-amber-50/40 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-black text-amber-950 uppercase tracking-wider flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-amber-600" />
                    <span>Course Curriculum & Sessions ({lmsModules.length})</span>
                  </h4>
                  <p className="text-[11px] text-gray-500">Add modules/sessions with duration and optional YouTube video URL.</p>
                </div>
                <button
                  type="button"
                  onClick={handleAddLmsModule}
                  className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1 shadow-xs shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Session</span>
                </button>
              </div>

              {lmsModules.length === 0 ? (
                <p className="text-xs text-gray-500 text-center py-3 bg-white rounded-xl border border-dashed border-amber-300">
                  No curriculum sessions added yet. Click &quot;Add Session&quot; above.
                </p>
              ) : (
                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {lmsModules.map((mod, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-white border border-amber-200 space-y-2.5 shadow-2xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-black text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md">
                          Session {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveLmsModule(idx)}
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          title="Remove session"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div>
                        {lmsCourseLanguage.toLowerCase() === "hindi" ? (
                          <input
                            type="text"
                            value={mod.titleHi}
                            onChange={(e) => handleUpdateLmsModule(idx, "titleHi", e.target.value)}
                            placeholder="सत्र का शीर्षक (Hindi)"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs"
                          />
                        ) : (
                          <input
                            type="text"
                            value={mod.titleEn}
                            onChange={(e) => handleUpdateLmsModule(idx, "titleEn", e.target.value)}
                            placeholder={`Session Title (${lmsCourseLanguage})`}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs"
                          />
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={mod.length}
                          onChange={(e) => handleUpdateLmsModule(idx, "length", e.target.value)}
                          placeholder="Duration (e.g. 30 mins)"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs"
                        />
                        <input
                          type="text"
                          value={mod.videoUrl || ""}
                          onChange={(e) => handleUpdateLmsModule(idx, "videoUrl", e.target.value)}
                          placeholder="🔒 YouTube Video URL (auto-encrypted & hidden from students)"
                          className="sm:col-span-2 w-full px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs"
                        />
                      </div>

                      {/* Per-Session Single-Language CSV Bulk Quiz Upload */}
                      <div className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-emerald-950 flex items-center gap-1.5">
                            <HelpCircle className="w-3.5 h-3.5 text-emerald-600" />
                            <span>
                              Session {idx + 1} Quiz ({lmsCourseLanguage}):{" "}
                              <strong className="text-emerald-700">
                                {mod.quizQuestions?.length || 0} Questions
                              </strong>{" "}
                              (70% Pass)
                            </span>
                          </span>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => downloadLmsSampleCsvTemplate(lmsCourseLanguage, `session_${idx + 1}_quiz_${lmsCourseLanguage.toLowerCase()}.csv`)}
                              className="px-2 py-1 rounded-lg bg-white hover:bg-amber-50 border border-amber-300 text-[10px] font-bold text-amber-900 flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              <span>Sample CSV ({lmsCourseLanguage})</span>
                            </button>

                            <label className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer shadow-2xs">
                              <Upload className="w-3 h-3" />
                              <span>Upload Quiz CSV</span>
                              <input
                                type="file"
                                accept=".csv,.txt"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) handleUploadSessionCsv(idx, f);
                                  e.target.value = "";
                                }}
                              />
                            </label>

                            {(mod.quizQuestions?.length || 0) > 0 && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleToggleSessionQuizPreview(idx)}
                                  className="px-2 py-1 rounded-lg bg-white border border-gray-300 text-[10px] font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
                                >
                                  {mod.showQuizPreview ? "Hide" : "Preview"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleClearSessionQuiz(idx)}
                                  className="px-2 py-1 rounded-lg bg-rose-50 border border-rose-200 text-[10px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                                >
                                  Clear
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {mod.quizError && (
                          <p className="text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-1 rounded border border-rose-200">
                            ⚠️ {mod.quizError}
                          </p>
                        )}

                        {mod.showQuizPreview && (mod.quizQuestions?.length || 0) > 0 && (
                          <div className="max-h-36 overflow-y-auto space-y-1.5 bg-white p-2 rounded-lg border border-emerald-200">
                            {(mod.quizQuestions || []).map((qq, qIdx) => (
                              <div key={qIdx} className="text-[11px] border-b last:border-b-0 border-gray-100 pb-1">
                                <p className="font-bold text-gray-800">
                                  {qIdx + 1}. {lmsCourseLanguage.toLowerCase() === "hindi" ? (qq.question.hi || qq.question.en) : (qq.question.en || qq.question.hi)}
                                </p>
                                <p className="text-[10px] text-emerald-700 font-semibold">
                                  Correct: {qq.correctAnswer} • {lmsCourseLanguage.toLowerCase() === "hindi" ? (qq.options[qq.correctAnswer]?.hi || qq.options[qq.correctAnswer]?.en) : (qq.options[qq.correctAnswer]?.en || qq.options[qq.correctAnswer]?.hi)}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Thumbnail & WhatsApp */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-2">
                <label className="block text-xs font-bold text-gray-700">LMS Thumbnail Image (Tag or URL)</label>
                <div className="flex items-center gap-2">
                  <select
                    value={imageAssets.some((a) => a.name === lmsImage || a.url === lmsImage) ? (imageAssets.find((a) => a.url === lmsImage)?.name || lmsImage) : ""}
                    onChange={(e) => {
                      if (e.target.value) setLmsImage(resolveImageUrlByTag(e.target.value));
                    }}
                    className="px-2.5 py-2 rounded-xl border border-gray-200 text-xs bg-white font-mono max-w-[140px]"
                  >
                    <option value="">-- Tag --</option>
                    {imageAssets.map((asset) => (
                      <option key={asset.id} value={asset.name}>
                        {asset.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={lmsImage}
                    onChange={(e) => setLmsImage(e.target.value)}
                    placeholder="e.g. bhakti-vaibhava or https://..."
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                  />
                </div>
                {lmsImage && (
                  <div className="relative w-full h-28 rounded-xl overflow-hidden border border-amber-200 bg-slate-900">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveImageUrlByTag(lmsImage) || lmsImage}
                      alt="LMS Thumbnail Preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-800 mb-1">LMS WhatsApp Community Link 💬</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={lmsWhatsappUrl}
                    onChange={(e) => setLmsWhatsappUrl(e.target.value)}
                    placeholder="https://chat.whatsapp.com/..."
                    className="w-full px-3 py-2 rounded-xl border border-emerald-300 text-xs bg-emerald-50/30"
                  />
                  {lmsWhatsappUrl && (
                    <button
                      type="button"
                      onClick={() => setLmsWhatsappUrl("")}
                      className="px-2.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold shrink-0 cursor-pointer"
                      title="Remove WhatsApp link"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </div>

            </div>

            {/* Sticky Pinned Footer */}
            <div className="p-3 sm:p-4 border-t border-gray-100 bg-stone-50/90 flex items-center justify-end gap-2.5 shrink-0 shadow-xs">
              <button
                type="button"
                onClick={() => setShowLmsModal(false)}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-gray-700 hover:bg-gray-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveLmsCourse}
                className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black text-white bg-amber-600 hover:bg-amber-700 shadow-md cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Save LMS Course</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
