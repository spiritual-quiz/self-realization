"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import { auth, db } from "@/lib/firebase/client";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from "firebase/auth";
import { collection, doc, getDoc, getDocs, query, limit } from "firebase/firestore";
import {
  fetchEnrollmentsByEmail,
  makeEnrollmentDocId,
  saveLMSEnrollment,
  LMSEnrollmentRecord,
} from "@/lib/lmsEnrollments";
import { resolveImageUrlByTag } from "@/lib/imageLibrary";
import LotusAccent from "@/components/devotional/LotusAccent";
import UpiPaymentBox from "@/components/common/UpiPaymentBox";
import confetti from "canvas-confetti";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  MessageCircle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

function LMSRegisterContent() {
  const searchParams = useSearchParams();
  const courseIdParam = searchParams.get("courseId") || "";
  const { language } = useLanguage();

  const [courses, setCourses] = useState<any[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState(courseIdParam);
  const [loadingCourses, setLoadingCourses] = useState(true);

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    whatsapp: "",
    gender: "",
    age: "",
    occupation: "",
    currentLocation: "",
    nativePlace: "",
    password: "",
    confirmPassword: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [paymentUtr, setPaymentUtr] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<LMSEnrollmentRecord | null>(null);

  useEffect(() => {
    let active = true;
    async function loadCourses() {
      let loaded: any[] = [];
      try {
        const snap = await getDocs(query(collection(db, "courses"), limit(50)));
        snap.forEach((d) => loaded.push({ id: d.id, ...d.data() }));
      } catch (e) {}

      if (loaded.length === 0 && typeof window !== "undefined") {
        try {
          const cached = localStorage.getItem("sr_custom_courses") || localStorage.getItem("sr_lms_courses");
          if (cached) loaded = JSON.parse(cached);
        } catch (e) {}
      }

      if (!active) return;
      setCourses(loaded);
      if (courseIdParam) {
        setSelectedCourseId(courseIdParam);
      } else if (loaded.length > 0 && !selectedCourseId) {
        setSelectedCourseId(loaded[0].id);
      }
      setLoadingCourses(false);
    }

    loadCourses();
    return () => {
      active = false;
    };
  }, [courseIdParam]);

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) || courses[0] || null;
  const getLocalized = (val: any) => {
    if (!val) return "";
    if (typeof val === "string") return val;
    return val[language] || val.en || val.hi || "";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedCourse) {
      setErrorMsg(
        language === "hi"
          ? "कृपया नामांकन के लिए कोई ई-लर्निंग पाठ्यक्रम चुनें।"
          : "Please select an E-Learning LMS course to enroll."
      );
      return;
    }

    if (
      !formData.name.trim() ||
      !formData.email.trim() ||
      !formData.whatsapp.trim() ||
      !formData.gender.trim() ||
      !formData.age.trim() ||
      !formData.occupation.trim() ||
      !formData.currentLocation.trim() ||
      !formData.nativePlace.trim()
    ) {
      setErrorMsg(
        language === "hi"
          ? "कृपया सभी आवश्यक पंजीकरण विवरण भरें।"
          : "Please fill all the registration details."
      );
      return;
    }

    const cleanWa = formData.whatsapp.replace(/\D/g, "");
    if (!/^[6-9]\d{9}$/.test(cleanWa)) {
      setErrorMsg(
        language === "hi"
          ? "कृपया +91 के बिना 6, 7, 8 या 9 से शुरू होने वाला 10 अंकों का सही भारतीय व्हाट्सऐप नंबर दर्ज करें।"
          : "Please enter a valid 10-digit Indian WhatsApp number starting with 6, 7, 8, or 9 (without +91)."
      );
      return;
    }

    const cleanUtr = paymentUtr.trim();
    if (selectedCourse.isPaid && cleanUtr.length < 8) {
      setErrorMsg(
        language === "hi"
          ? "कृपया भुगतान करने के बाद कम से कम 8–12 अंकों का वैध UTR / ट्रांज़ैक्शन नंबर दर्ज करें।"
          : "Please enter your valid 12-digit UPI UTR / Transaction ID after paying the course fee."
      );
      return;
    }

    if (!formData.password || formData.password.length < 6) {
      setErrorMsg(
        language === "hi"
          ? "पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।"
          : "Password must be at least 6 characters."
      );
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setErrorMsg(
        language === "hi"
          ? "पासवर्ड और पुष्टि पासवर्ड मेल नहीं खाते।"
          : "Password and Confirm Password do not match."
      );
      return;
    }

    const normalizedEmail = formData.email.trim().toLowerCase();
    const courseTitleStr =
      typeof selectedCourse.title === "object"
        ? selectedCourse.title.en || selectedCourse.title.hi || "LMS Course"
        : String(selectedCourse.title || "LMS Course");

    setSubmitting(true);

    try {
      // Enforce 1 active LMS course enrollment per student
      const existing = await fetchEnrollmentsByEmail(normalizedEmail);
      const activeEnrollment = existing.find(
        (rec) => rec.status === "pending" || rec.status === "approved"
      );
      if (activeEnrollment) {
        if (activeEnrollment.courseId === selectedCourse.id) {
          setErrorMsg(
            activeEnrollment.status === "approved"
              ? `You are already approved for "${activeEnrollment.courseTitle}". Please log in to start learning.`
              : `Your registration for "${activeEnrollment.courseTitle}" is already submitted and pending Admin approval.`
          );
        } else {
          setErrorMsg(
            `You are already registered for "${activeEnrollment.courseTitle}" (${activeEnrollment.status}). Each student can enroll in only one LMS course.`
          );
        }
        setSubmitting(false);
        return;
      }

      // Create or verify Firebase Authentication account for Login + Forgot Password
      let firebaseUid = "";
      try {
        const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, formData.password);
        firebaseUid = cred.user.uid;
        try {
          await updateProfile(cred.user, { displayName: formData.name.trim() });
        } catch (profileErr) {}
      } catch (authErr: any) {
        if (authErr?.code === "auth/email-already-in-use") {
          try {
            const cred = await signInWithEmailAndPassword(auth, normalizedEmail, formData.password);
            firebaseUid = cred.user.uid;
          } catch (signInErr: any) {
            setErrorMsg(
              "An account with this email already exists with a different password. Please use Forgot Password on the Login page or enter your existing password."
            );
            setSubmitting(false);
            return;
          }
        } else if (authErr?.code === "auth/invalid-email") {
          setErrorMsg("Please enter a valid email address.");
          setSubmitting(false);
          return;
        } else {
          setErrorMsg(authErr?.message || "Could not create account. Please try again.");
          setSubmitting(false);
          return;
        }
      }

      // Check Firestore course doc just in case
      try {
        await getDoc(doc(db, "courses", selectedCourse.id));
      } catch (e) {}

      const record: LMSEnrollmentRecord = {
        id: makeEnrollmentDocId(normalizedEmail, selectedCourse.id),
        uid: firebaseUid,
        name: formData.name.trim(),
        email: normalizedEmail,
        whatsapp: cleanWa,
        gender: formData.gender,
        age: formData.age.trim(),
        occupation: formData.occupation,
        currentLocation: formData.currentLocation.trim(),
        nativePlace: formData.nativePlace.trim(),
        courseId: selectedCourse.id,
        courseTitle: courseTitleStr,
        courseLanguage: selectedCourse.courseLanguage || "English",
        whatsappGroupUrl: selectedCourse.whatsappGroupUrl || "",
        paymentAmount: selectedCourse.isPaid ? (selectedCourse.price || "Paid") : "Free",
        paymentUtr: selectedCourse.isPaid ? cleanUtr : "",
        status: "pending",
        createdAt: new Date().toISOString(),
      };

      await saveLMSEnrollment(record);

      // Dispatch separate Resend email template to Admin (madhavcarandas@gmail.com)
      try {
        await fetch("/api/notify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "lms_course_registration",
            details: record,
          }),
        });
      } catch (notifyErr) {
        console.warn("LMS Registration email notify warning:", notifyErr);
      }

      confetti({
        particleCount: 90,
        spread: 70,
        origin: { y: 0.6 },
        colors: ["#059669", "#10B981", "#F59E0B"],
      });

      setSubmittedRecord(record);
    } catch (err: any) {
      setErrorMsg(err?.message || "Registration failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingCourses) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-emerald-900 font-bold">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
          <span>
            {language === "hi" ? "पाठ्यक्रम पंजीकरण लोड हो रहा है..." : "Loading LMS Course Registration..."}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/courses"
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2 rounded-xl border border-emerald-200 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{language === "hi" ? "सभी पाठ्यक्रम" : "Back to E-Learning Courses"}</span>
        </Link>

        <Link
          href="/login"
          className="text-xs sm:text-sm font-bold text-amber-800 hover:underline"
        >
          {language === "hi" ? "पहले से स्वीकृत? लॉगिन करें ➔" : "Already Approved? Student Login ➔"}
        </Link>
      </div>

      {/* Header */}
      <div className="text-center max-w-2xl mx-auto space-y-2">
        <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800 bg-emerald-100/80 px-3 py-1 rounded-full border border-emerald-300">
          {language === "hi" ? "ई-लर्निंग पाठ्यक्रम पंजीकरण" : "LMS E-Learning Course Registration"}
        </span>
        <h1 className="text-2xl sm:text-4xl font-black text-gray-900">
          {language === "hi" ? "पाठ्यक्रम में नामांकन एवं खाता निर्माण" : "Sign Up & Register for Course"}
        </h1>
        <p className="text-xs sm:text-sm text-gray-600">
          {language === "hi"
            ? "पंजीकरण के बाद एडमिन द्वारा स्वीकृति मिलने पर आप अपने ईमेल और पासवर्ड से लॉगिन करके अध्ययन प्रारंभ कर सकते हैं।"
            : "Once you submit your registration, the Administrator will review and approve your enrollment. After approval, you can log in and begin the course."}
        </p>
        <LotusAccent className="my-2 opacity-80" />
      </div>

      {/* Selected Course Preview Card */}
      {selectedCourse && (
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-emerald-300 shadow-sm flex flex-col sm:flex-row items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={
              resolveImageUrlByTag(selectedCourse.thumbnail || selectedCourse.image) ||
              selectedCourse.thumbnail ||
              selectedCourse.image ||
              "https://www.iskconpune.com/wp-content/uploads/2026/06/1-1024x683.png"
            }
            alt={getLocalized(selectedCourse.title)}
            className="w-full sm:w-44 h-28 object-cover rounded-2xl border border-slate-200 shrink-0"
          />
          <div className="grow space-y-1.5 w-full">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-600 text-white">
                {selectedCourse.isPaid
                  ? selectedCourse.price || (language === "hi" ? "सशुल्क" : "PAID")
                  : language === "hi"
                  ? "निःशुल्क प्रवेश"
                  : "FREE ACCESS"}
              </span>
              <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                {selectedCourse.duration || (language === "hi" ? "4 घंटे" : "4 Hours")}
              </span>
              <span className="text-xs font-semibold text-amber-700 flex items-center gap-1">
                <Award className="w-3.5 h-3.5" />
                {selectedCourse.modules?.length || 0}{" "}
                {language === "hi" ? "सत्र • प्रमाण-पत्र पाठ्यक्रम" : "Sessions • Certificate Course"}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-black text-slate-900">
              {getLocalized(selectedCourse.title)}
            </h2>
            <p className="text-xs text-slate-600 line-clamp-2">{getLocalized(selectedCourse.desc)}</p>
            {courses.length > 1 && !courseIdParam && (
              <select
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="mt-1 px-3 py-1.5 rounded-xl border border-emerald-300 text-xs font-bold bg-emerald-50"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {getLocalized(c.title)}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      )}

      {/* Confirmation State OR Registration Form */}
      {submittedRecord ? (
        <div className="bg-white rounded-3xl p-8 sm:p-10 border-2 border-emerald-400 shadow-xl text-center space-y-5 animate-fade-in">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto shadow-inner">
            <CheckCircle2 className="w-9 h-9" />
          </div>

          <div className="space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-xs font-black uppercase tracking-wider">
              {language === "hi" ? "⏳ एडमिन स्वीकृति लंबित" : "⏳ Pending Admin Approval"}
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-gray-900">
              {language === "hi" ? `हरे कृष्ण, ${submittedRecord.name}!` : `Hare Krishna, ${submittedRecord.name}!`}
            </h2>
            <p className="text-sm text-gray-700 max-w-xl mx-auto leading-relaxed">
              {language === "hi" ? (
                <>
                  <strong>{submittedRecord.courseTitle}</strong> के लिए आपका नामांकन आवेदन एडमिन को भेज दिया गया है।
                  <br />
                  एडमिन द्वारा स्वीकृति मिलने के बाद आप अपने ईमेल (<strong>{submittedRecord.email}</strong>) और पासवर्ड से लॉगिन करके अध्ययन शुरू कर सकते हैं।
                </>
              ) : (
                <>
                  Your LMS registration for <strong>{submittedRecord.courseTitle}</strong> has been submitted and sent to the Administrator for review.
                  <br />
                  Once Admin approves your enrollment, you can sign in on the <strong>Login page</strong> using your email (<strong>{submittedRecord.email}</strong>) and password to begin the course.
                </>
              )}
            </p>
          </div>

          {submittedRecord.whatsappGroupUrl && (
            <div className="max-w-md mx-auto p-4 rounded-2xl bg-emerald-50 border border-emerald-300 space-y-2">
              <p className="text-xs font-bold text-emerald-950">
                {language === "hi"
                  ? "💬 स्वीकृति की प्रतीक्षा के दौरान पाठ्यक्रम व्हाट्सएप समूह से जुड़ें:"
                  : "💬 Join the Course WhatsApp Community while you wait for approval:"}
              </p>
              <a
                href={submittedRecord.whatsappGroupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm shadow-sm"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{language === "hi" ? "व्हाट्सएप ग्रुप से जुड़ें" : "Join WhatsApp Group"}</span>
              </a>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/login"
              className="px-6 py-3 rounded-xl font-black text-xs sm:text-sm bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md hover:from-emerald-700 hover:to-teal-700 flex items-center gap-2"
            >
              <span>{language === "hi" ? "विद्यार्थी लॉगिन पर जाएं" : "Go to Student Login"}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/courses"
              className="px-6 py-3 rounded-xl font-bold text-xs sm:text-sm bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300"
            >
              {language === "hi" ? "पाठ्यक्रमों पर वापस जाएं" : "Back to Courses"}
            </Link>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-amber-300 shadow-lg space-y-5"
        >
          <div className="border-b border-amber-100 pb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base sm:text-lg font-black text-amber-950 flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-emerald-600" />
                <span>{language === "hi" ? "छात्र पंजीकरण एवं पासवर्ड फ़ॉर्म" : "Student Signup Form"}</span>
              </h3>
              <p className="text-xs text-gray-500">
                {language === "hi"
                  ? "* चिह्नित सभी विवरण भरना अनिवार्य है।"
                  : "All fields marked with * are mandatory."}
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs sm:text-sm font-bold">
              ⚠️ {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* 1. Name */}
            <div>
              <label className="block text-xs font-bold text-amber-950 mb-1">
                {language === "hi" ? "पूरा नाम" : "Full Name"} <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder={language === "hi" ? "अपना पूरा नाम लिखें" : "Your full name"}
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-amber-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 outline-none bg-white"
              />
            </div>

            {/* 2. Email */}
            <div>
              <label className="block text-xs font-bold text-amber-950 mb-1">
                {language === "hi" ? "ईमेल आईडी" : "Email ID"} <span className="text-rose-600">*</span>
              </label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="example@gmail.com"
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-amber-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 outline-none bg-white"
              />
            </div>

            {/* 3. WhatsApp Number */}
            <div>
              <label className="block text-xs font-bold text-amber-950 mb-1">
                {language === "hi" ? "व्हाट्सएप नंबर" : "WhatsApp Number"} <span className="text-rose-600">*</span>
              </label>
              <input
                type="tel"
                required
                inputMode="numeric"
                maxLength={10}
                value={formData.whatsapp}
                onChange={(e) => setFormData({ ...formData, whatsapp: e.target.value.replace(/\D/g, "").slice(0, 10) })}
                placeholder="9876543210"
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-amber-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 outline-none bg-white"
              />
            </div>

            {/* 4. Gender */}
            <div>
              <label className="block text-xs font-bold text-amber-950 mb-1">
                {language === "hi" ? "लिंग" : "Gender"} <span className="text-rose-600">*</span>
              </label>
              <select
                required
                value={formData.gender}
                onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-amber-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 outline-none bg-white"
              >
                <option value="">{language === "hi" ? "चुनें" : "Select"}</option>
                <option value="Male">{language === "hi" ? "पुरुष" : "Male"}</option>
                <option value="Female">{language === "hi" ? "महिला" : "Female"}</option>
              </select>
            </div>

            {/* 5. Age */}
            <div>
              <label className="block text-xs font-bold text-amber-950 mb-1">
                {language === "hi" ? "आयु" : "Age"} <span className="text-rose-600">*</span>
              </label>
              <input
                type="number"
                required
                min="8"
                max="100"
                value={formData.age}
                onChange={(e) => setFormData({ ...formData, age: e.target.value })}
                placeholder={language === "hi" ? "उदा. 24" : "e.g. 24"}
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-amber-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 outline-none bg-white"
              />
            </div>

            {/* 6. Occupation */}
            <div>
              <label className="block text-xs font-bold text-amber-950 mb-1">
                {language === "hi" ? "व्यवसाय" : "Occupation"} <span className="text-rose-600">*</span>
              </label>
              <select
                required
                value={formData.occupation}
                onChange={(e) => setFormData({ ...formData, occupation: e.target.value })}
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-amber-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 outline-none bg-white"
              >
                <option value="">{language === "hi" ? "चुनें" : "Select"}</option>
                <option value="Student">{language === "hi" ? "छात्र" : "Student"}</option>
                <option value="Professional">{language === "hi" ? "कामकाजी पेशेवर" : "Professional"}</option>
                <option value="Businessman">{language === "hi" ? "व्यवसायी" : "Businessman"}</option>
              </select>
            </div>

            {/* 7. Currently Staying */}
            <div>
              <label className="block text-xs font-bold text-amber-950 mb-1">
                {language === "hi" ? "वर्तमान निवास" : "Currently Staying"} <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.currentLocation}
                onChange={(e) => setFormData({ ...formData, currentLocation: e.target.value })}
                placeholder={language === "hi" ? "उदा. पुणे / मुंबई / दिल्ली" : "e.g. Pune / Mumbai / Delhi"}
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-amber-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 outline-none bg-white"
              />
            </div>

            {/* 8. Native Place */}
            <div>
              <label className="block text-xs font-bold text-amber-950 mb-1">
                {language === "hi" ? "मूल स्थान" : "Native Place"} <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.nativePlace}
                onChange={(e) => setFormData({ ...formData, nativePlace: e.target.value })}
                placeholder={language === "hi" ? "उदा. वाराणसी / जयपुर / कोलकाता" : "e.g. Varanasi / Jaipur / Kolkata"}
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-amber-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 outline-none bg-white"
              />
            </div>

            {/* 9. Password */}
            <div>
              <label className="block text-xs font-bold text-emerald-950 mb-1">
                {language === "hi" ? "पासवर्ड बनाएं" : "Password"} <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder={language === "hi" ? "कम से कम 6 अक्षर" : "Min 6 characters"}
                  className="w-full pl-9 pr-10 py-2.5 text-xs sm:text-sm rounded-xl border border-emerald-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 outline-none bg-emerald-50/30"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* 10. Confirm Password */}
            <div>
              <label className="block text-xs font-bold text-emerald-950 mb-1">
                {language === "hi" ? "पासवर्ड की पुष्टि करें" : "Confirm Password"} <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={formData.confirmPassword}
                  onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                  placeholder={language === "hi" ? "पासवर्ड पुनः दर्ज करें" : "Re-enter password"}
                  className="w-full pl-9 pr-10 py-2.5 text-xs sm:text-sm rounded-xl border border-emerald-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 outline-none bg-emerald-50/30"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {selectedCourse?.isPaid && (
            <UpiPaymentBox
              language={language}
              courseTitle={getLocalized(selectedCourse.title)}
              priceLabel={selectedCourse.price}
              customQrUrl={selectedCourse.customQrUrl}
              customUpiId={selectedCourse.customUpiId}
              utrValue={paymentUtr}
              onUtrChange={setPaymentUtr}
            />
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting || !selectedCourse}
              className="w-full py-3.5 px-6 rounded-xl font-black text-sm sm:text-base text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-lg shadow-emerald-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>{language === "hi" ? "पंजीकरण जमा हो रहा है..." : "Submitting Registration..."}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5 text-emerald-200" />
                  <span>
                    {language === "hi" ? "पंजीकरण जमा करें और स्वीकृति का अनुरोध करें" : "Submit & Request Approval"}
                  </span>
                </>
              )}
            </button>
          </div>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-gray-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>
              {language === "hi"
                ? "एडमिन द्वारा आपका नामांकन स्वीकृत होने पर आपको सूचित किया जाएगा।"
                : "You will be notified once the Administrator approves your enrollment for this course."}
            </span>
          </div>
        </form>
      )}
    </div>
  );
}

export default function LMSRegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[70vh] flex items-center justify-center p-6">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
        </div>
      }
    >
      <LMSRegisterContent />
    </Suspense>
  );
}
