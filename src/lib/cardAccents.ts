import type { CSSProperties } from "react";

export interface CardAccentTheme {
  name: string;
  cardBorder: string;
  cardAura: string;
  cardStyle: CSSProperties;
  thumbFrame: string;
  titleColor: string;
  badgeStyle: string;
}

export const CARD_ACCENTS: CardAccentTheme[] = [
  {
    name: "blue",
    cardBorder: "border-[3px] border-blue-500 hover:border-blue-600",
    cardAura: "shadow-[0_0_24px_rgba(37,99,235,0.28)] hover:shadow-[0_0_32px_rgba(37,99,235,0.42)]",
    cardStyle: {
      borderWidth: "3px",
      borderStyle: "solid",
      borderColor: "#3B82F6",
      boxShadow: "0 0 0 4px rgba(59, 130, 246, 0.16), 0 10px 26px -4px rgba(37, 99, 235, 0.28)",
    },
    thumbFrame: "bg-gradient-to-r from-blue-600 via-sky-500 to-indigo-500",
    titleColor: "text-blue-950 group-hover:text-blue-700",
    badgeStyle: "bg-blue-600 text-white",
  },
  {
    name: "green",
    cardBorder: "border-[3px] border-emerald-500 hover:border-emerald-600",
    cardAura: "shadow-[0_0_24px_rgba(16,185,129,0.28)] hover:shadow-[0_0_32px_rgba(5,150,105,0.42)]",
    cardStyle: {
      borderWidth: "3px",
      borderStyle: "solid",
      borderColor: "#10B981",
      boxShadow: "0 0 0 4px rgba(16, 185, 129, 0.16), 0 10px 26px -4px rgba(5, 150, 105, 0.28)",
    },
    thumbFrame: "bg-gradient-to-r from-emerald-600 via-teal-500 to-green-500",
    titleColor: "text-emerald-950 group-hover:text-emerald-700",
    badgeStyle: "bg-emerald-600 text-white",
  },
  {
    name: "pink",
    cardBorder: "border-[3px] border-pink-500 hover:border-pink-600",
    cardAura: "shadow-[0_0_24px_rgba(236,72,153,0.28)] hover:shadow-[0_0_32px_rgba(219,39,119,0.42)]",
    cardStyle: {
      borderWidth: "3px",
      borderStyle: "solid",
      borderColor: "#EC4899",
      boxShadow: "0 0 0 4px rgba(236, 72, 153, 0.16), 0 10px 26px -4px rgba(219, 39, 119, 0.28)",
    },
    thumbFrame: "bg-gradient-to-r from-pink-600 via-rose-500 to-fuchsia-500",
    titleColor: "text-pink-950 group-hover:text-pink-700",
    badgeStyle: "bg-pink-600 text-white",
  },
  {
    name: "orange",
    cardBorder: "border-[3px] border-orange-500 hover:border-orange-600",
    cardAura: "shadow-[0_0_24px_rgba(249,115,22,0.30)] hover:shadow-[0_0_32px_rgba(234,88,12,0.44)]",
    cardStyle: {
      borderWidth: "3px",
      borderStyle: "solid",
      borderColor: "#F97316",
      boxShadow: "0 0 0 4px rgba(249, 115, 22, 0.18), 0 10px 26px -4px rgba(234, 88, 12, 0.30)",
    },
    thumbFrame: "bg-gradient-to-r from-orange-600 via-amber-500 to-orange-500",
    titleColor: "text-orange-950 group-hover:text-orange-700",
    badgeStyle: "bg-orange-600 text-white",
  },
  {
    name: "purple",
    cardBorder: "border-[3px] border-purple-500 hover:border-purple-600",
    cardAura: "shadow-[0_0_24px_rgba(168,85,247,0.28)] hover:shadow-[0_0_32px_rgba(147,51,234,0.42)]",
    cardStyle: {
      borderWidth: "3px",
      borderStyle: "solid",
      borderColor: "#A855F7",
      boxShadow: "0 0 0 4px rgba(168, 85, 247, 0.16), 0 10px 26px -4px rgba(147, 51, 234, 0.28)",
    },
    thumbFrame: "bg-gradient-to-r from-purple-600 via-fuchsia-500 to-indigo-500",
    titleColor: "text-purple-950 group-hover:text-purple-700",
    badgeStyle: "bg-purple-600 text-white",
  },
  {
    name: "teal",
    cardBorder: "border-[3px] border-teal-500 hover:border-teal-600",
    cardAura: "shadow-[0_0_24px_rgba(20,184,166,0.28)] hover:shadow-[0_0_32px_rgba(13,148,136,0.42)]",
    cardStyle: {
      borderWidth: "3px",
      borderStyle: "solid",
      borderColor: "#14B8A6",
      boxShadow: "0 0 0 4px rgba(20, 184, 166, 0.16), 0 10px 26px -4px rgba(13, 148, 136, 0.28)",
    },
    thumbFrame: "bg-gradient-to-r from-teal-600 via-cyan-500 to-emerald-500",
    titleColor: "text-teal-950 group-hover:text-teal-700",
    badgeStyle: "bg-teal-600 text-white",
  },
];

export function getCardAccent(index: number): CardAccentTheme {
  return CARD_ACCENTS[Math.abs(index) % CARD_ACCENTS.length];
}

/**
 * Formats bilingual quiz headings with Hindi first followed by English:
 * e.g. "रामायण / Ramayan"
 */
export function formatQuizBilingualHeading(title: any, fallback = "Vedic Quiz"): string {
  if (!title) return fallback;
  if (typeof title === "string") return title.trim() || fallback;
  const hi = String(title.hi || "").trim();
  const en = String(title.en || "").trim();
  if (hi && en && hi.toLowerCase() !== en.toLowerCase()) {
    return `${hi} / ${en}`;
  }
  return hi || en || fallback;
}

export function getQuizBilingualDesc(description: any): { hi: string; en: string } {
  if (!description) return { hi: "", en: "" };
  if (typeof description === "string") {
    return { hi: "", en: description.trim() };
  }
  return {
    hi: String(description.hi || "").trim(),
    en: String(description.en || "").trim(),
  };
}

/**
 * Picks text strictly in the active language ('hi' or 'en'),
 * falling back to the alternate language only if the chosen language is empty.
 */
export function getLocalizedQuizText(value: any, language: "en" | "hi", fallback = ""): string {
  if (!value) return fallback;
  if (typeof value === "string") return value.trim() || fallback;
  const primary = String(value[language] || "").trim();
  if (primary) return primary;
  const secondary = String(value[language === "hi" ? "en" : "hi"] || "").trim();
  return secondary || fallback;
}

