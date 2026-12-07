export interface CardAccentTheme {
  name: string;
  cardBorder: string;
  cardAura: string;
  thumbFrame: string;
  titleColor: string;
  badgeStyle: string;
}

export const CARD_ACCENTS: CardAccentTheme[] = [
  {
    name: "blue",
    cardBorder: "border-[2.5px] border-blue-500 ring-4 ring-blue-400/25 hover:border-blue-600 hover:ring-blue-500/40",
    cardAura: "shadow-[0_0_26px_rgba(59,130,246,0.34)] hover:shadow-[0_0_36px_rgba(37,99,235,0.48)]",
    thumbFrame: "bg-gradient-to-r from-blue-600 via-sky-500 to-indigo-500",
    titleColor: "text-blue-950 group-hover:text-blue-700",
    badgeStyle: "bg-blue-600 text-white",
  },
  {
    name: "green",
    cardBorder: "border-[2.5px] border-emerald-500 ring-4 ring-emerald-400/25 hover:border-emerald-600 hover:ring-emerald-500/40",
    cardAura: "shadow-[0_0_26px_rgba(16,185,129,0.34)] hover:shadow-[0_0_36px_rgba(5,150,105,0.48)]",
    thumbFrame: "bg-gradient-to-r from-emerald-600 via-teal-500 to-green-500",
    titleColor: "text-emerald-950 group-hover:text-emerald-700",
    badgeStyle: "bg-emerald-600 text-white",
  },
  {
    name: "pink",
    cardBorder: "border-[2.5px] border-pink-500 ring-4 ring-pink-400/25 hover:border-pink-600 hover:ring-pink-500/40",
    cardAura: "shadow-[0_0_26px_rgba(236,72,153,0.34)] hover:shadow-[0_0_36px_rgba(219,39,119,0.48)]",
    thumbFrame: "bg-gradient-to-r from-pink-600 via-rose-500 to-fuchsia-500",
    titleColor: "text-pink-950 group-hover:text-pink-700",
    badgeStyle: "bg-pink-600 text-white",
  },
  {
    name: "orange",
    cardBorder: "border-[2.5px] border-orange-500 ring-4 ring-orange-400/25 hover:border-orange-600 hover:ring-orange-500/40",
    cardAura: "shadow-[0_0_26px_rgba(249,115,22,0.36)] hover:shadow-[0_0_36px_rgba(234,88,12,0.50)]",
    thumbFrame: "bg-gradient-to-r from-orange-600 via-amber-500 to-orange-500",
    titleColor: "text-orange-950 group-hover:text-orange-700",
    badgeStyle: "bg-orange-600 text-white",
  },
  {
    name: "purple",
    cardBorder: "border-[2.5px] border-purple-500 ring-4 ring-purple-400/25 hover:border-purple-600 hover:ring-purple-500/40",
    cardAura: "shadow-[0_0_26px_rgba(168,85,247,0.34)] hover:shadow-[0_0_36px_rgba(147,51,234,0.48)]",
    thumbFrame: "bg-gradient-to-r from-purple-600 via-fuchsia-500 to-indigo-500",
    titleColor: "text-purple-950 group-hover:text-purple-700",
    badgeStyle: "bg-purple-600 text-white",
  },
  {
    name: "teal",
    cardBorder: "border-[2.5px] border-teal-500 ring-4 ring-teal-400/25 hover:border-teal-600 hover:ring-teal-500/40",
    cardAura: "shadow-[0_0_26px_rgba(20,184,166,0.34)] hover:shadow-[0_0_36px_rgba(13,148,136,0.48)]",
    thumbFrame: "bg-gradient-to-r from-teal-600 via-cyan-500 to-emerald-500",
    titleColor: "text-teal-950 group-hover:text-teal-700",
    badgeStyle: "bg-teal-600 text-white",
  },
];

export function getCardAccent(index: number): CardAccentTheme {
  return CARD_ACCENTS[Math.abs(index) % CARD_ACCENTS.length];
}
