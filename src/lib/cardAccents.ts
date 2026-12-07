export interface CardAccentTheme {
  name: string;
  cardBorder: string;
  thumbFrame: string;
  titleColor: string;
  shadow: string;
}

export const CARD_ACCENTS: CardAccentTheme[] = [
  {
    name: "green",
    cardBorder: "border-[3px] border-emerald-500 hover:border-emerald-600",
    thumbFrame: "bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-500",
    titleColor: "text-emerald-950 group-hover:text-emerald-700",
    shadow: "shadow-md shadow-emerald-900/10 hover:shadow-xl",
  },
  {
    name: "orange",
    cardBorder: "border-[3px] border-orange-500 hover:border-orange-600",
    thumbFrame: "bg-gradient-to-r from-orange-600 via-amber-500 to-orange-500",
    titleColor: "text-orange-950 group-hover:text-orange-700",
    shadow: "shadow-md shadow-orange-900/10 hover:shadow-xl",
  },
  {
    name: "blue",
    cardBorder: "border-[3px] border-blue-500 hover:border-blue-600",
    thumbFrame: "bg-gradient-to-r from-blue-600 via-sky-500 to-indigo-500",
    titleColor: "text-blue-950 group-hover:text-blue-700",
    shadow: "shadow-md shadow-blue-900/10 hover:shadow-xl",
  },
  {
    name: "purple",
    cardBorder: "border-[3px] border-purple-500 hover:border-purple-600",
    thumbFrame: "bg-gradient-to-r from-purple-600 via-fuchsia-500 to-indigo-500",
    titleColor: "text-purple-950 group-hover:text-purple-700",
    shadow: "shadow-md shadow-purple-900/10 hover:shadow-xl",
  },
  {
    name: "amber",
    cardBorder: "border-[3px] border-amber-500 hover:border-amber-600",
    thumbFrame: "bg-gradient-to-r from-amber-500 via-yellow-500 to-orange-500",
    titleColor: "text-amber-950 group-hover:text-amber-700",
    shadow: "shadow-md shadow-amber-900/10 hover:shadow-xl",
  },
  {
    name: "teal",
    cardBorder: "border-[3px] border-teal-500 hover:border-teal-600",
    thumbFrame: "bg-gradient-to-r from-teal-600 via-cyan-500 to-emerald-500",
    titleColor: "text-teal-950 group-hover:text-teal-700",
    shadow: "shadow-md shadow-teal-900/10 hover:shadow-xl",
  },
];

export function getCardAccent(index: number): CardAccentTheme {
  return CARD_ACCENTS[Math.abs(index) % CARD_ACCENTS.length];
}
