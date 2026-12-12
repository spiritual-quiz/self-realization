import { db } from "@/lib/firebase/client";
import { doc, getDoc, setDoc, onSnapshot } from "firebase/firestore";
import { broadcastCatalogChange } from "@/lib/catalogSync";

export interface UpiPaymentSettings {
  upiId: string;
  payeeName: string;
  qrImageUrl: string;
  instructions?: string;
  updatedAt?: string;
}

const LOCAL_PAYMENT_KEY = "sr_upi_payment_settings";

const DEFAULT_SETTINGS: UpiPaymentSettings = {
  upiId: "",
  payeeName: "SelfRealization Outreach",
  qrImageUrl: "",
  instructions: "",
};

export function loadLocalPaymentSettings(): UpiPaymentSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(LOCAL_PAYMENT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        upiId: (parsed.upiId || "").trim(),
        payeeName: (parsed.payeeName || DEFAULT_SETTINGS.payeeName).trim(),
        qrImageUrl: parsed.qrImageUrl || "",
        instructions: parsed.instructions || "",
        updatedAt: parsed.updatedAt,
      };
    }
  } catch (e) {}
  return DEFAULT_SETTINGS;
}

export async function fetchPaymentSettings(): Promise<UpiPaymentSettings> {
  try {
    const snap = await getDoc(doc(db, "settings", "upiPayment"));
    if (snap.exists()) {
      const data = snap.data() as UpiPaymentSettings;
      const normalized: UpiPaymentSettings = {
        upiId: (data.upiId || "").trim(),
        payeeName: (data.payeeName || DEFAULT_SETTINGS.payeeName).trim(),
        qrImageUrl: data.qrImageUrl || "",
        instructions: data.instructions || "",
        updatedAt: data.updatedAt,
      };
      if (typeof window !== "undefined") {
        localStorage.setItem(LOCAL_PAYMENT_KEY, JSON.stringify(normalized));
      }
      return normalized;
    }
  } catch (e) {}
  return loadLocalPaymentSettings();
}

export async function savePaymentSettings(settings: UpiPaymentSettings): Promise<UpiPaymentSettings> {
  const clean: UpiPaymentSettings = {
    upiId: settings.upiId.trim(),
    payeeName: settings.payeeName.trim() || DEFAULT_SETTINGS.payeeName,
    qrImageUrl: settings.qrImageUrl || "",
    instructions: (settings.instructions || "").trim(),
    updatedAt: new Date().toISOString(),
  };

  if (typeof window !== "undefined") {
    localStorage.setItem(LOCAL_PAYMENT_KEY, JSON.stringify(clean));
  }

  try {
    await setDoc(doc(db, "settings", "upiPayment"), clean, { merge: true });
    broadcastCatalogChange("classes", "save", "upiPayment");
  } catch (e) {
    console.warn("Firestore payment settings save notice:", e);
  }
  return clean;
}

export function subscribePaymentSettings(cb: (settings: UpiPaymentSettings) => void): () => void {
  if (typeof window === "undefined") return () => {};
  cb(loadLocalPaymentSettings());
  let unsubSnap: (() => void) | null = null;
  try {
    unsubSnap = onSnapshot(doc(db, "settings", "upiPayment"), (snap) => {
      if (snap.exists()) {
        const d = snap.data() as UpiPaymentSettings;
        const normalized: UpiPaymentSettings = {
          upiId: (d.upiId || "").trim(),
          payeeName: (d.payeeName || DEFAULT_SETTINGS.payeeName).trim(),
          qrImageUrl: d.qrImageUrl || "",
          instructions: d.instructions || "",
          updatedAt: d.updatedAt,
        };
        localStorage.setItem(LOCAL_PAYMENT_KEY, JSON.stringify(normalized));
        cb(normalized);
      }
    });
  } catch (e) {}
  return () => {
    if (unsubSnap) unsubSnap();
  };
}

/**
 * Extracts a numeric INR amount from strings like `"₹500"`, `"500"`, `"INR 1,200"`.
 */
export function extractNumericAmount(price?: string | number | null): number {
  if (typeof price === "number") return isFinite(price) && price > 0 ? price : 0;
  if (!price) return 0;
  const cleaned = String(price).replace(/,/g, "");
  const match = cleaned.match(/(\d+(?:\.\d{1,2})?)/);
  if (!match) return 0;
  const val = parseFloat(match[1]);
  return isFinite(val) && val > 0 ? val : 0;
}

/**
 * Builds standard UPI intent & app-specific PhonePe / GPay / Paytm deep links for mobile.
 */
export function buildUpiIntentUrls(opts: {
  upiId: string;
  payeeName: string;
  amount: number;
  note?: string;
}) {
  const pa = opts.upiId.trim();
  const pn = opts.payeeName.trim() || "SelfRealization";
  const tn = (opts.note || "Course Registration").replace(/[^a-zA-Z0-9 .-]/g, "").slice(0, 50) || "Course Fee";
  const params = new URLSearchParams({
    pa,
    pn,
    tn,
    cu: "INR",
  });
  if (opts.amount > 0) {
    params.set("am", opts.amount.toFixed(2).replace(/\.00$/, ""));
  }
  const qs = params.toString();
  return {
    generic: `upi://pay?${qs}`,
    phonepe: `phonepe://pay?${qs}`,
    gpay: `tez://upi/pay?${qs}`,
    paytm: `paytmmp://pay?${qs}`,
  };
}
