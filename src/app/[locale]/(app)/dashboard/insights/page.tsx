"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { createClient } from "@/lib/supabase/client";

type KV = { k: string; n: number };
type DDay = { k: string; allow: number; escalate: number; block: number };
type Report = {
  meta: { generated_at: string; include_internal: boolean; internal_users_excluded: number };
  totals: {
    users: number; workspaces: number; agents: number; policies: number; api_keys: number; api_keys_used: number;
    decisions: number; evidence: number; incidents: number; approvals: number; feedback: number; with_use_case: number;
  };
  week: {
    signups_7: number; signups_p7: number; dec_7: number; dec_p7: number;
    aw_7: number; aw_p7: number; apr_7: number; apr_p7: number;
  };
  funnel: { signed_up: number; workspace: number; mfa: number; agent: number; policy: number; evaluated: number };
  signups_by_day: KV[];
  decisions_by_day: DDay[];
  decision_mix: KV[];
  top_actions: KV[];
  top_agents: KV[];
  active_ws_by_week: KV[];
  approvals: { total: number; by_status: KV[]; median_resolve_min: number | null; overdue_pending: number };
  incidents: { by_severity: KV[]; by_status: KV[]; mean_resolve_h: number | null };
  health: { uptime_24h: number | null; uptime_7d: number | null; checks_7d: number; last_check_at: string | null };
  feedback_by_kind: KV[];
  quotes: { kind: string; message: string; created_at: string }[];
  use_cases: { text: string; created_at: string }[];
  all_feedback: { kind: string; message: string; created_at: string; can_quote: boolean }[];
};

const n0 = (v: unknown): number => Number(v ?? 0);
const fmt = (v: number): string => v.toLocaleString("en-US");
const pct = (a: number, b: number): number => (b > 0 ? Math.round((a / b) * 100) : 0);

function tone(k: string): string {
  const s = k.toLowerCase();
  if (s.startsWith("allow") || s.startsWith("approv") || s.startsWith("resolv") || s.startsWith("clos")) return "var(--i-ok)";
  if (s.startsWith("escal") || s.startsWith("pend") || s.startsWith("med") || s.startsWith("open")) return "var(--i-warn)";
  if (s.startsWith("block") || s.startsWith("deny") || s.startsWith("denied") || s.startsWith("reject") || s.startsWith("crit") || s.startsWith("high")) return "var(--i-bad)";
  if (s.startsWith("expir")) return "var(--i-mut)";
  return "var(--i-c1)";
}

function scale(v: number): number {
  const m = Math.max(4, v);
  const p = Math.pow(10, Math.floor(Math.log10(m / 4)));
  for (const f of [1, 2, 5, 10]) {
    if (f * p * 4 >= m) return f * p * 4;
  }
  return 10 * p * 4;
}

function xLabels(n: number): number[] {
  const step = Math.max(1, Math.ceil(n / 6));
  const out: number[] = [];
  for (let i = 0; i < n; i += step) out.push(i);
  return out;
}

