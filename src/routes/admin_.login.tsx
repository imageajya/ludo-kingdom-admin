import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { loginAdmin, requestAdminPassword, updateAdminPassword } from "@/lib/admin-auth";

export const Route = createFileRoute("/admin_/login")({
  validateSearch: z.object({ mode: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Admin login — Ludo Royale" },
      {
        name: "description",
        content: "Email and password sign-in for authorized Ludo Royale administrators.",
      },
      { property: "og:title", content: "Ludo Royale admin login" },
      { property: "og:description", content: "Sign in to manage Ludo Royale." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminLogin,
});

function AdminLogin() {
  const { mode } = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const resetting = mode === "reset";
  useEffect(() => {
    setReady(true);
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    await queryClient.cancelQueries();
    queryClient.clear();
    try {
      if (resetting) await updateAdminPassword(password);
      else await loginAdmin(email, password);
      setPassword("");
      await navigate({ to: "/admin", replace: true });
    } catch (cause) {
      setPassword("");
      setError(cause instanceof Error ? cause.message : "Could not log in. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function sendPasswordLink() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (!email.trim()) throw new Error("Enter your admin email first.");
      await requestAdminPassword(email, `${window.location.origin}/admin/login?mode=reset`);
      setNotice(
        "If password reset is available for this email, you will receive a link. Check your inbox and spam folder.",
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send the link.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-5 py-12">
      <Link to="/">
        <Logo />
      </Link>
      <section className="mt-9 w-full max-w-md rounded-3xl border-2 border-border bg-card p-8 shadow-card">
        <p className="text-sm font-bold uppercase tracking-widest text-primary">Admin access</p>
        <h1 className="mt-4 text-3xl font-semibold">
          {resetting ? "Set your admin password" : "Admin login"}
        </h1>
        <p className="mt-3 text-muted-foreground">
          {resetting
            ? "After opening the link in your email, save your new password."
            : "For admin accounts only. Players should log in with their mobile number and OTP."}
        </p>
        <form className="mt-6 grid gap-4" onSubmit={submit}>
          {!resetting && (
            <label htmlFor="admin-email" className="grid gap-2 text-sm font-semibold">
              Admin email
              <input
                id="admin-email"
                type="email"
                autoComplete="username"
                required
                value={email}
                disabled={busy}
                onChange={(e) => setEmail(e.target.value)}
                className="h-12 w-full rounded-xl border-2 border-input bg-background px-3"
              />
            </label>
          )}
          <label htmlFor="admin-password" className="grid gap-2 text-sm font-semibold">
            {resetting ? "New password" : "Password"}
            <input
              id="admin-password"
              type="password"
              autoComplete={resetting ? "new-password" : "current-password"}
              required
              minLength={resetting ? 12 : 1}
              value={password}
              disabled={busy}
              onChange={(e) => setPassword(e.target.value)}
              className="h-12 w-full rounded-xl border-2 border-input bg-background px-3"
            />
          </label>
          {resetting && (
            <p className="text-xs text-muted-foreground">
              Use a unique password with at least 12 characters.
            </p>
          )}
          <Button type="submit" size="xl" disabled={!ready || busy}>
            {busy ? "Please wait…" : resetting ? "Save password" : "Log in as admin"}
          </Button>
        </form>
        {!resetting && (
          <Button
            className="mt-3 w-full"
            variant="outline"
            disabled={!ready || busy}
            onClick={() => void sendPasswordLink()}
          >
            Set / reset password
          </Button>
        )}
        {error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="mt-4 text-sm text-muted-foreground">
            {notice}
          </p>
        )}
        <p className="mt-5 text-xs text-muted-foreground">
          Opening this page does not grant admin access. Your account permissions are checked for
          every admin action.
        </p>
      </section>
      <Link to="/auth" className="mt-6 text-sm font-semibold text-muted-foreground">
        ← Player login
      </Link>
    </div>
  );
}
