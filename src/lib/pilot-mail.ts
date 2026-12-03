import { esc, logFetch } from "./pilot-approve";

const LOGO = "https://aegisora.org/aegisora-logo.png";
export const signupUrl = () => process.env.SIGNUP_URL || "https://aegisora.org";

function shell(inner: string): string {
  return (
    '<!doctype html><html><body style="margin:0;padding:24px;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif">' +
    '<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">' +
    '<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:12px;overflow:hidden">' +
    '<tr><td style="background:#0b0b0f;padding:24px 32px"><table cellpadding="0" cellspacing="0"><tr><td style="padding-right:12px"><img src="' + LOGO + '" alt="" width="36" height="36" style="display:block;border:0;border-radius:8px"></td><td style="font-family:Arial,Helvetica,sans-serif;font-size:20px;font-weight:bold;letter-spacing:4px;color:#ffffff">AEGISORA</td></tr></table></td></tr>' +
    '<tr><td style="padding:32px;color:#111;font-size:15px;line-height:1.6">' + inner + "</td></tr>" +
    '<tr><td style="padding:16px 32px;background:#fafafa;color:#9aa0a6;font-size:12px">Aegisora &middot; aegisora.org</td></tr>' +
    "</table></td></tr></table></body></html>"
  );
}

const button = (href: string, label: string) =>
  '<p style="margin:28px 0 0"><a href="' + esc(href) + '" style="display:inline-block;background:#1a8cff;color:#fff;padding:12px 28px;border-radius:999px;text-decoration:none;font-weight:bold;font-size:14px">' + esc(label) + "</a></p>";

export function ownerMailHtml(fields: [string, string][], approveLink: string | null): string {
  const rows = fields
    .map(([k, v]) => '<tr><td style="padding:8px 0;color:#8a8f98;font-size:13px;width:110px;vertical-align:top">' + esc(k) + '</td><td style="padding:8px 0;font-size:14px">' + esc(v) + "</td></tr>")
    .join("");
  return shell(
    '<h2 style="margin:0 0 16px;font-size:20px">New pilot application</h2>' +
      '<table width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #eee">' + rows + "</table>" +
      (approveLink ? button(approveLink, "Approve pilot") : '<p style="color:#8a8f98;font-size:13px">Approve in Supabase: pilot_requests, status = approved</p>'),
  );
}

export function receivedMailHtml(name: string): string {
  return shell(
    '<h2 style="margin:0 0 12px;font-size:20px">We received your application</h2>' +
      "<p>Hi " + esc(name) + ",</p>" +
      "<p>Thanks for applying to the Aegisora pilot. We are reviewing your application and will email you as soon as it is approved.</p>" +
      "<p>The Aegisora team</p>",
  );
}

export function approvedMailHtml(name: string): string {
  return shell(
    '<h2 style="margin:0 0 12px;font-size:20px">You are approved</h2>' +
      "<p>Hi " + esc(name) + ",</p>" +
      "<p>Your Aegisora pilot application is approved. Create your account with the same email address you applied with, and we will activate your pilot workspace.</p>" +
      button(signupUrl(), "Create your account") +
      '<p style="margin-top:28px">The Aegisora team</p>',
  );
}

export async function sendMail(o: { to: string; subject: string; text: string; html: string }): Promise<void> {
  const rk = process.env.RESEND_API_KEY;
  const from = process.env.NOTIFY_FROM || "Aegisora <pilot@send.aegisora.org>";
  if (!rk || !from) {
    console.error("pilot-mail: RESEND_API_KEY or NOTIFY_FROM missing");
    return;
  }
  await logFetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + rk, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [o.to], reply_to: "eray@aegisora.org", subject: o.subject, text: o.text, html: o.html }),
  });
}