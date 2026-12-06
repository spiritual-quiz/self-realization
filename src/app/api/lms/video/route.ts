import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

const RAW_SECRET =
  process.env.VIDEO_ENCRYPTION_SECRET ||
  "SelfRealization_Default_Vedic_Video_Shield_Secret_2026";

function getAesKey(): Buffer {
  return crypto.createHash("sha256").update(RAW_SECRET).digest();
}

function extractYouTubeVideoId(input?: string): string | null {
  if (!input || !input.trim()) return null;
  const trimmed = input.trim();

  // Direct 11-character YouTube ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  // Standard watch URL: youtube.com/watch?v=ID
  const watchMatch = trimmed.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
  if (watchMatch?.[1]) return watchMatch[1];

  // Short URL: youtu.be/ID
  const shortMatch = trimmed.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/);
  if (shortMatch?.[1]) return shortMatch[1];

  // Embed or shorts or live URL: /embed/ID, /shorts/ID, /live/ID
  const pathMatch = trimmed.match(/\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{11})/);
  if (pathMatch?.[1]) return pathMatch[1];

  return null;
}

function encryptText(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc_v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

function decryptText(token: string): string {
  if (!token.startsWith("enc_v1:")) return token;
  const parts = token.split(":");
  if (parts.length !== 4) {
    throw new Error("Invalid encrypted video token format");
  }
  const [, ivB64, tagB64, cipherB64] = parts;
  const iv = Buffer.from(ivB64, "base64url");
  const tag = Buffer.from(tagB64, "base64url");
  const ciphertext = Buffer.from(cipherB64, "base64url");

  const decipher = crypto.createDecipheriv("aes-256-gcm", getAesKey(), iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString("utf8");
}

function parseFirestoreValue(val: any): any {
  if (!val || typeof val !== "object") return val;
  if ("stringValue" in val) return val.stringValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("booleanValue" in val) return Boolean(val.booleanValue);
  if ("nullValue" in val) return null;
  if ("arrayValue" in val) {
    return (val.arrayValue.values || []).map(parseFirestoreValue);
  }
  if ("mapValue" in val) {
    const obj: Record<string, any> = {};
    const fields = val.mapValue.fields || {};
    for (const k of Object.keys(fields)) {
      obj[k] = parseFirestoreValue(fields[k]);
    }
    return obj;
  }
  return val;
}

async function fetchFirestoreDoc(collectionName: string, docId: string): Promise<Record<string, any> | null> {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "selfrealization";
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "";
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}${apiKey ? `?key=${encodeURIComponent(apiKey)}` : ""}`;

  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.fields) return null;
    const parsed: Record<string, any> = {};
    for (const k of Object.keys(data.fields)) {
      parsed[k] = parseFirestoreValue(data.fields[k]);
    }
    return parsed;
  } catch (e) {
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action } = body;

    // 1. Encrypt YouTube links on Admin Save
    if (action === "encrypt") {
      const urls: string[] = Array.isArray(body.urls) ? body.urls : [];
      const encryptedUrls = urls.map((u) => {
        const trimmed = (u || "").trim();
        if (!trimmed) return "";
        if (trimmed.startsWith("enc_v1:")) return trimmed;
        const ytId = extractYouTubeVideoId(trimmed);
        return encryptText(ytId || trimmed);
      });
      return NextResponse.json({ success: true, encryptedUrls });
    }

    // 2. Reveal URLs strictly when Admin opens Edit LMS Course Modal
    if (action === "admin_reveal") {
      const refs: string[] = Array.isArray(body.refs) ? body.refs : [];
      const revealedUrls = refs.map((r) => {
        const trimmed = (r || "").trim();
        if (!trimmed) return "";
        if (!trimmed.startsWith("enc_v1:")) return trimmed;
        try {
          const decoded = decryptText(trimmed);
          if (/^[a-zA-Z0-9_-]{11}$/.test(decoded)) {
            return `https://www.youtube.com/watch?v=${decoded}`;
          }
          return decoded;
        } catch (e) {
          return "";
        }
      });
      return NextResponse.json({ success: true, revealedUrls });
    }

    // 3. Authorized Classroom Playback
    if (action === "playback") {
      const { courseId, sessionIndex = 0, email = "", isAdminPreview = false, fallbackRef = "" } = body;

      if (!courseId) {
        return NextResponse.json({ success: false, error: "Missing courseId" }, { status: 400 });
      }

      // Verify student approval in Firestore unless in Admin Preview
      if (!isAdminPreview) {
        const normalizedEmail = String(email || "").trim().toLowerCase();
        if (!normalizedEmail) {
          return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 403 });
        }
        const safeEmail = normalizedEmail.replace(/[^a-z0-9]/g, "_");
        const safeCourse = String(courseId).trim().replace(/[^a-zA-Z0-9_-]/g, "_");
        const enrollmentDoc = await fetchFirestoreDoc("lmsEnrollments", `${safeEmail}__${safeCourse}`);

        if (enrollmentDoc && enrollmentDoc.status !== "approved") {
          return NextResponse.json({ success: false, error: "Enrollment not approved" }, { status: 403 });
        }
      }

      // Prefer reading encrypted video reference directly from Firestore course document
      let rawVideoRef = "";
      const courseDoc = await fetchFirestoreDoc("courses", String(courseId));
      if (courseDoc && Array.isArray(courseDoc.modules) && courseDoc.modules[sessionIndex]) {
        rawVideoRef = courseDoc.modules[sessionIndex].videoUrl || "";
      }

      if (!rawVideoRef && fallbackRef) {
        rawVideoRef = String(fallbackRef);
      }

      if (!rawVideoRef) {
        // Default fallback spiritual introduction video ID (never exposes raw URL in DB)
        return NextResponse.json({ success: true, videoId: "fDcfkZ5y6oA" });
      }

      let decrypted = rawVideoRef;
      if (rawVideoRef.startsWith("enc_v1:")) {
        try {
          decrypted = decryptText(rawVideoRef);
        } catch (e) {
          return NextResponse.json({ success: false, error: "Could not decrypt video token" }, { status: 500 });
        }
      }

      const ytId = extractYouTubeVideoId(decrypted);
      if (ytId) {
        return NextResponse.json({ success: true, videoId: ytId });
      }

      return NextResponse.json({ success: true, customUrl: decrypted });
    }

    return NextResponse.json({ success: false, error: "Invalid action" }, { status: 400 });
  } catch (err: any) {
    console.error("LMS Video API error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Video security error" },
      { status: 500 }
    );
  }
}
