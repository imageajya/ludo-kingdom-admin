import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, Swords, Trophy, Users, ShieldCheck } from "lucide-react";

import { Logo } from "@/components/Logo";
import { LudoBoard } from "@/components/ludo/LudoBoard";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ludo Royale — Your next rival awaits" },
      {
        name: "description",
        content:
          "Find a rival for a 1v1 Ludo match. Create a challenge, share your room code and compete with free coins.",
      },
      { property: "og:title", content: "Ludo Royale — Your next rival awaits" },
      { property: "og:description", content: "1v1 Ludo challenges. Free coins. Real competition." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function Home() {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-6">
        <Link to="/">
          <Logo />
        </Link>
        <div className="flex items-center gap-5">
          <a
            href="#how-it-works"
            className="hidden text-sm font-bold text-muted-foreground sm:block"
          >
            How it works
          </a>
          <Button asChild variant="outline" className="rounded-full border-2 px-5">
            <Link to="/auth">
              Sign in <ArrowRight />
            </Link>
          </Button>
        </div>
      </header>
      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-12 md:grid-cols-2 md:pb-24 md:pt-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-ludo-green bg-ludo-green-soft px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider">
              <span className="size-2 rounded-full bg-ludo-green" /> Free coins. Real competition.
            </span>
            <h1 className="mt-6 text-5xl font-semibold leading-[1.08] sm:text-6xl lg:text-7xl">
              Your next rival
              <br /> <span className="text-primary">awaits.</span>
            </h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-muted-foreground">
              A little luck. A lot of rivalry. Find your opponent, share a room code, and take on a
              1v1 Ludo challenge.
            </p>
            <Button asChild variant="pop" size="xl" className="mt-8">
              <Link to="/lobby">
                Find a rival <ArrowRight />
              </Link>
            </Button>
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs font-bold text-muted-foreground">
              <span className="flex items-center gap-1">
                <Check className="size-4 text-ludo-green" /> No real money
              </span>
              <span className="flex items-center gap-1">
                <Check className="size-4 text-ludo-green" /> 1v1 matches
              </span>
              <span className="flex items-center gap-1">
                <Check className="size-4 text-ludo-green" /> Free to join
              </span>
            </div>
          </div>
          <div className="relative rounded-[3rem] bg-hero px-10 py-12">
            <span className="absolute -left-1 top-6 z-10 -rotate-6 rounded-2xl border-2 border-board-line bg-card px-4 py-2 font-display text-sm shadow-card">
              Game on. 🎲
            </span>
            <div className="rotate-6">
              <LudoBoard
                tokens={{
                  red: [8, -1, -1, -1],
                  green: [4, -1, -1, -1],
                  yellow: [13, -1, -1, -1],
                  blue: [2, -1, -1, -1],
                }}
                className="w-full drop-shadow-xl"
              />
            </div>
            <span className="absolute -bottom-1 right-0 -rotate-3 rounded-2xl border-2 border-board-line bg-ludo-yellow-soft px-5 py-3 font-display text-base shadow-card">
              One rival. One winner.
            </span>
          </div>
        </section>
        <section id="how-it-works" className="border-y-2 border-border bg-card py-16">
          <div className="mx-auto max-w-6xl px-5">
            <div className="text-center">
              <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-primary">
                Less waiting. More playing.
              </span>
              <h2 className="mt-3 text-3xl font-semibold sm:text-4xl">
                Three steps to your next match
              </h2>
              <p className="mt-3 text-muted-foreground">
                We connect the players. You play in your favourite Ludo app.
              </p>
            </div>
            <div className="mt-10 grid gap-5 sm:grid-cols-3">
              {[
                {
                  n: "01",
                  title: "Set your challenge",
                  text: "Choose an amount from 50 free coins and add your Ludo room code.",
                  icon: Swords,
                  color: "bg-ludo-yellow-soft",
                },
                {
                  n: "02",
                  title: "Meet your rival",
                  text: "Another player accepts. Both players' coins are held safely for the match.",
                  icon: Users,
                  color: "bg-ludo-green-soft",
                },
                {
                  n: "03",
                  title: "Play. Report. Celebrate.",
                  text: "Join the room in your Ludo app, play your match and submit the result here.",
                  icon: Trophy,
                  color: "bg-ludo-blue-soft",
                },
              ].map((step) => (
                <article
                  key={step.n}
                  className="rounded-3xl border-2 border-border bg-background p-6"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`flex size-12 items-center justify-center rounded-2xl ${step.color}`}
                    >
                      <step.icon className="size-6" />
                    </span>
                    <span className="font-display text-3xl text-border">{step.n}</span>
                  </div>
                  <h3 className="mt-5 text-xl font-semibold">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section className="mx-auto flex max-w-6xl flex-col items-center gap-5 px-5 py-14 text-center">
          <ShieldCheck className="size-9 text-primary" />
          <h2 className="text-3xl font-semibold">Just the fun. None of the stakes.</h2>
          <p className="max-w-xl text-muted-foreground">
            Our coins are completely free and have no cash value. No deposits, no withdrawals, no
            real-money gambling. Just friendly competition.
          </p>
          <Button asChild variant="pop" size="xl">
            <Link to="/auth">
              Join Ludo Royale <ArrowRight />
            </Link>
          </Button>
        </section>
      </main>
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 border-t-2 border-border px-5 py-6">
        <Logo className="text-base" />
        <p className="text-xs text-muted-foreground">
          Play fair. Have fun. · Ludo Royale is not affiliated with any Ludo app.
        </p>
      </footer>
    </div>
  );
}
