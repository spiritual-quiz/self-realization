import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";

const ADMIN_EMAIL = "madhavcarandas@gmail.com";

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface DetailRow {
  label: string;
  valueHtml: string;
}

interface ThemeConfig {
  bgPage: string;
  borderOuter: string;
  headerGrad: string;
  eyebrowColor: string;
  subtitleColor: string;
  bannerBg: string;
  bannerBorder: string;
  bannerTitleColor: string;
  bannerTextColor: string;
  sectionTitleColor: string;
  sectionBorderColor: string;
  footerBg: string;
  footerBorder: string;
  footerColor: string;
  btnSecondaryBg: string;
}

const THEMES: Record<string, ThemeConfig> = {
  // Gold / Amber — Post-Quiz Free Classes
  amber: {
    bgPage: "#F7F4EE",
    borderOuter: "#F59E0B",
    headerGrad: "linear-gradient(135deg, #78350F 0%, #B45309 50%, #D97706 100%)",
    eyebrowColor: "#FDE68A",
    subtitleColor: "#FEF3C7",
    bannerBg: "#FEF3C7",
    bannerBorder: "#D97706",
    bannerTitleColor: "#92400E",
    bannerTextColor: "#78350F",
    sectionTitleColor: "#78350F",
    sectionBorderColor: "#FDE68A",
    footerBg: "#FDF8EE",
    footerBorder: "#FDE68A",
    footerColor: "#92400E",
    btnSecondaryBg: "#78350F",
  },
  // Emerald Green — LMS Course Registration
  emerald: {
    bgPage: "#F0FDF4",
    borderOuter: "#10B981",
    headerGrad: "linear-gradient(135deg, #064E3B 0%, #047857 50%, #10B981 100%)",
    eyebrowColor: "#A7F3D0",
    subtitleColor: "#D1FAE5",
    bannerBg: "#ECFDF5",
    bannerBorder: "#059669",
    bannerTitleColor: "#065F46",
    bannerTextColor: "#047857",
    sectionTitleColor: "#065F46",
    sectionBorderColor: "#A7F3D0",
    footerBg: "#ECFDF5",
    footerBorder: "#A7F3D0",
    footerColor: "#065F46",
    btnSecondaryBg: "#0F172A",
  },
  // Royal Sapphire Blue — Courses Enroll Now
  royalBlue: {
    bgPage: "#EFF6FF",
    borderOuter: "#3B82F6",
    headerGrad: "linear-gradient(135deg, #1E3A8A 0%, #1D4ED8 50%, #2563EB 100%)",
    eyebrowColor: "#BFDBFE",
    subtitleColor: "#DBEAFE",
    bannerBg: "#EFF6FF",
    bannerBorder: "#2563EB",
    bannerTitleColor: "#1E40AF",
    bannerTextColor: "#1D4ED8",
    sectionTitleColor: "#1E3A8A",
    sectionBorderColor: "#BFDBFE",
    footerBg: "#EFF6FF",
    footerBorder: "#BFDBFE",
    footerColor: "#1E40AF",
    btnSecondaryBg: "#1E3A8A",
  },
  // Deep Saffron / Orange — Live Like a Monk
  saffron: {
    bgPage: "#FFF7ED",
    borderOuter: "#EA580C",
    headerGrad: "linear-gradient(135deg, #7C2D12 0%, #C2410C 50%, #EA580C 100%)",
    eyebrowColor: "#FED7AA",
    subtitleColor: "#FFEDD5",
    bannerBg: "#FFF7ED",
    bannerBorder: "#EA580C",
    bannerTitleColor: "#9A3412",
    bannerTextColor: "#C2410C",
    sectionTitleColor: "#9A3412",
    sectionBorderColor: "#FED7AA",
    footerBg: "#FFF7ED",
    footerBorder: "#FED7AA",
    footerColor: "#9A3412",
    btnSecondaryBg: "#7C2D12",
  },
  // Royal Purple — Contact Inquiries
  plum: {
    bgPage: "#F5F3FF",
    borderOuter: "#8B5CF6",
    headerGrad: "linear-gradient(135deg, #4C1D95 0%, #6D28D9 50%, #7C3AED 100%)",
    eyebrowColor: "#DDD6FE",
    subtitleColor: "#EDE9FE",
    bannerBg: "#F5F3FF",
    bannerBorder: "#7C3AED",
    bannerTitleColor: "#5B21B6",
    bannerTextColor: "#6D28D9",
    sectionTitleColor: "#4C1D95",
    sectionBorderColor: "#DDD6FE",
    footerBg: "#F5F3FF",
    footerBorder: "#DDD6FE",
    footerColor: "#5B21B6",
    btnSecondaryBg: "#4C1D95",
  },
  // Teal / Cyan — Student LMS Registration Acknowledgement
  teal: {
    bgPage: "#F0FDFA",
    borderOuter: "#14B8A6",
    headerGrad: "linear-gradient(135deg, #134E4A 0%, #0F766E 50%, #0D9488 100%)",
    eyebrowColor: "#99F6E4",
    subtitleColor: "#CCFBF1",
    bannerBg: "#F0FDFA",
    bannerBorder: "#0D9488",
    bannerTitleColor: "#115E59",
    bannerTextColor: "#0F766E",
    sectionTitleColor: "#134E4A",
    sectionBorderColor: "#99F6E4",
    footerBg: "#F0FDFA",
    footerBorder: "#99F6E4",
    footerColor: "#115E59",
    btnSecondaryBg: "#134E4A",
  },
};

