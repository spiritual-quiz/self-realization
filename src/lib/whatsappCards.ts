import { db } from "./firebase/client";
import { collection, doc, setDoc, deleteDoc, getDocs, onSnapshot } from "firebase/firestore";
import { broadcastCatalogChange } from "./catalogSync";

export interface WhatsappCommunityCard {
  id: string;
  title: string;
  subtitle?: string;
  description: string;
  image: string;
  whatsappUrl: string;
  buttonText?: string;
  badgeText?: string;
  active?: boolean;
  createdAt?: string;
}

const LOCAL_KEY = "sr_whatsapp_cards";

function saveWhatsappCardsLocallySafely(list: WhatsappCommunityCard[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
  } catch (e) {
    // Ignore localStorage quota overflow — Firestore remains primary
  }
}

export function getStoredWhatsappCards(): WhatsappCommunityCard[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch (e) {}
  return [];
}

export async function fetchWhatsappCardsFromFirestore(): Promise<WhatsappCommunityCard[]> {
  try {
    const snap = await getDocs(collection(db, "whatsappCards"));
    const list: WhatsappCommunityCard[] = [];
    snap.forEach((d) => {
      list.push({ id: d.id, ...d.data() } as WhatsappCommunityCard);
    });
    list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    saveWhatsappCardsLocallySafely(list);
    return list;
  } catch (e) {
    console.warn("fetchWhatsappCardsFromFirestore fallback:", e);
    return getStoredWhatsappCards();
  }
}

export function subscribeWhatsappCards(cb: (list: WhatsappCommunityCard[]) => void): () => void {
  let unsub: (() => void) | null = null;
  try {
    unsub = onSnapshot(
      collection(db, "whatsappCards"),
      (snap) => {
        const list: WhatsappCommunityCard[] = [];
        snap.forEach((d) => {
          list.push({ id: d.id, ...d.data() } as WhatsappCommunityCard);
        });
        list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        saveWhatsappCardsLocallySafely(list);
        cb(list);
      },
      (err) => console.warn("whatsappCards onSnapshot notice:", err)
    );
  } catch (e) {}

  return () => {
    if (unsub) unsub();
  };
}

export async function saveWhatsappCard(card: WhatsappCommunityCard): Promise<WhatsappCommunityCard[]> {
  const cleanCard: WhatsappCommunityCard = JSON.parse(
    JSON.stringify({
      ...card,
      active: card.active !== false,
      buttonText: card.buttonText?.trim() || "Join",
      badgeText: card.badgeText?.trim() || "Daily Darshan • WhatsApp",
      createdAt: card.createdAt || new Date().toISOString(),
    })
  );

  const current = getStoredWhatsappCards();
  const exists = current.some((c) => c.id === cleanCard.id);
  const updated = exists
    ? current.map((c) => (c.id === cleanCard.id ? cleanCard : c))
    : [cleanCard, ...current];

  saveWhatsappCardsLocallySafely(updated);

  try {
    await setDoc(doc(db, "whatsappCards", cleanCard.id), cleanCard, { merge: true });
  } catch (e) {
    console.warn("saveWhatsappCard Firestore warning:", e);
  }

  broadcastCatalogChange("whatsapp", "save", cleanCard.id);
  return updated;
}

export async function deleteWhatsappCard(cardId: string): Promise<WhatsappCommunityCard[]> {
  const updated = getStoredWhatsappCards().filter((c) => c.id !== cardId);
  saveWhatsappCardsLocallySafely(updated);
  try {
    await deleteDoc(doc(db, "whatsappCards", cardId));
  } catch (e) {
    console.warn("deleteWhatsappCard Firestore warning:", e);
  }
  broadcastCatalogChange("whatsapp", "delete", cardId);
  return updated;
}
