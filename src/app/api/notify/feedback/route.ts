import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { admin } from "@/lib/aegisora/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = { kind?: string; message?: string; can_quote?: boolean; email?: string | null; created_at?: string };

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function POST(req: Request) {
  const db = admin();

  const given = req.headers.get("x-cron-secret") ?? "";
  const { data: sec } = await db.from("ops_settings").select("value").eq("key", "cron_secret").maybeSingle();
  const expected = typeof sec?.value === "string" ? sec.value : "";
  if (!expected || !same(given, expected)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: Body = {};
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) return NextResponse.json({ ok: false, detail: "RESEND_API_KEY missing" }, { status: 500 });
  const from = process.env.NOTIFY_FROM || "Aegisora <onboarding@resend.dev>";

  const { data: admins } = await db.from("admin_emails").select("email");
  const to = ((admins ?? []) as { email: string }[]).map((a) => a.email).filter(Boolean);
  if (to.length === 0) return NextResponse.json({ ok: false, detail: "no admin emails" });

  const kind = esc(String(body.kind ?? "feedback"));
  const message = esc(String(body.message ?? "").slice(0, 4000)).replace(/\n/g, "<br>");
  const sender = body.email ? esc(String(body.email)) : "unknown";
  const quote = body.can_quote ? "yes" : "no";

  const html =
    `<div style="font-family:system-ui,Segoe UI,Arial,sans-serif;max-width:520px">` +
    `<h2 style="margin:0 0 12px">New feedback: ${kind}</h2>` +
    `<p style="font-size:14px;line-height:1.5;margin:0 0 16px">${message}</p>` +
    `<p style="font-size:12px;color:#666;margin:0">From: ${sender}<br>May be quoted anonymously: ${quote}</p>` +
    `</div>`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject: `[Aegisora] New feedback: ${String(body.kind ?? "feedback")}`, html }),
  });
  if (!res.ok) console.error("feedback-notify: resend", res.status, await res.text());
  return NextResponse.json({ ok: res.ok });
}