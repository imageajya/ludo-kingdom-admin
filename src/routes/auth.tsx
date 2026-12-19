import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type FormEvent } from "react";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  finishPhoneLogin,
  loginOtp,
  loginProblem,
  normalizePhone,
  registrationName,
} from "@/lib/phone-auth";
import { completePhoneLoginFn, requestLoginOtpFn } from "@/lib/phone-login.functions";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Join Ludo Royale" },
      {
        name: "description",
        content: "Register with your name and phone number. Sign in securely with an SMS OTP.",
      },
      { property: "og:title", content: "Join Ludo Royale" },
      {
        property: "og:description",
        content: "Join Ludo Royale using your phone number and SMS OTP.",
      },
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

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const invite = params.get("invite") || params.get("ref");
    if (invite) {
      localStorage.setItem("ludo_ref", invite);
      setMode("register");
    } else if (params.get("mode") === "register") {
      setMode("register");
    }
  }, []);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState<{ phone: string; challengeId: string; name?: string } | null>(
    null,
  );
  const sentPhone = sent ? `+91 ${sent.phone}` : null;
  const sendOtp = useServerFn(requestLoginOtpFn);
  const completeLogin = useServerFn(completePhoneLoginFn);
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    void supabase.auth
      .getUser()
      .then(({ data }) => {
        if (data.user) void navigate({ to: "/lobby", replace: true });
        else setReady(true);
      })
      .catch(() => setReady(true));
  }, [navigate]);
  async function requestOtp(event?: FormEvent) {
    event?.preventDefault();
    setBusy(true);
    setError("");
    try {
      const number = sent ? sent.phone : normalizePhone(phone);
      const registering = sent ? sent.name !== undefined : mode === "register";
      const playerName = sent ? sent.name : registering ? registrationName(name) : undefined;
      const result = await sendOtp({ data: { phone: number, registering } });
      if (!result.sent) {
        setError(loginProblem(result.reason, result.retryAfter));
        return;
      }
      setSent({
        phone: number,
        challengeId: result.challengeId,
        ...(playerName !== undefined ? { name: playerName } : {}),
      });
      setOtp("");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not send the OTP. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function verify(event: FormEvent) {
    event.preventDefault();
    if (!sent) return;
    setBusy(true);
    setError("");
    try {
      const result = await completeLogin({
        data: {
          phone: sent.phone,
          challengeId: sent.challengeId,
          code: loginOtp(otp),
          ...(sent.name !== undefined ? { name: sent.name } : {}),
        },
      });
      if (!result.ok) {
        setError(loginProblem(result.reason));
        return;
      }
      await finishPhoneLogin(result.tokenHash);
      await navigate({ to: "/lobby", replace: true });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not verify the OTP. Please try again.",
      );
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
        <h1 className="mt-4 text-3xl font-semibold">
          {sentPhone
            ? "Verify your OTP"
            : mode === "register"
              ? "Create your account"
              : "Log in to Ludo Royale"}
        </h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          {sentPhone
            ? `An SMS OTP has been sent to ${sentPhone}. Verify it to log in.`
            : "Log in with your mobile number. New players can register with their name and mobile number."}
        </p>
        {!sentPhone ? (
          <>
            <div className="mt-6 grid grid-cols-2 gap-2" aria-label="Login or registration">
              <Button
                variant={mode === "login" ? "default" : "outline"}
                disabled={busy}
                aria-pressed={mode === "login"}
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
              >
                Login
              </Button>
              <Button
                variant={mode === "register" ? "default" : "outline"}
                disabled={busy}
                aria-pressed={mode === "register"}
                onClick={() => {
                  setMode("register");
                  setError("");
                }}
              >
                Register
              </Button>
            </div>
            <form onSubmit={requestOtp} className="mt-5 grid gap-4">
              {mode === "register" && (
                <label className="grid gap-2 text-sm font-semibold" htmlFor="register-name">
                  Your name
                  <input
                    id="register-name"
                    autoComplete="name"
                    required
                    minLength={2}
                    maxLength={24}
                    disabled={busy}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="h-12 w-full rounded-xl border-2 border-input bg-background px-3"
                  />
                </label>
              )}
              <label className="grid gap-2 text-sm font-semibold" htmlFor="phone-number">
                Mobile number
                <input
                  id="phone-number"
                  type="tel"
                  autoComplete="tel"
                  required
                  disabled={busy}
                  placeholder="9876543210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  aria-describedby="phone-help"
                  className="h-12 w-full rounded-xl border-2 border-input bg-background px-3"
                />
              </label>
              <p id="phone-help" className="text-xs text-muted-foreground">
                Enter a 10-digit Indian mobile number. Your OTP will arrive by SMS.
              </p>
              <Button type="submit" size="xl" disabled={!ready || busy}>
                {busy ? "Sending OTP…" : "Send OTP"}
              </Button>
            </form>
          </>
        ) : (
          <form onSubmit={verify} className="mt-7 grid gap-4">
            <label className="grid gap-2 text-sm font-semibold" htmlFor="sms-otp">
              SMS OTP
              <input
                id="sms-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                pattern="[0-9]{6}"
                minLength={6}
                maxLength={6}
                disabled={busy}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                className="h-12 w-full rounded-xl border-2 border-input bg-background px-3 text-center text-xl tracking-widest"
              />
            </label>
            <Button type="submit" size="xl" disabled={busy}>
              {busy ? "Verifying…" : "Verify OTP and log in"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void requestOtp()}
            >
              Resend OTP
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setSent(null);
                setOtp("");
                setError("");
              }}
            >
              Change number
            </Button>
          </form>
        )}
        {error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        )}
        <p className="mt-6 text-center text-xs leading-relaxed text-muted-foreground">
          KYC verification is required after sign-in before placing bets.
        </p>
      </div>
      <Link to="/" className="mt-6 text-sm font-semibold text-muted-foreground">
        ← Back to home
      </Link>
    </div>
  );
}