const CSS = `
@page { size: A4; margin: 0; }
.ins-root, #ins-print-root { font-family: ui-sans-serif, system-ui, "Segoe UI", Arial, sans-serif; }
.ins-root { --i-fg:#f5f6f8; --i-mut:#9aa3b2; --i-line:rgba(255,255,255,.14); --i-card:rgba(255,255,255,.02); --i-trk:rgba(255,255,255,.12); --i-c1:#6ea8ff; --i-ok:#34d399; --i-warn:#fbbf24; --i-bad:#f87171; color:var(--i-fg); max-width:1000px; margin:0 auto; padding:32px 0; }
#ins-print-root { --i-fg:#111827; --i-mut:#5b6472; --i-line:#d5dae1; --i-card:#fff; --i-trk:#e5e8ee; --i-c1:#1d4ed8; --i-ok:#059669; --i-warn:#d97706; --i-bad:#dc2626; color:var(--i-fg); background:#fff; }
.i-col { display:flex; flex-direction:column; gap:12px; }
.i-grid { display:grid; gap:12px; }
.i-g2 { grid-template-columns:1fr 1fr; }
.i-g4 { grid-template-columns:repeat(4,1fr); }
.i-g6 { grid-template-columns:repeat(6,1fr); }
.i-card { border:1px solid var(--i-line); border-radius:6px; padding:14px; background:var(--i-card); break-inside:avoid; page-break-inside:avoid; min-width:0; }
.i-t { font-size:12px; font-weight:600; margin:0 0 2px; }
.i-s { font-size:11px; color:var(--i-mut); margin:0 0 10px; }
.i-sub { font-size:11px; color:var(--i-mut); margin-top:8px; }
.i-mut { color:var(--i-mut); }
.i-kpi { font-size:26px; font-weight:700; letter-spacing:-.02em; font-variant-numeric:tabular-nums; }
.i-hb { margin-top:4px; }
.i-hr { display:flex; align-items:center; gap:8px; font-size:11px; margin:6px 0; }
.i-hl { width:96px; flex:none; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.i-hs { flex:1; min-width:0; height:8px; }
.i-hv { width:30px; text-align:right; font-variant-numeric:tabular-nums; }
.i-hv2 { width:70px; text-align:right; font-variant-numeric:tabular-nums; }
.i-leg { display:flex; gap:12px; font-size:10px; color:var(--i-mut); margin-top:6px; }
.i-donut { display:flex; align-items:center; gap:14px; }
.i-dl { font-size:11px; flex:1; }
.i-dl div { display:flex; justify-content:space-between; gap:8px; margin:4px 0; }
.i-n { font-size:18px; font-weight:700; font-variant-numeric:tabular-nums; }
.i-l { font-size:10px; }
.i-ul { margin:0; padding-left:16px; font-size:12px; line-height:1.55; }
.i-ul li { margin:3px 0; }
.i-quote { border-left:2px solid var(--i-line); padding-left:10px; margin:6px 0; font-size:12px; }
.i-top { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; margin-bottom:16px; }
.i-btn { border:1px solid var(--i-line); border-radius:4px; padding:6px 12px; font-size:12px; background:transparent; color:var(--i-fg); cursor:pointer; }
.i-tog { font-size:12px; color:var(--i-mut); display:flex; align-items:center; gap:6px; }
.i-warnbox { border:1px solid var(--i-warn); color:var(--i-warn); border-radius:6px; padding:8px 12px; font-size:12px; margin-bottom:12px; }
.i-pg { box-sizing:border-box; width:210mm; height:296mm; padding:14mm 14mm 18mm; overflow:hidden; position:relative; break-after:page; page-break-after:always; background:#fff; }
.i-pg:last-child { break-after:auto; page-break-after:auto; }
.i-ph { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:2px solid var(--i-fg); padding-bottom:8px; }
.i-foot { position:fixed; left:14mm; right:14mm; bottom:8mm; display:flex; justify-content:space-between; font-size:9px; color:var(--i-mut); border-top:1px solid var(--i-line); padding-top:2mm; }
@media (max-width:760px) { .ins-root .i-g4, .ins-root .i-g6 { grid-template-columns:1fr 1fr; } .ins-root .i-g2 { grid-template-columns:1fr; } }
@media screen { #ins-print-root { display:none; } }
@media print {
  html, body { background:#fff !important; margin:0 !important; height:auto !important; overflow:visible !important; }
  body > *:not(#ins-print-root) { display:none !important; }
  #ins-print-root { display:block !important; }
}`;

function Dot({ c }: { c: string }) {
  return (
    <svg width="8" height="8" aria-hidden="true" style={{ display: "inline-block", marginRight: 4 }}>
      <rect width="8" height="8" style={{ fill: c }} />
    </svg>
  );
}

function Delta({ cur, prev }: { cur: number; prev: number }) {
  if (cur === 0 && prev === 0) return <span className="i-mut">no activity in either week</span>;
  if (prev === 0) return <span style={{ color: "var(--i-ok)" }}>new vs. prior 7 days</span>;
  const p = Math.round(((cur - prev) / prev) * 100);
  return (
    <span style={{ color: p >= 0 ? "var(--i-ok)" : "var(--i-bad)" }}>
      {p >= 0 ? "+" : ""}{p}% vs. prior 7 days
    </span>
  );
}

