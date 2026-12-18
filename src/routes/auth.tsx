import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { sendPhoneOtp, verifyPhoneOtp } from "@/lib/phone-auth";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Join Ludo Royale" },
      { name: "description", content: "Register with your name and phone number. Sign in securely with an SMS OTP." },
      { property: "og:title", content: "Join Ludo Royale" },
      { property: "og:description", content: "Join Ludo Royale using your phone number and SMS OTP." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Auth,
});
function Auth() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [sentPhone, setSentPhone] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user) void navigate({ to: "/lobby", replace: true });
      else setReady(true);
    }).catch(() => setReady(true));
  }, [navigate]);
  async function requestOtp(event?: FormEvent) {
    event?.preventDefault();
    setBusy(true);
    setError("");
    try {
      setSentPhone(await sendPhoneOtp(phone, mode === "register" ? name : undefined));
      setOtp("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "OTP nahi bhej paye. Dobara try karein.");
    } finally {
      setBusy(false);
    }
  }
  async function verify(event: FormEvent) {
    event.preventDefault();
    if (!sentPhone) return;
    setBusy(true);
    setError("");
    try {
      await verifyPhoneOtp(sentPhone, otp);
      await navigate({ to: "/lobby", replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "OTP verify nahi hua. Dobara try karein.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-5 py-12">
      <Link to="/">
        <Logo />
      </Link>
      <div className="mt-9 w-full max-w-md rounded-3xl border-2 border-border bg-card p-8 shadow-card">
        <span className="text-4xl" aria-hidden="true">
          🎲
        </span>
        <h1 className="mt-4 text-3xl font-semibold">{sentPhone ? "OTP verify karein" : mode === "register" ? "Apna account banayein" : "Ludo Royale mein login"}</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          {sentPhone ? `SMS OTP ${sentPhone} par bheja gaya hai. OTP verify hone ke baad hi login hoga.` : "Mobile number se login karein. Naye user naam aur number dekar register karein."}
        </p>
        {!sentPhone ? (
          <>
            <div className="mt-6 grid grid-cols-2 gap-2" aria-label="Login ya registration">
              <Button variant={mode === "login" ? "default" : "outline"} disabled={busy} aria-pressed={mode === "login"} onClick={() => { setMode("login"); setError(""); }}>Login</Button>
              <Button variant={mode === "register" ? "default" : "outline"} disabled={busy} aria-pressed={mode === "register"} onClick={() => { setMode("register"); setError(""); }}>Register</Button>
            </div>
            <form onSubmit={requestOtp} className="mt-5 grid gap-4">
              {mode === "register" && <label className="grid gap-2 text-sm font-semibold" htmlFor="register-name">Aapka naam
                <input id="register-name" autoComplete="name" required minLength={2} maxLength={24} disabled={busy} value={name} onChange={(e) => setName(e.target.value)} className="h-12 w-full rounded-xl border-2 border-input bg-background px-3" />
              </label>}
              <label className="grid gap-2 text-sm font-semibold" htmlFor="phone-number">Mobile number
                <input id="phone-number" type="tel" autoComplete="tel" required disabled={busy} placeholder="9876543210" value={phone} onChange={(e) => setPhone(e.target.value)} aria-describedby="phone-help" className="h-12 w-full rounded-xl border-2 border-input bg-background px-3" />
              </label>
              <p id="phone-help" className="text-xs text-muted-foreground">India: 10-digit number (+91 apne aap judega). Doosre desh: country code ke saath, jaise +44…</p>
              <Button type="submit" size="xl" disabled={!ready || busy}>{busy ? "OTP bhej rahe hain…" : "OTP bhejein"}</Button>
            </form>
          </>
        ) : (
          <form onSubmit={verify} className="mt-7 grid gap-4">
            <label className="grid gap-2 text-sm font-semibold" htmlFor="sms-otp">SMS OTP
              <input id="sms-otp" type="text" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{4,8}" minLength={4} maxLength={8} disabled={busy} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} className="h-12 w-full rounded-xl border-2 border-input bg-background px-3 text-center text-xl tracking-widest" />
            </label>
            <Button type="submit" size="xl" disabled={busy}>{busy ? "Verify kar rahe hain…" : "OTP verify karke login karein"}</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void requestOtp()}>OTP dobara bhejein</Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => { setSentPhone(null); setOtp(""); setError(""); }}>Number badlein</Button>
          </form>
        )}
        {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
        <p className="mt-6 text-center text-xs leading-relaxed text-muted-foreground">
          Free coins only. No cash value, deposits or withdrawals.
        </p>
      </div>
      <Link to="/" className="mt-6 text-sm font-semibold text-muted-foreground">
        ← Back to home
      </Link>
    </div>
  );
}
