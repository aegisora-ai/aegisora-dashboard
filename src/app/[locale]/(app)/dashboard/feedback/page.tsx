"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { btnPrimary } from "@/lib/ui";

const KINDS = [
  { v: "praise", label: "Something I like" },
  { v: "problem", label: "Something is wrong" },
  { v: "idea", label: "An idea or request" },
] as const;

export default function FeedbackPage() {
  const [kind, setKind] = useState<"praise" | "problem" | "idea">("problem");
  const [message, setMessage] = useState("");
  const [canQuote, setCanQuote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await createClient().from("feedback").insert({ kind, message: message.trim(), can_quote: canQuote });
    setBusy(false);
    if (err) { setError(err.message); return; }
    setDone(true);
    setMessage("");
  }

  return (
    <div className="mx-auto max-w-xl py-8">
      <h1 className="text-2xl font-semibold tracking-tight">Your feedback</h1>
      <p className="mt-2 text-sm text-muted-foreground">Good or bad, it helps a lot. I read every message.</p>
      {done ? <p role="status" className="mt-5 rounded-sm border border-border px-3 py-2 text-sm">Thank you, received.</p> : null}
      {error ? <p role="alert" className="mt-5 rounded-sm border border-block/30 bg-block-muted px-3 py-2 text-xs text-block">{error}</p> : null}
      <form onSubmit={submit} className="mt-6 space-y-4">
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <label key={k.v} className="flex cursor-pointer items-center gap-2 rounded-sm border border-border px-3 py-2 text-sm">
              <input type="radio" name="kind" checked={kind === k.v} onChange={() => setKind(k.v)} />
              {k.label}
            </label>
          ))}
        </div>
        <textarea value={message} onChange={(e) => { setMessage(e.target.value); setDone(false); }} rows={6} maxLength={4000} className="w-full rounded-sm border border-border bg-transparent p-3 text-sm" placeholder="Tell me what happened or what you need" />
        <label className="flex items-start gap-3 text-sm leading-5">
          <input type="checkbox" checked={canQuote} onChange={(e) => setCanQuote(e.target.checked)} className="mt-0.5 size-4" />
          <span>You may quote this message anonymously (for example in investor material).</span>
        </label>
        <button type="submit" disabled={busy || message.trim().length < 3} className={`${btnPrimary} disabled:opacity-50`}>{busy ? "Sending..." : "Send feedback"}</button>
      </form>
    </div>
  );
}