function HBars({ rows, empty, limit, plain }: { rows: KV[]; empty?: string; limit?: number; plain?: boolean }) {
  const list = limit ? rows.slice(0, limit) : rows;
  if (list.length === 0) return <p className="i-s">{empty ?? "No data yet"}</p>;
  const max = Math.max(1, ...list.map((r) => n0(r.n)));
  return (
    <div className="i-hb">
      {list.map((r) => (
        <div key={r.k} className="i-hr">
          <span className="i-hl" title={r.k}>{r.k}</span>
          <svg className="i-hs" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
            <rect width="100" height="8" style={{ fill: "var(--i-trk)" }} />
            <rect width={(n0(r.n) / max) * 100} height="8" style={{ fill: plain ? "var(--i-c1)" : tone(r.k) }} />
          </svg>
          <span className="i-hv">{fmt(n0(r.n))}</span>
        </div>
      ))}
    </div>
  );
}

function Funnel({ f }: { f: Report["funnel"] }) {
  const steps: [string, number][] = [
    ["Signed up", n0(f.signed_up)],
    ["Workspace created", n0(f.workspace)],
    ["MFA enabled", n0(f.mfa)],
    ["First agent", n0(f.agent)],
    ["First policy", n0(f.policy)],
    ["First evaluate call", n0(f.evaluated)],
  ];
  const base = Math.max(1, n0(f.signed_up));
  return (
    <div className="i-hb">
      {steps.map(([label, v]) => (
        <div key={label} className="i-hr">
          <span className="i-hl">{label}</span>
          <svg className="i-hs" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
            <rect width="100" height="8" style={{ fill: "var(--i-trk)" }} />
            <rect width={(v / base) * 100} height="8" style={{ fill: "var(--i-c1)" }} />
          </svg>
          <span className="i-hv2">{v} <span className="i-mut">({pct(v, base)}%)</span></span>
        </div>
      ))}
    </div>
  );
}

