import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { toast } from "sonner";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Join Ludo Royale" },
      { name: "description", content: "Sign in to challenge a rival with free coins." },
      { property: "og:title", content: "Join Ludo Royale" },
      { property: "og:description", content: "Sign in and find your next rival." },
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
  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user) void navigate({ to: "/lobby", replace: true });
      else setReady(true);
    });
  }, [navigate]);
  async function signIn(provider: "google" | "lovable") {
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: window.location.origin,
      });
      if (result.error) throw result.error;
      if (!result.redirected) void navigate({ to: "/lobby" });
    } catch {
      toast.error("Sign-in didn't complete. Please try again.");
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
        <h1 className="mt-4 text-3xl font-semibold">Welcome to the game.</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          Sign in to find a rival, create a challenge and track your free coins.
        </p>
        <div className="mt-7 grid gap-3">
          <Button
            variant="outline"
            size="xl"
            disabled={!ready || busy}
            onClick={() => signIn("google")}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
            Continue with Google
          </Button>
          <Button
            variant="outline"
            size="xl"
            disabled={!ready || busy}
            onClick={() => signIn("lovable")}
          >
            <LovableMark />
            Continue with Lovable
          </Button>
        </div>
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
