import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { admin } from "@/lib/aegisora/server";
import { recipients } from "@/lib/aegisora/notify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://aegisora.org";
const FIRST_AFTER_MS = 30 * 60_000;
const LAST_BEFORE_MS = 2 * 3_600_000;
const GAP_MS = 3_600_000;

type Due = {
  id: string;
  workspace_id: string;
  agent_name: string | null;
  action: string | null;
  resource: string | null;
  requested_at: string;
  expires_at: string;
  reminder_count: number;
  reminded_at: string | null;
};

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function left(iso: string, now: number): string {
  const m = Math.max(0, Math.round((Date.parse(iso) - now) / 60_000));
  return m < 60 ? m + " min left" : Math.round(m / 60) + " h left";
}

export async function POST(req: Request) {
  const t0 = Date.now();
  const db = admin();

  const given = req.headers.get("x-cron-secret") ?? "";
  const { data: sec } = await db.from("ops_settings").select("value").eq("key", "cron_secret").maybeSingle();
  const expected = typeof sec?.value === "string" ? sec.value : "";
  if (!expected || !same(given, expected)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const key = process.env.RESEND_API_KEY;
  const from = process.env.NOTIFY_FROM || "Aegisora <onboarding@resend.dev>";
  let ok = true;
  let sent = 0;
  let pending = 0;
  let detail = "";
  let dbMs = 0;

  try {
    const tDb = Date.now();
    const pc = await db.from("approvals").select("id", { count: "exact", head: true }).eq("status", "pending").gt("expires_at", nowIso);
    dbMs = Date.now() - tDb;
    pending = pc.count ?? 0;

    const { data, error } = await db
      .from("approvals")
      .select("id,workspace_id,agent_name,action,resource,requested_at,expires_at,reminder_count,reminded_at")
      .eq("status", "pending")
      .gt("expires_at", nowIso)
      .lt("reminder_count", 2)
      .order("requested_at", { ascending: true })
      .limit(15);
    if (error) throw error;

    const due = ((data ?? []) as Due[]).filter((r) => {
      if (now - Date.parse(r.requested_at) < FIRST_AFTER_MS) return false;
      if (r.reminder_count === 0) return true;
      const remaining = Date.parse(r.expires_at) - now;
      const since = r.reminded_at ? now - Date.parse(r.reminded_at) : GAP_MS;
      return remaining <= LAST_BEFORE_MS && since >= GAP_MS;
    });

    const byWs = new Map<string, Due[]>();
    for (const r of due) byWs.set(r.workspace_id, [...(byWs.get(r.workspace_id) ?? []), r]);

    for (const [ws, items] of byWs) {
      if (!key) { ok = false; detail = "RESEND_API_KEY missing"; break; }
      const to = await recipients(ws);
      if (to.length === 0) continue;
      const rows = items
        .map((r) => `<tr><td style="padding:4px 12px 4px 0">${esc(r.agent_name ?? "-")}</td><td style="padding:4px 12px 4px 0">${esc(r.action ?? "-")}</td><td style="color:#666">${left(r.expires_at, now)}</td></tr>`)
        .join("");
      const subject = items.length === 1
        ? `[Aegisora] Reminder: approval pending - ${items[0].agent_name ?? "agent"} / ${items[0].action ?? "action"}`
        : `[Aegisora] Reminder: ${items.length} approvals pending`;
      const html = `<div style="font-family:system-ui,Segoe UI,Arial,sans-serif;max-width:520px"><h2 style="margin:0 0 12px">Approval still waiting</h2><p style="font-size:14px;color:#444">These actions are paused until someone decides. They expire automatically.</p><table style="border-collapse:collapse;font-size:14px">${rows}</table><p style="margin-top:16px"><a href="${SITE}/dashboard/approvals">Review and decide</a></p></div>`;
      const results = await Promise.all(
        to.map(async (addr) => {
          try {
            const res = await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
              body: JSON.stringify({ from, to: [addr], subject, html }),
            });
            if (!res.ok) console.error("reminders: resend", res.status, await res.text());
            return res.ok;
          } catch (e) {
            console.error("reminders: send failed", e);
            return false;
          }
        }),
      );
      if (results.some(Boolean)) {
        for (const r of items) {
          await db.from("approvals").update({ reminder_count: r.reminder_count + 1, reminded_at: new Date().toISOString() }).eq("id", r.id);
        }
        sent += items.length;
      } else {
        ok = false;
        detail = "mail send failed";
      }
    }
  } catch (e) {
    ok = false;
    detail = e instanceof Error ? e.message.slice(0, 300) : "unknown error";
  }

  await db.from("system_checks").insert({ ok, db_ms: dbMs, mail_configured: Boolean(key), pending_approvals: pending, reminders_sent: sent, detail: detail || null });
  await db.from("system_checks").delete().lt("checked_at", new Date(now - 30 * 86_400_000).toISOString());

  return NextResponse.json({ ok, sent, pending, ms: Date.now() - t0, mail_configured: Boolean(key), detail });
}