function renderBrandedEmail(opts: {
  theme: ThemeConfig;
  eyebrow: string;
  heading: string;
  subheading: string;
  bannerTitle: string;
  bannerBodyHtml: string;
  sectionHeading: string;
  rows: DetailRow[];
  cleanPhone?: string;
  whatsappLabel?: string;
  showAdminButton?: boolean;
  adminButtonLabel?: string;
  footerLabel: string;
  footerRecipient: string;
}): string {
  const { theme } = opts;
  const rowsHtml = opts.rows
    .map(
      (r, idx) => `
                <tr${idx < opts.rows.length - 1 ? ' style="border-bottom:1px solid #F3F4F6;"' : ""}>
                  <td style="padding:10px 0;color:#6B7280;width:38%;font-weight:600;vertical-align:top;">${esc(r.label)}</td>
                  <td style="padding:10px 0;color:#111827;font-weight:600;vertical-align:top;">${r.valueHtml}</td>
                </tr>`
    )
    .join("");

  const hasValidPhone = Boolean(opts.cleanPhone && opts.cleanPhone.length >= 10);

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background-color:${theme.bgPage};font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:${theme.bgPage};padding:30px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width:620px;background:#FFFFFF;border-radius:20px;overflow:hidden;box-shadow:0 12px 36px rgba(0,0,0,0.08);border:2px solid ${theme.borderOuter};">
          <tr>
            <td style="background:${theme.headerGrad};padding:32px 24px;text-align:center;color:#FFFFFF;">
              <div style="font-size:12px;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:${theme.eyebrowColor};margin-bottom:6px;">
                ${esc(opts.eyebrow)}
              </div>
              <h1 style="margin:0;font-size:24px;font-weight:900;color:#FFFFFF;letter-spacing:-0.5px;">
                ${esc(opts.heading)}
              </h1>
              <p style="margin:8px 0 0;font-size:14px;color:${theme.subtitleColor};font-weight:600;">
                ${esc(opts.subheading)}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 28px 10px;">
              <div style="background:${theme.bannerBg};border-left:4px solid ${theme.bannerBorder};padding:14px 16px;border-radius:8px;">
                <p style="margin:0;font-size:13px;color:${theme.bannerTitleColor};font-weight:800;">
                  ${esc(opts.bannerTitle)}
                </p>
                <p style="margin:6px 0 0;font-size:13px;color:${theme.bannerTextColor};line-height:1.5;">
                  ${opts.bannerBodyHtml}
                </p>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:15px 28px 25px;">
              <h2 style="font-size:15px;color:${theme.sectionTitleColor};border-bottom:2px solid ${theme.sectionBorderColor};padding-bottom:8px;margin:0 0 14px;text-transform:uppercase;letter-spacing:1px;font-weight:800;">
                ${esc(opts.sectionHeading)}
              </h2>
              <table width="100%" cellspacing="0" cellpadding="0" style="font-size:13px;line-height:1.6;">
                ${rowsHtml}
              </table>
              ${
                hasValidPhone || opts.showAdminButton
                  ? `<div style="margin-top:24px;text-align:center;">
                ${
                  hasValidPhone
                    ? `<a href="https://wa.me/91${opts.cleanPhone!.slice(-10)}" style="display:inline-block;background:#059669;color:#FFFFFF;font-weight:800;font-size:13px;padding:12px 20px;border-radius:10px;text-decoration:none;margin:4px 6px;">
                  💬 ${esc(opts.whatsappLabel || "WhatsApp Candidate")}
                </a>`
                    : ""
                }
                ${
                  opts.showAdminButton
                    ? `<a href="https://selfrealization-platform.vercel.app/admin" style="display:inline-block;background:${theme.btnSecondaryBg};color:#FFFFFF;font-weight:800;font-size:13px;padding:12px 20px;border-radius:10px;text-decoration:none;margin:4px 6px;">
                  ${esc(opts.adminButtonLabel || "📊 Open Admin Console")}
                </a>`
                    : ""
                }
              </div>`
                  : ""
              }
            </td>
          </tr>
          <tr>
            <td style="background:${theme.footerBg};padding:16px 24px;text-align:center;border-top:1px solid ${theme.footerBorder};color:${theme.footerColor};font-size:11px;font-weight:600;">
              ${esc(opts.footerLabel)}<br>
              Direct Delivery to <strong>${esc(opts.footerRecipient)}</strong>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function getGmailTransport() {
  const user = (process.env.GMAIL_USER || ADMIN_EMAIL).trim();
  const pass = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  if (!user || !pass) return null;
  return {
    user,
    transporter: nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      requireTLS: true,
      family: 4,
      auth: { user, pass },
    } as any),
  };
}

