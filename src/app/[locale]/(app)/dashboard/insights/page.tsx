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
};

function Bars({ title, rows }: { title: string; rows: Row[] }) {
  const max = Math.max(1, ...rows.map((r) => Number(r.n)));
  return (
    <section className="rounded-sm border border-border p-4">
      <h2 className="text-sm font-medium">{title}</h2>
      <div className="mt-3 space-y-2">
        {rows.length === 0 ? <p className="text-xs text-muted-foreground">No data yet</p> : null}
        {rows.map((r) => (
          <div key={r.k} className="flex items-center gap-3 text-xs">
            <span className="w-28 shrink-0 truncate">{r.k}</span>
            <div className="h-3 flex-1 rounded-sm bg-muted">
              <div className="h-3 rounded-sm bg-foreground" style={{ width: (Number(r.n) / max) * 100 + "%" }} />
            </div>
            <span className="w-8 text-right tabular-nums">{r.n}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-sm border border-border p-4">
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

export default function InsightsPage() {
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <div className="mx-auto max-w-4xl space-y-6 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">Traction insights</h1>
        <button type="button" onClick={() => window.print()} className="rounded-sm border border-border px-3 py-1.5 text-xs print:hidden">
          Print / Save as PDF
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Total users" value={Number(data.users)} />
        <Stat label="Shared a use case" value={Number(data.with_use_case)} />
        <Stat label="Feedback messages" value={Number(data.feedback_total)} />
        <Stat label="Health checks OK, 24h (%)" value={Number(data.uptime_pct)} />
      </div>
      <p className="text-xs text-muted-foreground">Last health check: {data.last_check_at ? new Date(data.last_check_at).toLocaleString() : "none yet"}</p>

      <div className="grid gap-4 md:grid-cols-2">
        <Bars title="Signups per day (last 30 days)" rows={data.signups_by_day} />
        <Bars title="Workspaces by plan" rows={data.by_plan} />
        <Bars title="Use-case themes (keyword match)" rows={data.themes} />
        <Bars title="Feedback by type" rows={data.feedback_by_kind} />
      </div>

      <section className="rounded-sm border border-border p-4">
        <h2 className="text-sm font-medium">What people want to use Aegisora for</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {data.use_cases.length === 0 ? <li className="text-xs text-muted-foreground">No data yet</li> : null}
          {data.use_cases.map((u, i) => (
            <li key={i} className="border-l-2 border-border pl-3">{u.text}</li>
          ))}
        </ul>
      </section>

      <section className="rounded-sm border border-border p-4">
        <h2 className="text-sm font-medium">Quotable feedback (users agreed to anonymous quoting)</h2>
        <ul className="mt-3 space-y-3 text-sm">
          {data.quotes.length === 0 ? <li className="text-xs text-muted-foreground">No data yet</li> : null}
          {data.quotes.map((q, i) => (
            <li key={i} className="border-l-2 border-border pl-3">
              <span className="text-xs uppercase text-muted-foreground">{q.kind}</span>
              <p>{q.message}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}