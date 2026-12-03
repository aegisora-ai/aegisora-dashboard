"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { btnPrimary } from "@/lib/ui";

export function MfaInline({ onDone }: { onDone: () => void }) {
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      const sb = createClient();
      const { data: list, error: listError } = await sb.auth.mfa.listFactors();
      if (listError) { setError(listError.message); setReady(true); return; }
      const verified = list?.totp?.[0];
      if (verified) { setFactorId(verified.id); setReady(true); return; }
      for (const f of list?.all ?? []) {
        if (f.factor_type === "totp" && f.status !== "verified") await sb.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error: enrollError } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "Aegisora " + Date.now() });
      if (enrollError || !data) { setError(enrollError?.message ?? "Could not start setup."); setReady(true); return; }
      setFactorId(data.id);
      setQr(data.totp.qr_code);
      setSecret(data.totp.secret);
      setReady(true);
    })();
  }, []);

  async function verify() {
    if (!factorId) return;
    setBusy(true);
    setError(null);
    const { error: verifyError } = await createClient().auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    setBusy(false);
    if (verifyError) { setError(verifyError.message); return; }
    onDone();
  }

  if (!ready) return <p role="status" className="mt-4 text-sm text-muted-foreground">Preparing...</p>;

  return (
    <div className="mt-4 space-y-4">
      {qr ? (
        <div className="flex flex-wrap items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="Authenticator QR code" width={152} height={152} className="rounded-sm bg-white p-2" />
          <div className="text-xs text-muted-foreground">
            <p>1. Open an authenticator app (Google Authenticator, 1Password, Authy).</p>
            <p className="mt-1">2. Scan the code, or enter this key by hand:</p>
            <p className="mt-1 break-all font-mono text-foreground">{secret}</p>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Enter the 6-digit code from your authenticator app.</p>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="mfa-code">6-digit code</Label>
        <Input id="mfa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
      </div>
      {error ? <p role="alert" className="text-xs text-block">{error}</p> : null}
      <button type="button" onClick={() => void verify()} disabled={busy || code.length !== 6 || !factorId} className={`${btnPrimary} disabled:opacity-50`}>
        {busy ? "Checking..." : "Confirm"}
      </button>
    </div>
  );
}