async function dispatchEmail(opts: {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}): Promise<{ dispatched: boolean; provider: string | null; errorDetail: string | null }> {
  let errorDetail: string | null = null;

  // 1. Primary: Gmail SMTP via Nodemailer
  const gmail = getGmailTransport();
  if (gmail) {
    try {
      await gmail.transporter.sendMail({
        from: `SelfRealization Platform <${gmail.user}>`,
        to: opts.to,
        replyTo: opts.replyTo || undefined,
        subject: opts.subject,
        html: opts.html,
        text: opts.text,
      });
      return { dispatched: true, provider: "gmail_smtp", errorDetail: null };
    } catch (err: any) {
      errorDetail = `Gmail SMTP: ${err?.message || "send failed"}`;
      console.warn("Gmail SMTP warning:", err);
    }
  } else {
    errorDetail = "GMAIL_APP_PASSWORD is not configured";
  }

  // 2. Secondary: Resend API (if configured with a valid key)
  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  if (resendKey) {
    try {
      const resendRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "SelfRealization <onboarding@resend.dev>",
          to: [opts.to],
          reply_to: opts.replyTo || undefined,
          subject: opts.subject,
          html: opts.html,
        }),
      });
      const resendData = await resendRes.json().catch(() => ({}));
      if (resendRes.ok && resendData?.id) {
        return { dispatched: true, provider: "resend", errorDetail: null };
      }
      errorDetail = `${errorDetail ? errorDetail + " | " : ""}Resend: ${resendData?.message || "rejected"}`;
    } catch (err: any) {
      errorDetail = `${errorDetail ? errorDetail + " | " : ""}Resend: ${err?.message || "error"}`;
    }
  }

  return { dispatched: false, provider: null, errorDetail };
}

