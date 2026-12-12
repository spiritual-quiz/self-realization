export type AppLang = "en" | "hi";

const DEVANAGARI_RE = /[\u0900-\u097F]/;

/**
 * Resolves a localized string or `{ en, hi }` object for the active UI language.
 * Also splits slash-separated bilingual strings like `"Every Sunday / हर रविवार"` automatically.
 */
export function resolveLocalizedField(
  value: string | { en?: string; hi?: string } | undefined | null,
  language: AppLang,
  hiOverride?: string,
  fallback = ""
): string {
  if (language === "hi" && hiOverride && hiOverride.trim()) {
    return hiOverride.trim();
  }

  if (value && typeof value === "object") {
    const enVal = (value.en || "").trim();
    const hiVal = (value.hi || "").trim();
    if (language === "hi") {
      if (hiVal && hiVal !== enVal) return hiVal;
      return translateCommonCoursePhrase(enVal || hiVal, "hi") || fallback;
    }
    return enVal || hiVal || fallback;
  }

  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return fallback;

  // Auto-split `"English / हिन्दी"` when one half contains Devanagari and the other does not
  const slashParts = raw.split(/\s*\/\s*/);
  if (slashParts.length === 2) {
    const firstHasHi = DEVANAGARI_RE.test(slashParts[0]);
    const secondHasHi = DEVANAGARI_RE.test(slashParts[1]);
    if (firstHasHi !== secondHasHi) {
      return language === "hi"
        ? (firstHasHi ? slashParts[0] : slashParts[1])
        : (firstHasHi ? slashParts[1] : slashParts[0]);
    }
  }

  if (language === "hi") {
    return translateCommonCoursePhrase(raw, "hi");
  }
  return raw;
}

const COMMON_HI_MAP: Array<[RegExp, string]> = [
  [/\bevery sunday\b/gi, "हर रविवार"],
  [/\bevery saturday\b/gi, "हर शनिवार"],
  [/\bevery monday\b/gi, "हर सोमवार"],
  [/\bevery tuesday\b/gi, "हर मंगलवार"],
  [/\bevery wednesday\b/gi, "हर बुधवार"],
  [/\bevery thursday\b/gi, "हर गुरूवार"],
  [/\bevery friday\b/gi, "हर शुक्रवार"],
  [/\bupcoming\b/gi, "आगामी"],
  [/\bweekly session\b/gi, "साप्ताहिक सत्र"],
  [/\bmain temple hall\b/gi, "मुख्य मंदिर हॉल"],
  [/\bonline and offline\b/gi, "ऑनलाइन और ऑफलाइन"],
  [/\bself-paced e-learning\b/gi, "स्व-गति ई-लर्निंग"],
  [/\bonline\b/gi, "ऑनलाइन"],
  [/\boffline\b/gi, "ऑफलाइन"],
  [/\bfree access\b/gi, "निःशुल्क"],
  [/\btbd\b/gi, "शीघ्र घोषित"],
  [/\broom no\.\s*/gi, "कक्ष क्र. "],
  [/\bhall\b/gi, "हॉल"],
  [/\bfloor\b/gi, "तल"],
  [/\bby\s+/gi, ""],
  [/\bp\.?m\.?\b/gi, "शाम"],
  [/\ba\.?m\.?\b/gi, "सुबह"],
];

/**
 * Translates common English scheduling/venue keywords into Hindi when a dedicated Hindi value was not provided.
 */
export function translateCommonCoursePhrase(text: string, language: AppLang): string {
  if (!text || language !== "hi") return text;
  if (DEVANAGARI_RE.test(text)) return text;

  // Special case for the common default course overview sentence
  if (/detailed study of vedic philosophy/i.test(text) && /bhagavad-g/i.test(text)) {
    return "वैदिक दर्शन, भक्तिमय जीवनशैली और भगवद्गीता के ज्ञान का विस्तृत अध्ययन।";
  }

  let out = text;
  for (const [pattern, replacement] of COMMON_HI_MAP) {
    out = out.replace(pattern, replacement);
  }
  return out.replace(/\s{2,}/g, " ").trim();
}

export function formatCourseMode(mode: string | undefined, language: AppLang): string {
  const norm = (mode || "").trim().toLowerCase();
  if (norm === "both" || norm === "online and offline") {
    return language === "hi" ? "ऑनलाइन और ऑफलाइन" : "Online and Offline";
  }
  if (norm === "online" || norm === "online only") {
    return language === "hi" ? "ऑनलाइन" : "Online";
  }
  if (norm === "offline" || norm === "offline only") {
    return language === "hi" ? "ऑफलाइन" : "Offline";
  }
  if (norm.includes("self-paced")) {
    return language === "hi" ? "स्व-गति ई-लर्निंग" : mode || "Self-Paced E-Learning";
  }
  return resolveLocalizedField(mode, language, undefined, language === "hi" ? "ऑनलाइन / मंदिर हॉल" : "Online / Temple Hall");
}

export function getCourseCardLabels(language: AppLang) {
  if (language === "hi") {
    return {
      byPrefix: "प्रस्तुति: ",
      freeBadge: "निःशुल्क",
      paidBadge: "सशुल्क",
      startDatePrefix: "प्रारंभ तिथि - ",
      certificateCourse: "प्रमाणपत्र पाठ्यक्रम",
      roomLabel: "कक्ष:",
      modeLabel: "माध्यम:",
      enrollNow: "अभी नामांकन करें",
      defaultVenue: "मुख्य मंदिर हॉल",
      defaultInstructor: "वैदिक आचार्य",
      defaultDescription: "वैदिक दर्शन, भक्तिमय जीवनशैली और भगवद्गीता के ज्ञान का विस्तृत अध्ययन।",
    };
  }
  return {
    byPrefix: "By ",
    freeBadge: "FREE",
    paidBadge: "PAID",
    startDatePrefix: "Start date - ",
    certificateCourse: "Certificate Course",
    roomLabel: "Room:",
    modeLabel: "Mode:",
    enrollNow: "Enroll Now",
    defaultVenue: "Main Temple Hall",
    defaultInstructor: "Vedic Faculty",
    defaultDescription: "A detailed study of Vedic philosophy, devotional lifestyle, and Bhagavad-gita wisdom.",
  };
}
