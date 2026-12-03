"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Row = { k: string; n: number };
type Summary = {
  users: number;
  with_use_case: number;
  feedback_total: number;
  uptime_pct: number;
  last_check_at: string | null;
  by_plan: Row[];
  signups_by_day: Row[];
  feedback_by_kind: Row[];
  themes: Row[];
  use_cases: { text: string; created_at: string }[];
  quotes: { kind: string; message: string; created_at: string }[];
  all_feedback: { kind: string; message: string; created_at: string; can_quote: boolean }[];
};

const CSS = `
.ins-trk{fill:rgba(255,255,255,.14)}
.ins-bar{fill:#fff}
.ins-only-print{display:none}
@media print {
  @page { size: A4; margin: 0; }
  html, body { background:#fff !important; }
  .aegc-side, .aegc-top, .aegc-foot, .aegc-drawer, .aegc-scrim, nav[aria-label="Dashboard"] { display:none !important; }
  .aegc-app, .aegc-col, .aegc-main { display:block !important; height:auto !important; min-height:0 !important; overflow:visible !important; position:static !important; background:#fff !important; padding:0 !important; margin:0 !important; }
  .ins-root { max-width:none !important; margin:0 !important; padding:16mm 16mm 24mm !important; }
  .ins-root, .ins-root * { color:#111 !important; border-color:#c9ced6 !important; background:none !important; box-shadow:none !important; }
  .ins-root .ins-mut { color:#5b6472 !important; }
  .ins-root .ins-trk { fill:#e6e9ee; }
  .ins-root .ins-bar { fill:#111; }
  .ins-grid4 { display:grid !important; grid-template-columns:repeat(4,1fr) !important; }
  .ins-grid2 { display:grid !important; grid-template-columns:1fr 1fr !important; }
  .ins-card { break-inside:avoid; page-break-inside:avoid; }
  .ins-empty, .ins-no-print { display:none !important; }
  .ins-only-print { display:block; }
  .ins-foot { position:fixed; left:16mm; right:16mm; bottom:9mm; display:flex; justify-content:space-between; font-size:9px; border-top:1px solid #c9ced6; padding-top:3mm; }
}`;

