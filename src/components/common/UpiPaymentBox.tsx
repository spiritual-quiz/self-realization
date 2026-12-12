"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  Check,
  Copy,
  ExternalLink,
  QrCode,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import {
  buildUpiIntentUrls,
  extractNumericAmount,
  subscribePaymentSettings,
  UpiPaymentSettings,
} from "@/lib/paymentSettings";

interface UpiPaymentBoxProps {
  language: "en" | "hi";
  courseTitle: string;
  priceLabel?: string;
  customQrUrl?: string;
  customUpiId?: string;
  customPayeeName?: string;
  utrValue: string;
  onUtrChange: (val: string) => void;
}

export default function UpiPaymentBox({
  language,
  courseTitle,
  priceLabel,
  customQrUrl,
  customUpiId,
  customPayeeName,
  utrValue,
  onUtrChange,
}: UpiPaymentBoxProps) {
  const [globalSettings, setGlobalSettings] = useState<UpiPaymentSettings>({
    upiId: "",
    payeeName: "SelfRealization Outreach",
    qrImageUrl: "",
  });
  const [generatedQrDataUrl, setGeneratedQrDataUrl] = useState<string>("");
  const [copiedUpi, setCopiedUpi] = useState(false);

  useEffect(() => {
    const unsub = subscribePaymentSettings(setGlobalSettings);
    return () => unsub();
  }, []);

  const effectiveUpiId = (customUpiId || globalSettings.upiId || "").trim();
  const effectivePayeeName =
    (customPayeeName || globalSettings.payeeName || "SelfRealization Outreach").trim();
  const effectiveUploadedQr = (customQrUrl || globalSettings.qrImageUrl || "").trim();
  const numericAmount = extractNumericAmount(priceLabel);
  const amountDisplay = numericAmount > 0 ? `₹${numericAmount}` : priceLabel || "₹500";

  const upiLinks = effectiveUpiId
    ? buildUpiIntentUrls({
        upiId: effectiveUpiId,
        payeeName: effectivePayeeName,
        amount: numericAmount,
        note: courseTitle,
      })
    : null;

  // Generate dynamic QR automatically when UPI ID is present and no custom uploaded QR image is set
  useEffect(() => {
    let active = true;
    if (!effectiveUploadedQr && upiLinks?.generic) {
      QRCode.toDataURL(upiLinks.generic, {
        width: 300,
        margin: 2,
        color: { dark: "#064E3B", light: "#FFFFFF" },
      })
        .then((url) => {
          if (active) setGeneratedQrDataUrl(url);
        })
        .catch(() => {
          if (active) setGeneratedQrDataUrl("");
        });
    } else {
      setGeneratedQrDataUrl("");
    }
    return () => {
      active = false;
    };
  }, [effectiveUploadedQr, upiLinks?.generic]);

  const qrToDisplay = effectiveUploadedQr || generatedQrDataUrl;

  const handleCopyUpi = () => {
    if (!effectiveUpiId) return;
    navigator.clipboard?.writeText(effectiveUpiId).catch(() => {});
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 1800);
  };

  return (
    <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-amber-50/90 via-white to-emerald-50/70 p-4 space-y-3.5 shadow-sm">
      {/* Amount & Instruction Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-amber-200/80">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <QrCode className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-black text-amber-950">
              {language === "hi" ? "PhonePe / UPI QR भुगतान" : "Scan QR or Pay via UPI App"}
            </p>
            <p className="text-[11px] text-slate-600 font-medium">
              {effectivePayeeName}
            </p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full bg-emerald-600 text-white text-xs sm:text-sm font-black shadow-xs shrink-0">
          {amountDisplay}
        </span>
      </div>

      {/* QR Display */}
      {qrToDisplay ? (
        <div className="flex flex-col items-center justify-center bg-white rounded-2xl p-3 border border-emerald-200 shadow-xs">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={qrToDisplay}
            alt="PhonePe Business UPI QR Code"
            className="w-44 h-44 sm:w-48 sm:h-48 object-contain rounded-xl border border-slate-100"
          />
          <p className="text-[11px] text-slate-600 font-semibold mt-2 text-center">
            {language === "hi"
              ? `किसी भी UPI ऐप (PhonePe / GPay / Paytm) से ${amountDisplay} स्कैन कर भुगतान करें`
              : `Scan with PhonePe, Google Pay, Paytm or BHIM to pay ${amountDisplay}`}
          </p>
        </div>
      ) : (
        <div className="rounded-xl bg-amber-100/70 border border-amber-300 p-3 text-center text-xs text-amber-950 font-semibold">
          {language === "hi"
            ? "एडमिन द्वारा QR कोड / UPI ID शीघ्र जोड़ा जा रहा है। यदि भुगतान हो चुका है तो नीचे UTR दर्ज करें।"
            : "UPI QR / UPI ID has not been configured in Admin yet. Please ask Admin to upload the PhonePe Business QR under Courses & Live Classes."}
        </div>
      )}

      {/* Direct Mobile App Buttons + Copy UPI ID */}
      {upiLinks && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">
                {language === "hi" ? "व्यापारिक UPI ID" : "Business UPI ID"}
              </span>
              <span className="text-xs font-mono font-bold text-slate-900 truncate block">
                {effectiveUpiId}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopyUpi}
              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-emerald-50 border border-slate-300 text-xs font-bold text-slate-700 flex items-center gap-1 shrink-0 cursor-pointer"
            >
              {copiedUpi ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">{language === "hi" ? "कॉपी हुआ" : "Copied"}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>{language === "hi" ? "कॉपी करें" : "Copy"}</span>
                </>
              )}
            </button>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-bold text-emerald-900 flex items-center gap-1">
              <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {language === "hi"
                  ? "मोबाइल पर सीधे UPI ऐप खोलकर भुगतान करें:"
                  : "On Mobile? Tap to Open App Directly:"}
              </span>
            </p>
            <div className="grid grid-cols-2 gap-2">
              <a
                href={upiLinks.phonepe}
                className="py-2 px-3 rounded-xl bg-[#5F259F] hover:bg-[#4c1d80] text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-xs transition-colors text-center"
              >
                <span>PhonePe</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={upiLinks.gpay}
                className="py-2 px-3 rounded-xl bg-[#1A73E8] hover:bg-[#1557b0] text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-xs transition-colors text-center"
              >
                <span>Google Pay</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={upiLinks.paytm}
                className="py-2 px-3 rounded-xl bg-[#00BAF2] hover:bg-[#0099c7] text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 shadow-xs transition-colors text-center"
              >
                <span>Paytm</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={upiLinks.generic}
                className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-xs transition-colors text-center"
              >
                <span>{language === "hi" ? "अन्य UPI ऐप" : "Any UPI App"}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* 12-Digit UTR / Transaction Reference Input */}
      <div className="space-y-1 pt-1">
        <label className="text-[11px] font-black text-amber-950 uppercase flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>
            {language === "hi"
              ? "भुगतान के बाद 12 अंकों का UTR / ट्रांज़ैक्शन नंबर दर्ज करें *"
              : "Enter 12-Digit UPI UTR / Transaction ID *"}
          </span>
        </label>
        <input
          type="text"
          required
          minLength={8}
          maxLength={28}
          value={utrValue}
          onChange={(e) => onUtrChange(e.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase())}
          placeholder={language === "hi" ? "उदा. 432198765432 (PhonePe/GPay में देखें)" : "e.g. 432198765432 (Shown on receipt)"}
          className="w-full px-3 py-2 rounded-xl border-2 border-emerald-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 outline-hidden text-xs sm:text-sm font-mono font-bold bg-white"
        />
        <p className="text-[10px] text-slate-600 leading-snug">
          {language === "hi"
            ? "भुगतान करने के बाद PhonePe/GPay रसीद में दिखने वाला 12 अंकों का UTR नंबर यहाँ भरें और पंजीकरण पूरा करें।"
            : "After completing the payment in PhonePe/GPay, copy the 12-digit UTR / UPI Ref No. from your receipt and submit."}
        </p>
      </div>
    </div>
  );
}