function Donut({ rows }: { rows: KV[] }) {
  const total = rows.reduce((a, r) => a + n0(r.n), 0);
  if (total === 0) return <p className="i-s">No decisions yet</p>;
  const C = 2 * Math.PI * 36;
  const segs: { k: string; len: number; off: number }[] = [];
  let acc = 0;
  for (const r of rows) {
    const len = (n0(r.n) / total) * C;
    segs.push({ k: r.k, len, off: acc });
    acc += len;
  }
  return (
    <div className="i-donut">
      <svg viewBox="0 0 100 100" width="104" height="104" aria-hidden="true" style={{ flex: "none" }}>
        <circle cx="50" cy="50" r="36" fill="none" strokeWidth="14" style={{ stroke: "var(--i-trk)" }} />
        {segs.map((s) => (
          <circle
            key={s.k}
            cx="50" cy="50" r="36" fill="none" strokeWidth="14"
            strokeDasharray={s.len + " " + (C - s.len)}
            strokeDashoffset={-s.off}
            transform="rotate(-90 50 50)"
            style={{ stroke: tone(s.k) }}
          />
        ))}
        <text x="50" y="49" textAnchor="middle" style={{ fill: "var(--i-fg)", fontSize: 16, fontWeight: 700 }}>{fmt(total)}</text>
        <text x="50" y="62" textAnchor="middle" style={{ fill: "var(--i-mut)", fontSize: 8 }}>decisions</text>
      </svg>
      <div className="i-dl">
        {rows.map((r) => (
          <div key={r.k}>
            <span><Dot c={tone(r.k)} />{r.k}</span>
            <span>{fmt(n0(r.n))} <span className="i-mut">({pct(n0(r.n), total)}%)</span></span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Grid({ w, h, max, L, R, T, ih }: { w: number; h: number; max: number; L: number; R: number; T: number; ih: number }) {
  void h;
  return (
    <>
      {[0, 1, 2, 3, 4].map((t) => {
        const v = (max / 4) * t;
        const y = T + ih - (v / max) * ih;
        return (
          <g key={t}>
            <line x1={L} x2={w - R} y1={y} y2={y} strokeWidth="0.6" style={{ stroke: "var(--i-line)" }} />
            <text x={L - 4} y={y + 3} textAnchor="end" style={{ fill: "var(--i-mut)", fontSize: 8 }}>{v}</text>
          </g>
        );
      })}
    </>
  );
}

function LineChart({ rows, w, h }: { rows: KV[]; w: number; h: number }) {
  const L = 26, R = 6, T = 8, B = 18;
  const iw = w - L - R;
  const ih = h - T - B;
  const vals = rows.map((r) => n0(r.n));
  const max = scale(Math.max(0, ...vals));
  const px = (i: number) => L + (rows.length <= 1 ? iw / 2 : (i / (rows.length - 1)) * iw);
  const py = (v: number) => T + ih - (v / max) * ih;
  const pts = vals.map((v, i) => px(i).toFixed(1) + "," + py(v).toFixed(1));
  const base = T + ih;
  const area = rows.length
    ? "M" + px(0).toFixed(1) + "," + base + " L" + pts.join(" L") + " L" + px(rows.length - 1).toFixed(1) + "," + base + " Z"
    : "";
  const empty = vals.every((v) => v === 0);
  return (
    <svg viewBox={"0 0 " + w + " " + h} width="100%" role="img" aria-label="Line chart" style={{ display: "block" }}>
      <Grid w={w} h={h} max={max} L={L} R={R} T={T} ih={ih} />
      {!empty ? <path d={area} style={{ fill: "var(--i-c1)", opacity: 0.15 }} /> : null}
      <polyline points={pts.join(" ")} fill="none" strokeWidth="1.6" strokeLinejoin="round" style={{ stroke: "var(--i-c1)" }} />
      {xLabels(rows.length).map((i) => (
        <text key={i} x={px(i)} y={h - 5} textAnchor="middle" style={{ fill: "var(--i-mut)", fontSize: 8 }}>{rows[i].k}</text>
      ))}
      {empty ? (
        <text x={w / 2} y={T + ih / 2 - 4} textAnchor="middle" style={{ fill: "var(--i-mut)", fontSize: 10 }}>No activity yet</text>
      ) : null}
    </svg>
  );
}

function ColumnChart({ rows, w, h }: { rows: KV[]; w: number; h: number }) {
  const L = 26, R = 6, T = 8, B = 18;
  const iw = w - L - R;
  const ih = h - T - B;
  const vals = rows.map((r) => n0(r.n));
  const max = scale(Math.max(0, ...vals));
  const slot = iw / Math.max(1, rows.length);
  const bw = Math.max(3, slot * 0.6);
  const empty = vals.every((v) => v === 0);
  return (
    <svg viewBox={"0 0 " + w + " " + h} width="100%" role="img" aria-label="Column chart" style={{ display: "block" }}>
      <Grid w={w} h={h} max={max} L={L} R={R} T={T} ih={ih} />
      {rows.map((r, i) => {
        const hh = (n0(r.n) / max) * ih;
        return <rect key={r.k} x={L + i * slot + (slot - bw) / 2} y={T + ih - hh} width={bw} height={hh} style={{ fill: "var(--i-c1)" }} />;
      })}
      {rows.map((r, i) => (
        (rows.length - 1 - i) % 5 === 0 ? <text key={"l" + r.k} x={L + i * slot + slot / 2} y={h - 5} textAnchor="middle" style={{ fill: "var(--i-mut)", fontSize: 8 }}>{r.k}</text> : null
      ))}
      {empty ? (
        <text x={w / 2} y={T + ih / 2 - 4} textAnchor="middle" style={{ fill: "var(--i-mut)", fontSize: 10 }}>No activity yet</text>
      ) : null}
    </svg>
  );
}

function StackedBars({ rows, w, h }: { rows: DDay[]; w: number; h: number }) {
  const L = 26, R = 6, T = 8, B = 18;
  const iw = w - L - R;
  const ih = h - T - B;
  const tot = rows.map((r) => n0(r.allow) + n0(r.escalate) + n0(r.block));
  const max = scale(Math.max(0, ...tot));
  const slot = iw / Math.max(1, rows.length);
  const bw = Math.max(2, slot * 0.68);
  const base = T + ih;
  const rects: ReactNode[] = [];
  rows.forEach((r, i) => {
    const x = L + i * slot + (slot - bw) / 2;
    let y = base;
    const parts: [string, number][] = [["--i-ok", n0(r.allow)], ["--i-warn", n0(r.escalate)], ["--i-bad", n0(r.block)]];
    parts.forEach(([c, v]) => {
      if (v <= 0) return;
      const hh = (v / max) * ih;
      y -= hh;
      rects.push(<rect key={i + c} x={x} y={y} width={bw} height={hh} style={{ fill: "var(" + c + ")" }} />);
    });
  });
  const empty = tot.every((v) => v === 0);
  return (
    <div>
      <svg viewBox={"0 0 " + w + " " + h} width="100%" role="img" aria-label="Decisions per day" style={{ display: "block" }}>
        <Grid w={w} h={h} max={max} L={L} R={R} T={T} ih={ih} />
        {rects}
        {xLabels(rows.length).map((i) => (
          <text key={i} x={L + i * slot + slot / 2} y={h - 5} textAnchor="middle" style={{ fill: "var(--i-mut)", fontSize: 8 }}>{rows[i].k}</text>
        ))}
        {empty ? (
          <text x={w / 2} y={T + ih / 2 - 4} textAnchor="middle" style={{ fill: "var(--i-mut)", fontSize: 10 }}>No activity yet</text>
        ) : null}
      </svg>
      <div className="i-leg">
        <span><Dot c="var(--i-ok)" />Allow</span>
        <span><Dot c="var(--i-warn)" />Escalate</span>
        <span><Dot c="var(--i-bad)" />Block</span>
      </div>
    </div>
  );
}

function Card({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="i-card">
      <h3 className="i-t">{title}</h3>
      {sub ? <p className="i-s">{sub}</p> : null}
      {children}
    </div>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub: ReactNode }) {
  return (
    <div className="i-card">
      <div className="i-kpi">{value}</div>
      <div className="i-s" style={{ margin: "2px 0 4px" }}>{label}</div>
      <div className="i-sub" style={{ marginTop: 0 }}>{sub}</div>
    </div>
  );
}

function buildCards(r: Report, half: number, full: number, maxActions: number, maxVoices: number) {
  const t = r.totals;
  const w = r.week;
  const f = r.funnel;
  const h = r.health;
  const a = r.approvals;
  const inc = r.incidents;

  const kpis = (
    <div className="i-grid i-g4">
      <Kpi label="Registered users" value={fmt(n0(t.users))} sub={<>{fmt(n0(w.signups_7))} new in last 7 days</>} />
      <Kpi label="Runtime decisions" value={fmt(n0(t.decisions))} sub={<>{fmt(n0(w.dec_7))} in 7 days, <Delta cur={n0(w.dec_7)} prev={n0(w.dec_p7)} /></>} />
      <Kpi label="Active workspaces, 7d" value={fmt(n0(w.aw_7))} sub={<Delta cur={n0(w.aw_7)} prev={n0(w.aw_p7)} />} />
      <Kpi
        label="Uptime, 24h"
        value={h.uptime_24h == null ? "n/a" : n0(h.uptime_24h) + "%"}
        sub={<>{h.uptime_7d == null ? "no 7-day data" : "7-day: " + n0(h.uptime_7d) + "%"}</>}
      />
    </div>
  );

  const lines: string[] = [];
  if (n0(t.users) === 0) {
    lines.push("No external users yet. Figures below cover internal-free data only.");
  } else {
    lines.push(fmt(n0(t.decisions)) + " runtime policy decisions evaluated across " + fmt(n0(t.workspaces)) + " workspaces, with " + fmt(n0(t.evidence)) + " evidence records.");
    lines.push(fmt(n0(f.evaluated)) + " of " + fmt(n0(f.signed_up)) + " registered users (" + pct(n0(f.evaluated), n0(f.signed_up)) + "%) reached their first runtime evaluation.");
    lines.push(fmt(n0(w.aw_7)) + " workspaces were active in the last 7 days (" + fmt(n0(w.aw_p7)) + " in the 7 days before).");
  }
  const highlights = (
    <Card title="Highlights">
      <ul className="i-ul">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
    </Card>
  );

  const funnel = (
    <Card title="Activation funnel" sub="Share of registered users who reached each step">
      <Funnel f={f} />
    </Card>
  );
  const signups = (
    <Card title="Signups per day" sub="Last 30 days">
      <ColumnChart rows={r.signups_by_day} w={half} h={130} />
    </Card>
  );
  const decDay = (
    <Card title="Runtime decisions per day" sub="Last 30 days, by outcome">
      <StackedBars rows={r.decisions_by_day} w={full} h={150} />
    </Card>
  );
  const mix = (
    <Card title="Decision mix" sub="All time">
      <Donut rows={r.decision_mix} />
    </Card>
  );
  const actions = (
    <Card title="Most evaluated actions" sub="All time">
      <HBars rows={r.top_actions} limit={maxActions} plain empty="No decisions yet" />
    </Card>
  );
  const weekly = (
    <Card title="Active workspaces per week" sub="Workspaces with at least one decision, last 8 weeks">
      <LineChart rows={r.active_ws_by_week} w={half} h={130} />
    </Card>
  );
  const agents = (
    <Card title="Most active agents" sub="By decisions evaluated">
      <HBars rows={r.top_agents} limit={5} plain empty="No agent activity yet" />
    </Card>
  );
  const approvals = (
    <Card title="Human approvals" sub="Escalated actions waiting for a person">
      <HBars rows={a.by_status} empty="No approvals requested yet" />
      <p className="i-sub">
        Median time to decision: {a.median_resolve_min == null ? "n/a" : n0(a.median_resolve_min) + " min"}. Overdue pending: {n0(a.overdue_pending)}.
      </p>
    </Card>
  );
  const incidents = (
    <Card title="Incidents" sub="By severity">
      <HBars rows={inc.by_severity} empty="No incidents recorded" />
      <p className="i-sub">
        Mean time to resolve: {inc.mean_resolve_h == null ? "n/a" : n0(inc.mean_resolve_h) + " h"}.
      </p>
    </Card>
  );
  const cells: [string, number][] = [
    ["Workspaces", n0(t.workspaces)],
    ["Agents", n0(t.agents)],
    ["Policies", n0(t.policies)],
    ["Evidence records", n0(t.evidence)],
    ["Active API keys", n0(t.api_keys)],
    ["Keys used", n0(t.api_keys_used)],
  ];
  const totals = (
    <div className="i-card">
      <h3 className="i-t">Platform footprint</h3>
      <div className="i-grid i-g6" style={{ marginTop: 8 }}>
        {cells.map(([label, v]) => (
          <div key={label}>
            <div className="i-n">{fmt(v)}</div>
            <div className="i-mut i-l">{label}</div>
          </div>
        ))}
      </div>
    </div>
  );

  const voices =
    r.quotes.length === 0 && r.use_cases.length === 0 ? null : (
      <Card title="In users' words" sub="Anonymous. Quotes only where users agreed.">
        {r.use_cases.slice(0, maxVoices).map((u, i) => (
          <div key={"u" + i} className="i-quote">Use case: {u.text.length > 160 ? u.text.slice(0, 157) + "..." : u.text}</div>
        ))}
        {r.quotes.slice(0, maxVoices).map((q, i) => (
          <div key={"q" + i} className="i-quote">{q.message.length > 200 ? q.message.slice(0, 197) + "..." : q.message}</div>
        ))}
      </Card>
    );

  const notes = (
    <Card title="Definitions and sample size">
      <ul className="i-ul" style={{ fontSize: 11 }}>
        <li>Decision: one runtime policy evaluation of an agent action (allow, escalate or block).</li>
        <li>Active workspace: a workspace with at least one decision in the period.</li>
        <li>Activation: share of registered users who reached each setup step.</li>
        <li>Sample size: {fmt(n0(t.users))} registered users. Source: production database.</li>
      </ul>
    </Card>
  );

  return { kpis, highlights, funnel, signups, decEarly: decDay, mix, actions, weekly, agents, approvals, incidents, totals, voices, notes };
}

export default function InsightsPage() {
  const [data, setData] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [incl, setIncl] = useState(false);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const prev = document.title;
    document.title = "Aegisora Traction Snapshot";
    return () => { document.title = prev; };
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    createClient()
      .rpc("insights_report", { p_include_internal: incl })
      .then(({ data: d, error: e }) => {
        if (!alive) return;
        setLoading(false);
        if (e) { setError("No access or not loaded: " + e.message); setData(null); }
        else { setError(null); setData(d as Report); }
      });
    return () => { alive = false; };
  }, [incl]);

  if (error) return <p role="alert" style={{ padding: 32, fontSize: 14 }}>{error}</p>;
  if (!data) return <p style={{ padding: 32, fontSize: 14 }}>Loading...</p>;

  const date = new Date(data.meta.generated_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const scopeText = data.meta.include_internal
    ? "Includes internal and test accounts (internal view)"
    : "Excludes internal and test accounts" + (n0(data.meta.internal_users_excluded) > 0 ? " (" + n0(data.meta.internal_users_excluded) + " excluded)" : "");

  const S = buildCards(data, 440, 920, 8, 4);
  const P = buildCards(data, 292, 656, 6, 2);

  return (
    <div className="ins-root">
      <style>{CSS}</style>

      <div className="i-top">
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 600, margin: 0, letterSpacing: "-0.02em" }}>Traction insights</h1>
          <p className="i-s" style={{ margin: "4px 0 0" }}>{scopeText}. Generated {date}.{loading ? " Refreshing..." : ""}</p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <label className="i-tog">
            <input type="checkbox" checked={incl} onChange={(e) => setIncl(e.target.checked)} />
            Include internal/test accounts
          </label>
          <button type="button" className="i-btn" onClick={() => window.print()}>Print / Save as PDF</button>
        </div>
      </div>

      {data.meta.include_internal ? (
        <div className="i-warnbox">Internal accounts are included. Switch this off before exporting a PDF for investors.</div>
      ) : null}

      <div className="i-col">
        {S.kpis}
        {S.highlights}
        <div className="i-grid i-g2">{S.funnel}{S.signups}</div>
        {S.decEarly}
        <div className="i-grid i-g2">{S.mix}{S.actions}</div>
        <div className="i-grid i-g2">{S.weekly}{S.agents}</div>
        <div className="i-grid i-g2">{S.approvals}{S.incidents}</div>
        {S.totals}
        {S.voices}
        {S.notes}

        <div className="i-card">
          <h3 className="i-t">All feedback (admin only, never printed)</h3>
          {data.all_feedback.length === 0 ? <p className="i-s">No feedback yet</p> : null}
          {data.all_feedback.map((q, i) => (
            <div key={i} className="i-quote">
              <span className="i-mut" style={{ fontSize: 10, textTransform: "uppercase" }}>
                {q.kind} - {new Date(q.created_at).toLocaleDateString("en-GB")}{q.can_quote ? " - quotable" : ""}
              </span>
              <div>{q.message}</div>
            </div>
          ))}
        </div>
      </div>

      {mounted
        ? createPortal(
            <div id="ins-print-root">
              <div className="i-pg">
                <div className="i-col">
                  <div className="i-ph">
                    <div>
                      <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>Aegisora</div>
                      <div className="i-mut" style={{ fontSize: 11 }}>Runtime security for AI agents</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>Traction snapshot</div>
                      <div className="i-mut" style={{ fontSize: 11 }}>As of {date}</div>
                      <div className="i-mut" style={{ fontSize: 10 }}>{scopeText}</div>
                    </div>
                  </div>
                  {P.kpis}
                  {P.highlights}
                  <div className="i-grid i-g2">{P.funnel}{P.signups}</div>
                  {P.decEarly}
                </div>
              </div>
              <div className="i-pg">
                <div className="i-col">
                  <div className="i-ph">
                    <div style={{ fontSize: 16, fontWeight: 700 }}>Aegisora</div>
                    <div className="i-mut" style={{ fontSize: 11 }}>Traction snapshot, as of {date}</div>
                  </div>
                  <div className="i-grid i-g2">{P.mix}{P.actions}</div>
                  <div className="i-grid i-g2">{P.weekly}{P.agents}</div>
                  <div className="i-grid i-g2">{P.approvals}{P.incidents}</div>
                  {P.totals}
                  {P.voices}
                  {P.notes}
                </div>
              </div>
              <div className="i-foot">
                <span>Aegisora - aegisora.org - Confidential</span>
                <span>Source: production database, {date}</span>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}