import { NextRequest, NextResponse } from "next/server";

const ADMIN_EMAIL = "madhavcarandas@gmail.com";

export async function POST(req: NextRequest) {
  try {
    const data = await req.json();
    const { type, details } = data;

    // =========================================================================
    // 1. PASSWORD RESET (EXCLUSIVELY CLEAN FORMSUBMIT — NEVER USE LIVE-LIKE-A-MONK EMAILJS)
    // =========================================================================
    if (type === "password_reset") {
      const resetUrl = details.resetUrl || `https://selfrealization-platform.vercel.app/admin/login?mode=reset&token=${details.token || Date.now()}&email=${encodeURIComponent(details.email || ADMIN_EMAIL)}`;
      
      let fsSuccess = true;
      try {
        const fsRes = await fetch(`https://formsubmit.co/ajax/${ADMIN_EMAIL}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Referer": "https://selfrealization-platform.vercel.app/admin/login",
            "Origin": "https://selfrealization-platform.vercel.app"
          },
          body: JSON.stringify({
            _subject: "🔒 Password Reset Link - SelfRealization Admin Portal",
            _template: "box",
            _captcha: "false",
            "SECURITY NOTICE": "Official Password Reset Request for SelfRealization Portal",
            "ADMIN ACCOUNT": details.email || ADMIN_EMAIL,
            "PASSWORD RESET LINK": resetUrl,
            "INSTRUCTIONS": "Click the link above to set your new admin password. This link is valid for 2 hours.",
            "SECURITY": "If you did not request this password reset, please contact technical support."
          })
        });
        const fsData = await fsRes.json().catch(() => ({}));
        fsSuccess = fsData?.success !== "false";
      } catch (e) {
        console.warn("FormSubmit password reset notice:", e);
      }

      return NextResponse.json({
        success: true,
        emailDispatched: fsSuccess,
        resetUrl,
        recipient: ADMIN_EMAIL,
        timestamp: new Date().toISOString()
      });
    }

    // =========================================================================
    // 2. CLASS REGISTRATIONS & INQUIRIES
    // =========================================================================
    let subject = "New Notification from SelfRealization Platform";
    let messageBody = "";

    if (type === "lms_course_registration") {
      subject = `🎓 [LMS Course Registration] ${details.name || "Student"} • ${details.courseTitle || "E-Learning Course"}`;
      messageBody = `
New E-Learning LMS Course Registration (Awaiting Admin Approval):
-----------------------------------------------------------
Course Applied For: ${details.courseTitle || "E-Learning Course"} (${details.courseId || ""})
Participant Name:   ${details.name}
Email Address:      ${details.email}
WhatsApp Mobile:    ${details.whatsapp}
Gender:             ${details.gender}
Age:                ${details.age}
Occupation:         ${details.occupation}
Current Residence:  ${details.currentLocation}
Native Hometown:    ${details.nativePlace}
Status:             Pending Admin Approval
Timestamp:          ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
-----------------------------------------------------------
      `.trim();
    } else if (type === "lms_approval_confirmation") {
      subject = `✅ [Approved] You can now start "${details.courseTitle || "E-Learning Course"}" - SelfRealization LMS`;
      messageBody = `
Hare Krishna ${details.name || "Student"},
Your registration for "${details.courseTitle || "E-Learning Course"}" has been APPROVED by Admin!
You can now log in at ${details.loginUrl || "https://selfrealization-platform.vercel.app/login"} using your email (${details.email}) and password to begin your course.
      `.trim();
    } else if (type === "free_class_registration") {
      subject = `[Free Class Registration] ${details.name} - ${details.occupation}`;
      messageBody = `
New Free Class Registration (Post-Quiz Vedic Outreach):
-----------------------------------------------------------
Participant Name:   ${details.name}
Email Address:      ${details.email}
WhatsApp Mobile:    ${details.whatsapp}
Gender:             ${details.gender}
Age:                ${details.age}
Occupation:         ${details.occupation}
Current Residence:  ${details.currentLocation}
Native Hometown:    ${details.nativePlace}
Quiz Challenge:     ${details.quizTitle || "Vedic Quiz"}
Score Secured:      ${details.score ?? "N/A"}
Timestamp:          ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
-----------------------------------------------------------
      `.trim();
    } else if (type === "class_registration") {
      const resolvedTitle =
        typeof details.classTitle === "object"
          ? (details.classTitle.en || details.classTitle.hi || "Live Class")
          : (details.classTitle || "Live Class");
      subject = `[New Class Registration] ${resolvedTitle} - ${details.fullName}`;
      messageBody = `
New Class Registration Received on SelfRealization Platform:
-----------------------------------------------------------
Participant Name: ${details.fullName}
Phone Number:     ${details.phone}
Email Address:    ${details.email || "Not provided"}
${details.age ? `Age:              ${details.age}\n` : ""}Class / Track:    ${resolvedTitle}
Attendance Mode:  ${details.preferredMode || "Online"}
Questions/Notes:  ${details.questions || "None"}
Timestamp:        ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
-----------------------------------------------------------
      `.trim();
    } else if (type === "live_like_a_monk") {
      subject = `🧘 [Live Like a Monk Application] ${details.fullName || details.name || "Seeker"} • ${details.track || "Residential Track"}`;
      messageBody = `
New Live Like a Monk Interest Application:
-----------------------------------------------------------
Applicant Name:   ${details.fullName || details.name || "N/A"}
Mobile Number:    ${details.phone || details.mobile || "N/A"}
Email Address:    ${details.email || "Not provided"}
Age:              ${details.age || "N/A"} Years
Selected Track:   ${details.track || details.classTitle || "N/A"}
Status:           ${details.status || details.preferredMode || "N/A"}
Native Address:   ${details.nativeAddress || "N/A"}
Current Address:  ${details.currentAddress || "N/A"}
Notes:            ${details.note || details.questions || "None"}
Language:         ${details.language || "English"}
Timestamp:        ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
-----------------------------------------------------------
      `.trim();
    } else if (type === "inquiry") {
      subject = `[New Inquiry] ${details.subject || "Spiritual Inquiry"} - ${details.fullName}`;
      messageBody = `
New Contact Inquiry Received:
-----------------------------------------------------------
Name:          ${details.fullName}
Phone:         ${details.phone}
Email:         ${details.email || "Not provided"}
Subject:       ${details.subject}
Message:
${details.message}

Timestamp:     ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
-----------------------------------------------------------
      `.trim();
    }

    let emailDispatched = false;
    let resendErrorDetail: string | null = null;
    let fallbackProvider: string | null = null;
    const RESEND_API_KEY = process.env.RESEND_API_KEY || "";

    const targetRecipient =
      type === "lms_approval_confirmation" && details.email
        ? details.email
        : ADMIN_EMAIL;

    // 1. Primary Dispatch via Resend (when configured with a valid API key)
    const resendSubject =
      type === "free_class_registration"
        ? `🏆 [Vedic Quiz Registration] ${details.name || "Seeker"} • ${details.occupation || "Candidate"} (${details.classMode || "Online"})`
        : type === "lms_course_registration"
        ? `🎓 [LMS Course Registration] ${details.name || "Student"} • ${details.courseTitle || "E-Learning"}`
        : type === "lms_approval_confirmation"
        ? `✅ [Course Approved] Start Learning: ${details.courseTitle || "SelfRealization LMS"}`
        : type === "live_like_a_monk"
        ? `🧘 [Live Like a Monk] ${details.fullName || details.name || "Applicant"} • ${details.status || "Seeker"}`
        : (subject || "SelfRealization Platform Notification");

    if (RESEND_API_KEY) {
      try {
        const cleanPhone = (details.whatsapp || details.phone || "").replace(/\D/g, "");
        const recipientList = [targetRecipient];

      const htmlContent = type === "free_class_registration" ? `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background-color:#F7F4EE;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2B180A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F7F4EE;padding:30px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width:620px;background:#FFFFFF;border-radius:20px;overflow:hidden;box-shadow:0 12px 36px rgba(0,0,0,0.08);border:2px solid #F59E0B;">
          
          <!-- Golden Devotional Header -->
          <tr>
            <td style="background:linear-gradient(135deg, #78350F 0%, #B45309 50%, #D97706 100%);padding:32px 24px;text-align:center;color:#FFFFFF;">
              <div style="font-size:12px;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#FDE68A;margin-bottom:6px;">
                ✦ SELFREALIZATION PLATFORM ✦
              </div>
              <h1 style="margin:0;font-size:24px;font-weight:900;color:#FFFFFF;letter-spacing:-0.5px;">
                New Student Registration
              </h1>
              <p style="margin:8px 0 0;font-size:14px;color:#FEF3C7;font-weight:600;">
                Vedic Quiz Challenge &amp; Free Devotional Classes
              </p>
            </td>
          </tr>

          <!-- Summary Alert Banner -->
          <tr>
            <td style="padding:20px 28px 10px;">
              <div style="background:#FEF3C7;border-left:4px solid #D97706;padding:12px 16px;border-radius:8px;">
                <p style="margin:0;font-size:13px;color:#92400E;font-weight:700;">
                  Seeker <strong>${details.name || "Student"}</strong> has completed the Vedic Quiz Challenge and requested enrollment in Free Spiritual Classes (${details.classMode || "Online Zoom"}).
                </p>
              </div>
            </td>
          </tr>

          <!-- Candidate Details Table -->
          <tr>
            <td style="padding:15px 28px 25px;">
              <h2 style="font-size:15px;color:#78350F;border-bottom:2px solid #FDE68A;padding-bottom:8px;margin:0 0 16px;text-transform:uppercase;letter-spacing:1px;font-weight:800;">
                Candidate Information
              </h2>

              <table width="100%" cellspacing="0" cellpadding="0" style="font-size:13px;line-height:1.6;">
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;width:38%;font-weight:600;">👤 Participant Name:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:800;font-size:14px;">${details.name || "N/A"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">📱 WhatsApp Mobile:</td>
                  <td style="padding:9px 0;font-weight:700;">
                    <a href="https://wa.me/91${cleanPhone.slice(-10)}" style="color:#059669;text-decoration:none;font-weight:800;">
                      ${details.whatsapp || "N/A"} 💬 (Click to WhatsApp)
                    </a>
                  </td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">✉️ Email Address:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:600;">${details.email || "N/A"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">🎂 Age &amp; Gender:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:600;">${details.age || "N/A"} Years • ${details.gender || "Devotee"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">💼 Occupation:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:600;">${details.occupation || "N/A"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">🗣️ Preferred Language:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:600;">${details.language || "Hindi / English"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">🏫 Class Attendance Mode:</td>
                  <td style="padding:9px 0;color:#78350F;font-weight:800;">${details.classMode || "Online Zoom"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">📍 Current Residence:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:600;">${details.currentLocation || "N/A"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">🏡 Native Hometown:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:600;">${details.nativePlace || "N/A"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">🏆 Quiz Challenge:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:600;">${details.quizTitle || "Bhagavad-gītā Wisdom Challenge"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">⭐ Secured Score:</td>
                  <td style="padding:9px 0;color:#059669;font-weight:800;font-size:14px;">${details.score || "N/A"}</td>
                </tr>
                <tr>
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">⏰ Registered On:</td>
                  <td style="padding:9px 0;color:#6B7280;font-size:12px;">${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</td>
                </tr>
              </table>

              <!-- Quick Action Buttons -->
              <div style="margin-top:24px;text-align:center;">
                <a href="https://wa.me/91${cleanPhone.slice(-10)}" style="display:inline-block;background:#059669;color:#FFFFFF;font-weight:800;font-size:13px;padding:12px 20px;border-radius:10px;text-decoration:none;margin-right:8px;">
                  💬 WhatsApp Candidate
                </a>
                <a href="https://selfrealization-platform.vercel.app/admin" style="display:inline-block;background:#78350F;color:#FFFFFF;font-weight:800;font-size:13px;padding:12px 20px;border-radius:10px;text-decoration:none;">
                  📊 Admin Console
                </a>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#FDF8EE;padding:16px 24px;text-align:center;border-top:1px solid #FDE68A;color:#92400E;font-size:11px;font-weight:600;">
              SelfRealization Platform • Hare Krishna Movement<br>
              Direct Delivery to <strong>madhavcarandas@gmail.com</strong>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
` : type === "lms_course_registration" ? `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background-color:#F0FDF4;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F0FDF4;padding:30px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width:620px;background:#FFFFFF;border-radius:20px;overflow:hidden;box-shadow:0 12px 36px rgba(0,0,0,0.08);border:2px solid #10B981;">
          <tr>
            <td style="background:linear-gradient(135deg, #064E3B 0%, #047857 50%, #10B981 100%);padding:32px 24px;text-align:center;color:#FFFFFF;">
              <div style="font-size:12px;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#A7F3D0;margin-bottom:6px;">
                ✦ SELFREALIZATION E-LEARNING LMS ✦
              </div>
              <h1 style="margin:0;font-size:24px;font-weight:900;color:#FFFFFF;letter-spacing:-0.5px;">
                New LMS Course Registration
              </h1>
              <p style="margin:8px 0 0;font-size:14px;color:#D1FAE5;font-weight:600;">
                Student Awaiting Admin Approval to Begin Course
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 28px 10px;">
              <div style="background:#ECFDF5;border-left:4px solid #059669;padding:14px 16px;border-radius:8px;">
                <p style="margin:0;font-size:13px;color:#065F46;font-weight:700;">
                  📚 Applied Course: <strong>${details.courseTitle || "E-Learning Course"}</strong>
                </p>
                <p style="margin:6px 0 0;font-size:12px;color:#047857;">
                  <strong>${details.name || "Student"}</strong> has signed up for this LMS course. Please open the Admin Dashboard &rarr; <strong>LMS Approvals</strong> to approve this student.
                </p>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:15px 28px 25px;">
              <h2 style="font-size:15px;color:#065F46;border-bottom:2px solid #A7F3D0;padding-bottom:8px;margin:0 0 16px;text-transform:uppercase;letter-spacing:1px;font-weight:800;">
                Student Registration Details
              </h2>
              <table width="100%" cellspacing="0" cellpadding="0" style="font-size:13px;line-height:1.6;">
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;width:38%;font-weight:600;">📚 Selected Course:</td>
                  <td style="padding:9px 0;color:#065F46;font-weight:900;font-size:14px;">${details.courseTitle || "E-Learning Course"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">👤 Student Name:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:800;font-size:14px;">${details.name || "N/A"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">✉️ Email Address:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:600;">${details.email || "N/A"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">📱 WhatsApp Mobile:</td>
                  <td style="padding:9px 0;font-weight:700;">
                    <a href="https://wa.me/91${cleanPhone.slice(-10)}" style="color:#059669;text-decoration:none;font-weight:800;">
                      ${details.whatsapp || "N/A"} 💬
                    </a>
                  </td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">🎂 Age &amp; Gender:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:600;">${details.age || "N/A"} Years • ${details.gender || "Devotee"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">💼 Occupation:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:600;">${details.occupation || "N/A"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">📍 Current Residence:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:600;">${details.currentLocation || "N/A"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">🏡 Native Hometown:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:600;">${details.nativePlace || "N/A"}</td>
                </tr>
                <tr>
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">⏰ Registered On:</td>
                  <td style="padding:9px 0;color:#6B7280;font-size:12px;">${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</td>
                </tr>
              </table>

              <div style="margin-top:24px;text-align:center;">
                <a href="https://wa.me/91${cleanPhone.slice(-10)}" style="display:inline-block;background:#059669;color:#FFFFFF;font-weight:800;font-size:13px;padding:12px 20px;border-radius:10px;text-decoration:none;margin-right:8px;">
                  💬 WhatsApp Student
                </a>
                <a href="https://selfrealization-platform.vercel.app/admin" style="display:inline-block;background:#0F172A;color:#FFFFFF;font-weight:800;font-size:13px;padding:12px 20px;border-radius:10px;text-decoration:none;">
                  ✅ Open Admin to Approve
                </a>
              </div>
            </td>
          </tr>
          <tr>
            <td style="background:#ECFDF5;padding:16px 24px;text-align:center;border-top:1px solid #A7F3D0;color:#065F46;font-size:11px;font-weight:600;">
              SelfRealization E-Learning LMS • Hare Krishna Movement<br>
              Approval Notification for <strong>madhavcarandas@gmail.com</strong>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
` : type === "live_like_a_monk" ? `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background-color:#FFF7ED;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2B180A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FFF7ED;padding:30px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width:620px;background:#FFFFFF;border-radius:20px;overflow:hidden;box-shadow:0 12px 36px rgba(0,0,0,0.08);border:2px solid #EA580C;">
          <tr>
            <td style="background:linear-gradient(135deg, #7C2D12 0%, #C2410C 50%, #EA580C 100%);padding:32px 24px;text-align:center;color:#FFFFFF;">
              <div style="font-size:12px;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#FED7AA;margin-bottom:6px;">
                ✦ ISKCON NVCC PUNE • LIVE LIKE A MONK ✦
              </div>
              <h1 style="margin:0;font-size:24px;font-weight:900;color:#FFFFFF;letter-spacing:-0.5px;">
                New Residential Interest Application
              </h1>
              <p style="margin:8px 0 0;font-size:14px;color:#FFEDD5;font-weight:600;">
                Submitted from SelfRealization Live Like a Monk Portal
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 28px 10px;">
              <div style="background:#FFF7ED;border-left:4px solid #EA580C;padding:14px 16px;border-radius:8px;">
                <p style="margin:0;font-size:13px;color:#9A3412;font-weight:700;">
                  🧘 Track Selected: <strong>${details.track || details.classTitle || "Monastic Residency Track"}</strong>
                </p>
                <p style="margin:6px 0 0;font-size:12px;color:#C2410C;">
                  <strong>${details.fullName || details.name || "Applicant"}</strong> (${details.age || "N/A"} Years) has expressed interest in Live Like a Monk residency.
                </p>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:15px 28px 25px;">
              <h2 style="font-size:15px;color:#9A3412;border-bottom:2px solid #FED7AA;padding-bottom:8px;margin:0 0 16px;text-transform:uppercase;letter-spacing:1px;font-weight:800;">
                Applicant Details
              </h2>
              <table width="100%" cellspacing="0" cellpadding="0" style="font-size:13px;line-height:1.6;">
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;width:38%;font-weight:600;">👤 Full Name:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:800;font-size:14px;">${details.fullName || details.name || "N/A"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">📱 Mobile Number:</td>
                  <td style="padding:9px 0;font-weight:700;">
                    <a href="https://wa.me/91${cleanPhone.slice(-10)}" style="color:#059669;text-decoration:none;font-weight:800;">
                      ${details.phone || details.mobile || "N/A"} 💬
                    </a>
                  </td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">✉️ Email Address:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:600;">${details.email || "Not provided"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">🎂 Age:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:700;">${details.age || "N/A"} Years</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">💼 Occupation / Status:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:600;">${details.status || details.preferredMode || "N/A"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">📍 Current Residence:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:600;">${details.currentAddress || "N/A"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">🏡 Native Hometown:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:600;">${details.nativeAddress || "N/A"}</td>
                </tr>
                <tr style="border-bottom:1px solid #F3F4F6;">
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">✍️ Notes / Spiritual Info:</td>
                  <td style="padding:9px 0;color:#111827;font-weight:600;">${details.note || "None"}</td>
                </tr>
                <tr>
                  <td style="padding:9px 0;color:#6B7280;font-weight:600;">⏰ Applied On:</td>
                  <td style="padding:9px 0;color:#6B7280;font-size:12px;">${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</td>
                </tr>
              </table>

              <div style="margin-top:24px;text-align:center;">
                <a href="https://wa.me/91${cleanPhone.slice(-10)}" style="display:inline-block;background:#059669;color:#FFFFFF;font-weight:800;font-size:13px;padding:12px 20px;border-radius:10px;text-decoration:none;">
                  💬 WhatsApp Applicant
                </a>
              </div>
            </td>
          </tr>
          <tr>
            <td style="background:#FFF7ED;padding:16px 24px;text-align:center;border-top:1px solid #FED7AA;color:#9A3412;font-size:11px;font-weight:600;">
              Live Like a Monk • SelfRealization Platform<br>
              Delivered to <strong>madhavcarandas@gmail.com</strong>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
` : type === "lms_approval_confirmation" ? `
<!DOCTYPE html>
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
                Hare Krishna, ${details.name || "Seeker"}! 🙏
              </h1>
              <p style="margin:8px 0 0;font-size:14px;color:#D1FAE5;font-weight:600;">
                Your E-Learning Course Enrollment Has Been Approved!
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;font-size:14px;line-height:1.7;color:#334155;">
              <p style="margin-top:0;">
                We are delighted to inform you that your enrollment for:
              </p>
              <div style="background:#ECFDF5;border:1px solid #A7F3D0;padding:16px;border-radius:12px;margin:16px 0;text-align:center;">
                <strong style="font-size:17px;color:#064E3B;">🎓 ${details.courseTitle || "Vedic E-Learning Course"}</strong>
              </div>
              <p>
                has been <strong>approved by the Administrator</strong>. You can now log in to your Student Dashboard using your registered email (<strong>${details.email || ""}</strong>) and password to begin your sessions.
              </p>
              <div style="text-align:center;margin:26px 0;">
                <a href="${details.loginUrl || "https://selfrealization-platform.vercel.app/login"}" style="display:inline-block;background:#059669;color:#FFFFFF;font-weight:900;font-size:15px;padding:14px 28px;border-radius:12px;text-decoration:none;">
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
</html>
` : `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:20px;background:#F7F4EE;font-family:'Segoe UI',Roboto,Helvetica,sans-serif;color:#2B180A;">
  <div style="max-width:600px;margin:0 auto;background:#FFF;border-radius:16px;border:2px solid #F59E0B;padding:24px;">
    <h2 style="color:#78350F;margin-top:0;">${resendSubject}</h2>
    <div style="white-space:pre-wrap;font-size:14px;line-height:1.6;color:#374151;">${messageBody}</div>
    <hr style="border:none;border-top:1px solid #E5E7EB;margin:20px 0;">
    <p style="font-size:11px;color:#9CA3AF;margin:0;">SelfRealization Platform Notification</p>
  </div>
</body>
</html>
`;

      const resendRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${RESEND_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: "SelfRealization <onboarding@resend.dev>",
          to: recipientList,
          subject: resendSubject,
          html: htmlContent
        })
      });

      const resendData = await resendRes.json().catch(() => ({}));
      if (resendRes.ok && resendData?.id) {
        emailDispatched = true;
      } else {
        resendErrorDetail = resendData?.message || "Resend delivery rejected";
        console.warn("Resend API warning:", resendData);
      }
      } catch (e: any) {
        resendErrorDetail = e?.message || "Resend dispatch error";
        console.warn("Resend dispatch error:", e);
      }
    } else {
      resendErrorDetail = "RESEND_API_KEY is not configured";
    }

    // 2. Automatic Fallback via FormSubmit if Resend is unconfigured/invalid/rejected
    if (!emailDispatched) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 7000);
        const resolvedClassTitle =
          typeof details.classTitle === "object"
            ? (details.classTitle?.en || details.classTitle?.hi || "Live Class")
            : (details.classTitle || "");

        const formSubmitPayload: Record<string, any> = {
          _subject: resendSubject,
          _template: "table",
          _captcha: "false",
          _replyto: details.email || targetRecipient,
          PORTAL: "SelfRealization Platform",
          TYPE: type || "notification",
          NAME: details.fullName || details.name || "Seeker",
          MOBILE: details.whatsapp || details.phone || "Not provided",
          EMAIL: details.email || "Not provided",
        };
        if (details.age) formSubmitPayload["AGE"] = String(details.age);
        if (resolvedClassTitle) formSubmitPayload["CLASS / TRACK"] = resolvedClassTitle;
        if (details.preferredMode || details.classMode) {
          formSubmitPayload["MODE / STATUS"] = details.preferredMode || details.classMode;
        }
        if (details.courseTitle) formSubmitPayload["COURSE"] = details.courseTitle;
        formSubmitPayload["DETAILS"] = messageBody;
        formSubmitPayload["TIMESTAMP"] =
          new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST";

        const fsRes = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(targetRecipient)}`, {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Referer": "https://selfrealization-platform.vercel.app/",
            "Origin": "https://selfrealization-platform.vercel.app",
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
      provider: fallbackProvider || (emailDispatched ? "resend" : null),
      resendErrorDetail,
      recipient: targetRecipient,
      timestamp: new Date().toISOString()
    });

  } catch (error: any) {
    console.error("Notify API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to dispatch notification" },
      { status: 500 }
    );
  }
}