function Bars({ title, rows }: { title: string; rows: Row[] }) {
  const max = Math.max(1, ...rows.map((r) => Number(r.n)));
  return (
    <section className={"ins-card rounded-sm border border-border p-4" + (rows.length === 0 ? " ins-empty" : "")}>
      <h2 className="text-sm font-medium">{title}</h2>
      <div className="mt-3 space-y-2">
        {rows.length === 0 ? <p className="ins-mut text-xs text-muted-foreground">No data yet</p> : null}
        {rows.map((r) => (
          <div key={r.k} className="flex items-center gap-3 text-xs">
            <span className="w-28 shrink-0 truncate">{r.k}</span>
            <svg className="h-3 w-full min-w-0 flex-1" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
              <rect className="ins-trk" width="100" height="10" />
              <rect className="ins-bar" width={(Number(r.n) / max) * 100} height="10" />
            </svg>
            <span className="w-8 text-right tabular-nums">{r.n}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="ins-card rounded-sm border border-border p-4">
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      <div className="ins-mut mt-1 text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

export default function InsightsPage() {
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const prev = document.title;
    document.title = "Aegisora Traction Snapshot";
    return () => { document.title = prev; };
  }, []);

  useEffect(() => {
    createClient()
      .rpc("insights_summary")
      .then(({ data: d, error: e }) => {
        if (e) setError("No access or not loaded: " + e.message);
        else setData(d as Summary);
      });
  }, []);

  if (error) return <p role="alert" className="p-8 text-sm">{error}</p>;
  if (!data) return <p className="p-8 text-sm">Loading...</p>;

  const today = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const hasCheck = Boolean(data.last_check_at);
  const themes = (data.themes ?? []).filter((r) => Number(r.n) > 0);
  const useCases = data.use_cases ?? [];
  const quotes = data.quotes ?? [];
  const allFeedback = data.all_feedback ?? [];

  return (
    <div className="ins-root mx-auto max-w-4xl space-y-6 py-8">
      <style>{CSS}</style>

      <div className="ins-only-print" style={{ borderBottom: "2px solid #111", paddingBottom: 10, marginBottom: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div>
            <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>Aegisora</div>
            <div className="ins-mut" style={{ fontSize: 11 }}>Runtime security for AI agents</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>Traction snapshot</div>
            <div className="ins-mut" style={{ fontSize: 11 }}>As of {today}</div>
          </div>
        </div>
      </div>

      <div className="ins-no-print flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">Traction insights</h1>
        <button type="button" onClick={() => window.print()} className="rounded-sm border border-border px-3 py-1.5 text-xs">
          Print / Save as PDF
        </button>
      </div>

      <div className="ins-grid4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Total users" value={Number(data.users)} />
        <Stat label="Shared a use case" value={Number(data.with_use_case)} />
        <Stat label="Feedback messages" value={Number(data.feedback_total)} />
        <Stat label="Uptime, last 24h" value={hasCheck ? Number(data.uptime_pct) + "%" : "n/a"} />
      </div>
      <p className="ins-mut text-xs text-muted-foreground">
        Last health check: {hasCheck ? new Date(data.last_check_at as string).toLocaleString("en-GB") : "none yet"}
      </p>

      <div className="ins-grid2 grid gap-4 md:grid-cols-2">
        <Bars title="Signups per day (last 30 days)" rows={data.signups_by_day ?? []} />
        <Bars title="Workspaces by plan" rows={data.by_plan ?? []} />
        <Bars title="Use-case themes (keyword match)" rows={themes} />
        <Bars title="Feedback by type" rows={data.feedback_by_kind ?? []} />
      </div>

      <section className={"ins-card rounded-sm border border-border p-4" + (useCases.length === 0 ? " ins-empty" : "")}>
        <h2 className="text-sm font-medium">What people want to use Aegisora for</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {useCases.length === 0 ? <li className="ins-mut text-xs text-muted-foreground">No data yet</li> : null}
          {useCases.map((u, i) => (
            <li key={i} className="border-l-2 border-border pl-3">{u.text}</li>
          ))}
        </ul>
      </section>

      <section className={"ins-card rounded-sm border border-border p-4" + (quotes.length === 0 ? " ins-empty" : "")}>
        <h2 className="text-sm font-medium">Quotable feedback (users agreed to anonymous quoting)</h2>
        <ul className="mt-3 space-y-3 text-sm">
          {quotes.length === 0 ? <li className="ins-mut text-xs text-muted-foreground">No data yet</li> : null}
          {quotes.map((q, i) => (
            <li key={i} className="border-l-2 border-border pl-3">
              <span className="ins-mut text-xs uppercase text-muted-foreground">{q.kind}</span>
              <p>{q.message}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="ins-no-print rounded-sm border border-border p-4">
        <h2 className="text-sm font-medium">All feedback (admin only, not printed)</h2>
        <ul className="mt-3 space-y-3 text-sm">
          {allFeedback.length === 0 ? <li className="text-xs text-muted-foreground">No data yet</li> : null}
          {allFeedback.map((q, i) => (
            <li key={i} className="border-l-2 border-border pl-3">
              <span className="text-xs uppercase text-muted-foreground">
                {q.kind} - {new Date(q.created_at).toLocaleDateString("en-GB")}{q.can_quote ? " - quotable" : ""}
              </span>
              <p>{q.message}</p>
            </li>
          ))}
        </ul>
      </section>

      <div className="ins-only-print ins-foot ins-mut">
        <span>Aegisora - aegisora.org - Confidential</span>
        <span>Source: production database, {today}</span>
      </div>
    </div>
  );
}