export async function POST(req: NextRequest) {
  try {
    const data = await req.json();
    const { type, details = {} } = data;
    const istTimestamp = `${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST`;

    // =========================================================================
    // 1. PASSWORD RESET
    // =========================================================================
    if (type === "password_reset") {
      const resetUrl =
        details.resetUrl ||
        `https://selfrealization-platform.vercel.app/admin/login?mode=reset&token=${details.token || Date.now()}&email=${encodeURIComponent(details.email || ADMIN_EMAIL)}`;

      const resetHtml = renderBrandedEmail({
        theme: THEMES.plum,
        eyebrow: "✦ SELFREALIZATION ADMIN SECURITY ✦",
        heading: "Admin Password Reset Request",
        subheading: "SelfRealization Portal Security Verification",
        bannerTitle: "🔒 Official Password Reset Link Generated",
        bannerBodyHtml: `Click below to set a new administrator password for <strong>${esc(details.email || ADMIN_EMAIL)}</strong>.`,
        sectionHeading: "Reset Verification Details",
        rows: [
          { label: "👤 Admin Account:", valueHtml: esc(details.email || ADMIN_EMAIL) },
          {
            label: "🔗 Password Reset Link:",
            valueHtml: `<a href="${esc(resetUrl)}" style="color:#6D28D9;font-weight:800;word-break:break-all;">Reset Admin Password Now &rarr;</a>`,
          },
          { label: "⏰ Requested On:", valueHtml: esc(istTimestamp) },
        ],
        showAdminButton: false,
        footerLabel: "SelfRealization Admin Portal • Security Notification",
        footerRecipient: ADMIN_EMAIL,
      });

      const primary = await dispatchEmail({
        to: ADMIN_EMAIL,
        subject: "🔒 Password Reset Link - SelfRealization Admin Portal",
        html: resetHtml,
        text: `Admin Account: ${details.email || ADMIN_EMAIL}\nPassword Reset Link: ${resetUrl}\nRequested On: ${istTimestamp}`,
      });

      let dispatched = primary.dispatched;
      let provider = primary.provider;
      if (!dispatched) {
        try {
          const fsRes = await fetch(`https://formsubmit.co/ajax/${ADMIN_EMAIL}`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
              Referer: "https://selfrealization-platform.vercel.app/admin/login",
              Origin: "https://selfrealization-platform.vercel.app",
            },
            body: JSON.stringify({
              _subject: "🔒 Password Reset Link - SelfRealization Admin Portal",
              _template: "box",
              _captcha: "false",
              "ADMIN ACCOUNT": details.email || ADMIN_EMAIL,
              "PASSWORD RESET LINK": resetUrl,
            }),
          });
          const fsData = await fsRes.json().catch(() => ({}));
          if (fsRes.ok && fsData?.success !== "false") {
            dispatched = true;
            provider = "formsubmit";
          }
        } catch (e) {
          console.warn("FormSubmit password reset notice:", e);
        }
      }

      return NextResponse.json({
        success: true,
        emailDispatched: dispatched,
        provider,
        resetUrl,
        recipient: ADMIN_EMAIL,
        timestamp: new Date().toISOString(),
      });
    }

    // =========================================================================
    // 2. CLASS / QUIZ / LMS / MONK REGISTRATIONS & INQUIRIES
    // =========================================================================
    const cleanPhone = String(details.whatsapp || details.phone || details.mobile || "").replace(/\D/g, "");
    const rawEmail = typeof details.email === "string" ? details.email.trim() : "";
    const validReplyTo = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail : undefined;

    const resolvedClassTitle =
      typeof details.classTitle === "object"
        ? details.classTitle?.en || details.classTitle?.hi || "Live Class"
        : details.classTitle || "Live Class";

    const phoneLinkHtml = cleanPhone.length >= 10
      ? `<a href="https://wa.me/91${cleanPhone.slice(-10)}" style="color:#059669;text-decoration:none;font-weight:800;">${esc(details.whatsapp || details.phone || details.mobile)} 💬 (Click to WhatsApp)</a>`
      : esc(details.whatsapp || details.phone || details.mobile || "N/A");

    let subject = "New Notification from SelfRealization Platform";
    let messageBody = "";
    let htmlContent = "";

    const targetRecipient =
      type === "lms_approval_confirmation" && validReplyTo ? validReplyTo : ADMIN_EMAIL;

    if (type === "free_class_registration") {
      // THEME: GOLDEN / AMBER — Post-Quiz Free Devotional Classes
      subject = `🏆 [Vedic Quiz Free Class] ${details.name || "Seeker"} • ${details.occupation || "Candidate"} (${details.classMode || "Online"})`;
      messageBody = `New Free Class Registration (Post-Quiz Vedic Outreach)\nName: ${details.name}\nEmail: ${details.email}\nWhatsApp: ${details.whatsapp}\nGender: ${details.gender}\nAge: ${details.age}\nOccupation: ${details.occupation}\nClass Mode: ${details.classMode || "Online Zoom"}\nCurrent Residence: ${details.currentLocation}\nNative Hometown: ${details.nativePlace}\nQuiz: ${details.quizTitle || "Vedic Quiz"}\nScore: ${details.score ?? "N/A"}\nTimestamp: ${istTimestamp}`;

      htmlContent = renderBrandedEmail({
        theme: THEMES.amber,
        eyebrow: "✦ SELFREALIZATION QUIZ OUTREACH ✦",
        heading: "New Post-Quiz Free Class Registration",
        subheading: "Vedic Quiz Challenge & Free Devotional Classes",
        bannerTitle: "🏆 Quiz Participant Requested Free Spiritual Classes",
        bannerBodyHtml: `Seeker <strong>${esc(details.name || "Student")}</strong> completed the Vedic Quiz Challenge and enrolled in Free Spiritual Classes (<strong>${esc(details.classMode || "Online Zoom")}</strong>).`,
        sectionHeading: "Candidate Information",
        rows: [
          { label: "👤 Participant Name:", valueHtml: `<strong style="font-size:14px;">${esc(details.name || "N/A")}</strong>` },
          { label: "📱 WhatsApp Mobile:", valueHtml: phoneLinkHtml },
          { label: "✉️ Email Address:", valueHtml: esc(details.email || "N/A") },
          { label: "🎂 Age & Gender:", valueHtml: `${esc(details.age || "N/A")} Years • ${esc(details.gender || "Devotee")}` },
          { label: "💼 Occupation:", valueHtml: esc(details.occupation || "N/A") },
          { label: "🗣️ Preferred Language:", valueHtml: esc(details.language || "Hindi / English") },
          { label: "🏫 Class Attendance Mode:", valueHtml: `<strong style="color:#78350F;">${esc(details.classMode || "Online Zoom")}</strong>` },
          { label: "📍 Current Residence:", valueHtml: esc(details.currentLocation || "N/A") },
          { label: "🏡 Native Hometown:", valueHtml: esc(details.nativePlace || "N/A") },
          { label: "🏆 Quiz Challenge:", valueHtml: esc(details.quizTitle || "Bhagavad-gītā Wisdom Challenge") },
          { label: "⭐ Secured Score:", valueHtml: `<strong style="color:#059669;font-size:14px;">${esc(details.score ?? "N/A")}</strong>` },
          { label: "⏰ Registered On:", valueHtml: `<span style="color:#6B7280;font-size:12px;">${esc(istTimestamp)}</span>` },
        ],
        cleanPhone,
        whatsappLabel: "WhatsApp Candidate",
        showAdminButton: true,
        adminButtonLabel: "📊 Admin Console",
        footerLabel: "SelfRealization Quiz Outreach • Hare Krishna Movement",
        footerRecipient: targetRecipient,
      });
    } else if (type === "class_registration") {
      // THEME: ROYAL SAPPHIRE BLUE — Courses Enroll Now
      subject = `📘 [Course Enrollment] ${resolvedClassTitle} • ${details.fullName || "Student"} (${details.preferredMode || "Online"})`;
      messageBody = `New Course Enrollment Received on SelfRealization Platform\nCourse: ${resolvedClassTitle}\nParticipant Name: ${details.fullName}\nPhone Number: ${details.phone}\nEmail Address: ${details.email || "Not provided"}\n${details.age ? `Age: ${details.age}\n` : ""}Attendance Mode: ${details.preferredMode || "Online"}\n${details.paymentUtr ? `Paid Fee: ${details.price || "Paid"}\nUPI UTR Ref: ${details.paymentUtr}\n` : ""}Questions/Notes: ${details.questions || "None"}\nTimestamp: ${istTimestamp}`;

      const classRows: DetailRow[] = [
        { label: "📘 Course / Batch:", valueHtml: `<strong style="color:#1E40AF;font-size:14px;">${esc(resolvedClassTitle)}</strong>` },
        { label: "👤 Participant Name:", valueHtml: `<strong style="font-size:14px;">${esc(details.fullName || "N/A")}</strong>` },
        { label: "📱 Phone / WhatsApp:", valueHtml: phoneLinkHtml },
        { label: "✉️ Email Address:", valueHtml: esc(details.email || "Not provided") },
      ];
      if (details.age) {
        classRows.push({ label: "🎂 Age:", valueHtml: `${esc(details.age)} Years` });
      }
      if (details.isPaid || details.paymentUtr) {
        classRows.push(
          { label: "💳 Course Fee:", valueHtml: `<strong style="color:#059669;">${esc(details.price || "Paid")}</strong>` },
          { label: "🧾 UPI UTR / Ref:", valueHtml: `<strong style="font-family:monospace;color:#1E40AF;">${esc(details.paymentUtr || "Pending")}</strong>` }
        );
      }
      classRows.push(
        { label: "🏫 Attendance Mode:", valueHtml: `<strong style="color:#1D4ED8;">${esc(details.preferredMode || "Online")}</strong>` },
        { label: "✍️ Questions / Notes:", valueHtml: esc(details.questions || "None") },
        { label: "⏰ Enrolled On:", valueHtml: `<span style="color:#6B7280;font-size:12px;">${esc(istTimestamp)}</span>` }
      );

      htmlContent = renderBrandedEmail({
        theme: THEMES.royalBlue,
        eyebrow: "✦ SELFREALIZATION LIVE COURSES ✦",
        heading: "New Course Enrollment Received",
        subheading: "Courses Portal • Enroll Now Submission",
        bannerTitle: `📘 Course: ${resolvedClassTitle}`,
        bannerBodyHtml: `<strong>${esc(details.fullName || "Student")}</strong> has registered via the Courses <strong>Enroll Now</strong> form (${esc(details.preferredMode || "Online")}).`,
        sectionHeading: "Enrollment Details",
        rows: classRows,
        cleanPhone,
        whatsappLabel: "WhatsApp Student",
        showAdminButton: true,
        adminButtonLabel: "📊 View in Admin Console",
        footerLabel: "SelfRealization Live Courses • Hare Krishna Movement",
        footerRecipient: targetRecipient,
      });
    } else if (type === "lms_course_registration") {
      // THEME: EMERALD GREEN — LMS E-Learning Course Registration (Admin Alert)
      subject = `🎓 [LMS Course Registration] ${details.name || "Student"} • ${details.courseTitle || "E-Learning Course"}`;
      messageBody = `New E-Learning LMS Course Registration (Awaiting Admin Approval)\nCourse: ${details.courseTitle || "E-Learning Course"}\nName: ${details.name}\nEmail: ${details.email}\nWhatsApp: ${details.whatsapp}\nGender: ${details.gender}\nAge: ${details.age}\nOccupation: ${details.occupation}\nCurrent Residence: ${details.currentLocation}\nNative Hometown: ${details.nativePlace}\n${details.paymentUtr ? `Fee Paid: ${details.paymentAmount || "Paid"}\nUPI UTR Ref: ${details.paymentUtr}\n` : ""}Timestamp: ${istTimestamp}`;

      const lmsRows: DetailRow[] = [
        { label: "📚 Selected Course:", valueHtml: `<strong style="color:#065F46;font-size:14px;">${esc(details.courseTitle || "E-Learning Course")}</strong>` },
        { label: "👤 Student Name:", valueHtml: `<strong style="font-size:14px;">${esc(details.name || "N/A")}</strong>` },
        { label: "✉️ Email Address:", valueHtml: esc(details.email || "N/A") },
        { label: "📱 WhatsApp Mobile:", valueHtml: phoneLinkHtml },
        { label: "🎂 Age & Gender:", valueHtml: `${esc(details.age || "N/A")} Years • ${esc(details.gender || "Devotee")}` },
        { label: "💼 Occupation:", valueHtml: esc(details.occupation || "N/A") },
        { label: "📍 Current Residence:", valueHtml: esc(details.currentLocation || "N/A") },
        { label: "🏡 Native Hometown:", valueHtml: esc(details.nativePlace || "N/A") },
      ];
      if (details.paymentUtr) {
        lmsRows.push(
          { label: "💳 Fee Amount:", valueHtml: `<strong style="color:#059669;">${esc(details.paymentAmount || "Paid")}</strong>` },
          { label: "🧾 UPI UTR / Ref:", valueHtml: `<strong style="font-family:monospace;color:#065F46;">${esc(details.paymentUtr)}</strong>` }
        );
      }
      lmsRows.push({ label: "⏰ Registered On:", valueHtml: `<span style="color:#6B7280;font-size:12px;">${esc(istTimestamp)}</span>` });

      htmlContent = renderBrandedEmail({
        theme: THEMES.emerald,
        eyebrow: "✦ SELFREALIZATION E-LEARNING LMS ✦",
        heading: "New LMS Course Registration",
        subheading: "Student Awaiting Admin Approval to Begin Course",
        bannerTitle: `📚 Applied Course: ${details.courseTitle || "E-Learning Course"}`,
        bannerBodyHtml: `<strong>${esc(details.name || "Student")}</strong> has signed up for this LMS course. Open Admin Dashboard &rarr; <strong>LMS Approvals</strong> to approve this student.`,
        sectionHeading: "Student Registration Details",
        rows: lmsRows,
        cleanPhone,
        whatsappLabel: "WhatsApp Student",
        showAdminButton: true,
        adminButtonLabel: "✅ Open Admin to Approve",
        footerLabel: "SelfRealization E-Learning LMS • Hare Krishna Movement",
        footerRecipient: targetRecipient,
      });
    } else if (type === "live_like_a_monk") {
      // THEME: SAFFRON / DEEP ORANGE — Live Like a Monk Application
      subject = `🧘 [Live Like a Monk] ${details.fullName || details.name || "Applicant"} • ${details.track || details.status || "Residential Seeker"}`;
      messageBody = `New Live Like a Monk Interest Application\nName: ${details.fullName || details.name || "N/A"}\nMobile: ${details.phone || details.mobile || "N/A"}\nEmail: ${details.email || "Not provided"}\nAge: ${details.age || "N/A"} Years\nTrack: ${details.track || details.classTitle || "N/A"}\nStatus: ${details.status || details.preferredMode || "N/A"}\nCurrent Address: ${details.currentAddress || "N/A"}\nNative Address: ${details.nativeAddress || "N/A"}\nNotes: ${details.note || details.questions || "None"}\nLanguage: ${details.language || "English"}\nTimestamp: ${istTimestamp}`;

      htmlContent = renderBrandedEmail({
        theme: THEMES.saffron,
        eyebrow: "✦ ISKCON NVCC PUNE • LIVE LIKE A MONK ✦",
        heading: "New Residential Interest Application",
        subheading: "Submitted from SelfRealization Live Like a Monk Portal",
        bannerTitle: `🧘 Track Selected: ${details.track || details.classTitle || "Monastic Residency Track"}`,
        bannerBodyHtml: `<strong>${esc(details.fullName || details.name || "Applicant")}</strong> (${esc(details.age || "N/A")} Years) has expressed interest in Live Like a Monk residency.`,
        sectionHeading: "Applicant Details",
        rows: [
          { label: "👤 Full Name:", valueHtml: `<strong style="font-size:14px;">${esc(details.fullName || details.name || "N/A")}</strong>` },
          { label: "📱 Mobile Number:", valueHtml: phoneLinkHtml },
          { label: "✉️ Email Address:", valueHtml: esc(details.email || "Not provided") },
          { label: "🎂 Age:", valueHtml: `<strong>${esc(details.age || "N/A")} Years</strong>` },
          { label: "💼 Occupation / Status:", valueHtml: esc(details.status || details.preferredMode || "N/A") },
          { label: "📍 Current Residence:", valueHtml: esc(details.currentAddress || "N/A") },
          { label: "🏡 Native Hometown:", valueHtml: esc(details.nativeAddress || "N/A") },
          { label: "✍️ Notes / Spiritual Info:", valueHtml: esc(details.note || details.questions || "None") },
          { label: "⏰ Applied On:", valueHtml: `<span style="color:#6B7280;font-size:12px;">${esc(istTimestamp)}</span>` },
        ],
        cleanPhone,
        whatsappLabel: "WhatsApp Applicant",
        showAdminButton: true,
        adminButtonLabel: "📊 View in Admin Console",
        footerLabel: "Live Like a Monk • SelfRealization Platform",
        footerRecipient: targetRecipient,
      });
    } else if (type === "lms_approval_confirmation") {
      // THEME: EMERALD ACADEMY — Sent to Approved Student
      subject = `✅ [Course Approved] Start Learning: ${details.courseTitle || "SelfRealization LMS"}`;
      messageBody = `Hare Krishna ${details.name || "Student"}, Your registration for "${details.courseTitle || "E-Learning Course"}" has been APPROVED by Admin! Login at ${details.loginUrl || "https://selfrealization-platform.vercel.app/login"} using ${details.email || ""} to begin.`;

      htmlContent = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background-color:#F0FDF4;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F0FDF4;padding:30px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width:600px;background:#FFFFFF;border-radius:20px;overflow:hidden;box-shadow:0 12px 36px rgba(0,0,0,0.08);border:2px solid #10B981;">
          <tr>
            <td style="background:linear-gradient(135deg, #064E3B 0%, #059669 100%);padding:30px 24px;text-align:center;color:#FFFFFF;">
              <div style="font-size:12px;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#A7F3D0;margin-bottom:6px;">
                ✦ SELFREALIZATION ACADEMY ✦
              </div>
              <h1 style="margin:0;font-size:24px;font-weight:900;color:#FFFFFF;">
                Hare Krishna, ${esc(details.name || "Seeker")}! 🙏
              </h1>
              <p style="margin:8px 0 0;font-size:14px;color:#D1FAE5;font-weight:600;">
                Your E-Learning Course Enrollment Has Been Approved!
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;font-size:14px;line-height:1.7;color:#334155;">
              <p style="margin-top:0;">We are delighted to inform you that your enrollment for:</p>
              <div style="background:#ECFDF5;border:1px solid #A7F3D0;padding:16px;border-radius:12px;margin:16px 0;text-align:center;">
                <strong style="font-size:17px;color:#064E3B;">🎓 ${esc(details.courseTitle || "Vedic E-Learning Course")}</strong>
              </div>
              <p>
                has been <strong>approved by the Administrator</strong>. You can now log in to your Student Dashboard using your registered email (<strong>${esc(details.email || "")}</strong>) and password to begin your sessions.
              </p>
              <div style="text-align:center;margin:26px 0;">
                <a href="${esc(details.loginUrl || "https://selfrealization-platform.vercel.app/login")}" style="display:inline-block;background:#059669;color:#FFFFFF;font-weight:900;font-size:15px;padding:14px 28px;border-radius:12px;text-decoration:none;">
                  🚀 Login &amp; Begin Course Now
                </a>
              </div>
              <p style="font-size:12px;color:#64748B;margin-bottom:0;">
                Note: Each session includes a short comprehension quiz (70% pass score) to unlock the next session. Complete all sessions to receive your official Certificate of Completion!
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
    } else if (type === "inquiry") {
      // THEME: ROYAL PURPLE — General Inquiry
      subject = `📩 [New Inquiry] ${details.subject || "Spiritual Inquiry"} • ${details.fullName || "Seeker"}`;
      messageBody = `New Contact Inquiry\nName: ${details.fullName}\nPhone: ${details.phone}\nEmail: ${details.email || "Not provided"}\nSubject: ${details.subject}\nMessage:\n${details.message}\nTimestamp: ${istTimestamp}`;

      htmlContent = renderBrandedEmail({
        theme: THEMES.plum,
        eyebrow: "✦ SELFREALIZATION CONTACT DESK ✦",
        heading: "New Spiritual Inquiry Received",
        subheading: "Contact Form Submission",
        bannerTitle: `📩 Subject: ${details.subject || "General Inquiry"}`,
        bannerBodyHtml: `<strong>${esc(details.fullName || "Visitor")}</strong> sent an inquiry from the SelfRealization Platform.`,
        sectionHeading: "Inquiry Details",
        rows: [
          { label: "👤 Name:", valueHtml: `<strong>${esc(details.fullName || "N/A")}</strong>` },
          { label: "📱 Phone:", valueHtml: phoneLinkHtml },
          { label: "✉️ Email Address:", valueHtml: esc(details.email || "Not provided") },
          { label: "📝 Message:", valueHtml: esc(details.message || "N/A").replace(/\n/g, "<br>") },
          { label: "⏰ Received On:", valueHtml: `<span style="color:#6B7280;font-size:12px;">${esc(istTimestamp)}</span>` },
        ],
        cleanPhone,
        whatsappLabel: "WhatsApp Sender",
        showAdminButton: true,
        footerLabel: "SelfRealization Platform • Contact Desk",
        footerRecipient: targetRecipient,
      });
    } else {
      htmlContent = renderBrandedEmail({
        theme: THEMES.amber,
        eyebrow: "✦ SELFREALIZATION PLATFORM ✦",
        heading: subject,
        subheading: "Platform Notification",
        bannerTitle: "🔔 New Activity Notification",
        bannerBodyHtml: `Notification type: <strong>${esc(type || "general")}</strong>`,
        sectionHeading: "Details",
        rows: [
          { label: "📝 Summary:", valueHtml: esc(messageBody || JSON.stringify(details)).replace(/\n/g, "<br>") },
          { label: "⏰ Timestamp:", valueHtml: esc(istTimestamp) },
        ],
        showAdminButton: true,
        footerLabel: "SelfRealization Platform",
        footerRecipient: targetRecipient,
      });
    }

    const dispatchResult = await dispatchEmail({
      to: targetRecipient,
      subject,
      html: htmlContent,
      text: messageBody,
      replyTo: validReplyTo,
    });

    let emailDispatched = dispatchResult.dispatched;
    let fallbackProvider = dispatchResult.provider;
    const resendErrorDetail = dispatchResult.errorDetail;

    // For LMS Course Registration, also send a Teal confirmation receipt to the student
    if (
      type === "lms_course_registration" &&
      emailDispatched &&
      validReplyTo &&
      validReplyTo.toLowerCase() !== ADMIN_EMAIL.toLowerCase()
    ) {
      const studentAckHtml = renderBrandedEmail({
        theme: THEMES.teal,
        eyebrow: "✦ SELFREALIZATION E-LEARNING LMS ✦",
        heading: `Hare Krishna, ${details.name || "Seeker"}! 🙏`,
        subheading: "We Received Your LMS Course Registration",
        bannerTitle: `📚 Course Applied: ${details.courseTitle || "E-Learning Course"}`,
        bannerBodyHtml:
          "Your registration has been submitted and is currently <strong>pending administrator approval</strong>. You will receive another email once approved so you can log in and start watching.",
        sectionHeading: "Your Submitted Details",
        rows: [
          { label: "📚 Course:", valueHtml: `<strong>${esc(details.courseTitle || "E-Learning Course")}</strong>` },
          { label: "👤 Name:", valueHtml: esc(details.name || "N/A") },
          { label: "✉️ Registered Email:", valueHtml: esc(validReplyTo) },
          { label: "⏳ Current Status:", valueHtml: `<strong style="color:#0F766E;">Pending Admin Approval</strong>` },
          { label: "⏰ Submitted On:", valueHtml: `<span style="color:#6B7280;font-size:12px;">${esc(istTimestamp)}</span>` },
        ],
        showAdminButton: false,
        footerLabel: "SelfRealization E-Learning LMS • Hare Krishna Movement",
        footerRecipient: validReplyTo,
      });

      await dispatchEmail({
        to: validReplyTo,
        subject: `🙏 [Registration Received] ${details.courseTitle || "SelfRealization LMS"} — Pending Approval`,
        html: studentAckHtml,
        text: `Hare Krishna ${details.name || "Seeker"}, we received your registration for ${details.courseTitle || "SelfRealization LMS"}. Status: Pending Admin Approval. You will receive an approval email shortly.`,
      }).catch((err) => console.warn("Student LMS receipt warning:", err));
    }

    // 3. Automatic Fallback via FormSubmit if both Gmail SMTP and Resend failed
    if (!emailDispatched) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 7000);

        const formSubmitPayload: Record<string, any> = {
          _subject: subject,
          _template: "table",
          _captcha: "false",
          _replyto: validReplyTo || targetRecipient,
          PORTAL: "SelfRealization Platform",
          TYPE: type || "notification",
          NAME: details.fullName || details.name || "Seeker",
          MOBILE: details.whatsapp || details.phone || details.mobile || "Not provided",
          EMAIL: rawEmail || "Not provided",
        };
        if (details.age) formSubmitPayload["AGE"] = String(details.age);
        if (resolvedClassTitle) formSubmitPayload["CLASS / TRACK"] = resolvedClassTitle;
        if (details.preferredMode || details.classMode) {
          formSubmitPayload["MODE / STATUS"] = details.preferredMode || details.classMode;
        }
        if (details.courseTitle) formSubmitPayload["COURSE"] = details.courseTitle;
        formSubmitPayload["DETAILS"] = messageBody;
        formSubmitPayload["TIMESTAMP"] = istTimestamp;

        const fsRes = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(targetRecipient)}`, {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            Referer: "https://selfrealization-platform.vercel.app/",
            Origin: "https://selfrealization-platform.vercel.app",
          },
          body: JSON.stringify(formSubmitPayload),
        });
        clearTimeout(timeoutId);
        const fsData = await fsRes.json().catch(() => ({}));
        if (fsRes.ok && fsData?.success !== "false" && fsData?.success !== false) {
          emailDispatched = true;
          fallbackProvider = "formsubmit";
        }
      } catch (fsErr) {
        console.warn("FormSubmit fallback error:", fsErr);
      }
    }

    return NextResponse.json({
      success: true,
      emailDispatched,
      provider: fallbackProvider,
      resendErrorDetail,
      recipient: targetRecipient,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("Notify API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to dispatch notification" },
      { status: 500 }
    );
  }
}
