import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import { blackSmsSettingsQuery, settingsQuery } from "@/lib/queries";
import { updateSettingsFn } from "@/lib/admin.functions";
import {
  saveBlackSmsSettingsFn,
  sendBlackSmsOtpFn,
  verifyBlackSmsOtpFn,
} from "@/lib/blacksms.functions";
import { getMxPaySettingsFn, saveMxPaySettingsFn } from "@/lib/mxpay.functions";
import { getTelegramKycSettingsFn, saveTelegramKycSettingsFn } from "@/lib/kyc.functions";
import { getGameCatalogFn, saveGameCatalogFn } from "@/lib/game-types.functions";
import { gameCategories } from "@/lib/game-types";
import { getWithdrawalSettingsFn, saveWithdrawalSettingsFn } from "@/lib/withdrawals.functions";
export const Route = createFileRoute("/_authenticated/admin/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Ludo Royale admin" },
      {
        name: "description",
        content:
          "Set minimum bet, commission, welcome bonus, announcements and BlackSMS delivery settings.",
      },
      { property: "og:title", content: "Ludo Royale settings" },
      { property: "og:description", content: "Site and BlackSMS delivery settings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(settingsQuery),
      context.queryClient.ensureQueryData(blackSmsSettingsQuery),
    ]),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: Settings,
});
function Settings() {
  const { data: s } = useSuspenseQuery(settingsQuery);
  const qc = useQueryClient();
  const save = useServerFn(updateSettingsFn);
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: () => {
      toast.success("Settings saved");
      void qc.invalidateQueries();
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <div className="max-w-2xl">
      <h2 className="text-2xl font-semibold">Site settings</h2>
      <form
        className="mt-5 grid gap-5 rounded-3xl border-2 border-border bg-card p-6"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          mutation.mutate({
            data: {
              minBet: Number(f.get("minBet")),
              commissionPercent: Number(f.get("commission")),
              signupBonus: Number(f.get("bonus")),
              announcement: String(f.get("announcement") ?? ""),
              adminWhatsapp: String(f.get("adminWhatsapp") ?? ""),
            },
          });
        }}
      >
        <div>
          <label htmlFor="minBet" className="text-sm font-bold">
            Minimum bet (coins)
          </label>
          <Input
            id="minBet"
            name="minBet"
            type="number"
            min={50}
            max={1000000}
            defaultValue={s.min_bet}
            required
            className="mt-2"
          />
          <p className="mt-1 text-xs text-muted-foreground">Never less than 50 coins.</p>
        </div>
        <div>
          <label htmlFor="commission" className="text-sm font-bold">
            Platform commission (%)
          </label>
          <Input
            id="commission"
            name="commission"
            type="number"
            min={0}
            max={50}
            defaultValue={s.house_cut_percent}
            required
            className="mt-2"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Deducted from both players' combined amount when a winner is paid.
          </p>
        </div>
        <div>
          <label htmlFor="bonus" className="text-sm font-bold">
            Welcome bonus (free coins)
          </label>
          <Input
            id="bonus"
            name="bonus"
            type="number"
            min={0}
            max={1000000}
            defaultValue={s.signup_bonus}
            required
            className="mt-2"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            New players receive this when they join.
          </p>
        </div>
        <div>
          <label htmlFor="announcement" className="text-sm font-bold">
            Lobby announcement
          </label>
          <Input
            id="announcement"
            name="announcement"
            maxLength={200}
            defaultValue={s.announcement}
            className="mt-2"
          />
        </div>
        <div>
          <label htmlFor="adminWhatsapp" className="text-sm font-bold">
            Admin WhatsApp number
          </label>
          <Input
            id="adminWhatsapp"
            name="adminWhatsapp"
            type="tel"
            pattern="[6-9][0-9]{9}"
            maxLength={10}
            required
            defaultValue={s.admin_whatsapp}
            className="mt-2"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Public contact number, shown on the home page and lobby.
          </p>
        </div>
        <Button variant="pop" size="xl" disabled={mutation.isPending}>
          Save settings
        </Button>
      </form>
      <BlackSmsSettings />
    </div>
  );
}

function BlackSmsSettings() {
  const { data: settings } = useSuspenseQuery(blackSmsSettingsQuery);
  const qc = useQueryClient();
  const form = useRef<HTMLFormElement>(null);
  const save = useServerFn(saveBlackSmsSettingsFn);
  const send = useServerFn(sendBlackSmsOtpFn);
  const verify = useServerFn(verifyBlackSmsOtpFn);
  const [challenge, setChallenge] = useState<{ id: string; phone: string } | null>(null);
  const [notice, setNotice] = useState("");
  const saveMutation = useMutation({
    mutationFn: save,
    gcTime: 0,
    onSuccess: () => {
      // Do not keep submitted credentials in the form or mutation cache.
      form.current?.reset();
      saveMutation.reset();
      toast.success("BlackSMS settings saved");
      void qc.invalidateQueries({ queryKey: blackSmsSettingsQuery.queryKey });
    },
    onError: () => {
      const field = form.current?.elements.namedItem("smsApiKey");
      if (field instanceof HTMLInputElement) field.value = "";
      saveMutation.reset();
      toast.error("Could not save BlackSMS settings. Check your admin access and try again.");
    },
  });
  const sendMutation = useMutation({
    mutationFn: send,
    onSuccess: (result) => {
      if (!result.sent) {
        setNotice(`Too many requests. Try again in ${result.retryAfter} seconds.`);
        return;
      }
      setChallenge({ id: result.challengeId, phone: result.phone });
      setNotice(
        "BlackSMS accepted the request. Enter the code received on your phone within 5 minutes.",
      );
    },
    onError: (error) => setNotice(error.message),
  });
  const verifyMutation = useMutation({
    mutationFn: verify,
    gcTime: 0,
    onSuccess: (result) => {
      setNotice(
        result.verified
          ? "Phone verified. This test does not sign in a user or grant access."
          : "Code incorrect, expired, already used, or attempts exhausted. Request a new code later.",
      );
      if (result.verified) setChallenge(null);
      verifyMutation.reset();
    },
    onError: (error) => {
      setNotice(error.message);
      verifyMutation.reset();
    },
  });
  return (
    <section className="mt-8" aria-labelledby="blacksms-heading">
      <h2 id="blacksms-heading" className="text-2xl font-semibold">
        BlackSMS settings
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Only admins can change these settings. Saved API keys are encrypted and never displayed.
      </p>
      <form
        ref={form}
        className="mt-5 grid gap-5 rounded-3xl border-2 border-border bg-card p-6"
        onSubmit={(event) => {
          event.preventDefault();
          const input = new FormData(event.currentTarget);
          const apiKey = String(input.get("smsApiKey") ?? "").trim();
          saveMutation.mutate({
            data: {
              senderId: String(input.get("smsSender") ?? ""),
              route: Number(input.get("smsRoute")),
              ...(apiKey ? { apiKey } : {}),
            },
          });
        }}
      >
        <div>
          <label htmlFor="smsSender" className="text-sm font-bold">
            BlackSMS sender ID
          </label>
          <Input
            id="smsSender"
            name="smsSender"
            defaultValue={settings.senderId}
            required
            maxLength={64}
            pattern="[A-Za-z0-9_-]+"
            className="mt-2"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Enter your approved BlackSMS sender ID.
          </p>
        </div>
        <div>
          <label htmlFor="smsRoute" className="text-sm font-bold">
            BlackSMS route
          </label>
          <Input
            id="smsRoute"
            name="smsRoute"
            type="number"
            min={1}
            max={9}
            step={1}
            required
            defaultValue={settings.route}
            className="mt-2"
          />
        </div>
        <div>
          <label htmlFor="smsApiKey" className="text-sm font-bold">
            New BlackSMS API key
          </label>
          <Input
            id="smsApiKey"
            name="smsApiKey"
            type="password"
            autoComplete="new-password"
            maxLength={2048}
            required={!settings.keyConfigured}
            className="mt-2"
            aria-describedby="sms-key-help"
          />
          <p id="sms-key-help" className="mt-1 text-xs text-muted-foreground">
            {settings.keyConfigured
              ? "API key is configured. Leave blank to keep it, or enter a new key to replace it."
              : "No API key configured. Enter your BlackSMS API key here, not in chat."}
          </p>
        </div>
        <Button type="submit" variant="pop" size="xl" disabled={saveMutation.isPending}>
          {saveMutation.isPending ? "Saving BlackSMS settings…" : "Save BlackSMS settings"}
        </Button>
      </form>
      <div className="mt-5 rounded-3xl border-2 border-border bg-card p-6">
        <h3 className="font-semibold">Test BlackSMS verification</h3>
        <p className="mt-2 text-sm text-muted-foreground">
          Signed-in test only, not a replacement for registration or login. BlackSMS may charge for
          each SMS. Limits: 60 seconds between sends, 5 per phone/hour, 20 per address/hour and 5
          guesses per code.
        </p>
        <form
          className="mt-4 grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            setChallenge(null);
            setNotice("");
            sendMutation.mutate({
              data: { phone: String(data.get("testPhone") ?? "").replace(/[\s()-]/g, "") },
            });
          }}
        >
          <label htmlFor="smsTestPhone" className="text-sm font-bold">
            Test mobile number
          </label>
          <Input
            id="smsTestPhone"
            name="testPhone"
            type="tel"
            required
            pattern="(\+91)?[6-9][0-9]{9}"
            maxLength={13}
          />
          <Button
            type="submit"
            variant="outline"
            disabled={
              !settings.keyConfigured ||
              !settings.senderId ||
              sendMutation.isPending ||
              verifyMutation.isPending
            }
          >
            {sendMutation.isPending ? "Sending test OTP…" : "Send test OTP"}
          </Button>
        </form>
        {challenge && (
          <form
            className="mt-4 grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const input = new FormData(event.currentTarget);
              verifyMutation.mutate({
                data: {
                  phone: challenge.phone,
                  challengeId: challenge.id,
                  code: String(input.get("testOtp") ?? ""),
                },
              });
              event.currentTarget.reset();
            }}
          >
            <label htmlFor="smsTestOtp" className="text-sm font-bold">
              Test OTP
            </label>
            <Input
              id="smsTestOtp"
              name="testOtp"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              minLength={6}
              maxLength={6}
              required
            />
            <Button type="submit" disabled={verifyMutation.isPending}>
              {verifyMutation.isPending ? "Verifying test OTP…" : "Verify test OTP"}
            </Button>
          </form>
        )}
        {notice && (
          <p role="status" className="mt-4 text-sm">
            {notice}
          </p>
        )}
      </div>
      <MxPaySection />
      <WithdrawalFeeSection />
      <TelegramKycSection />
      <GameCatalogSection />
    </section>
  );
}

function GameCatalogSection() {
  const qc = useQueryClient();
  const [categoryId, setCategoryId] = useState("classic");
  const [gameName, setGameName] = useState("");
  const [gameNote, setGameNote] = useState("");

  const { data: categories } = useQuery({
    queryKey: ["game-catalog"],
    queryFn: () => getGameCatalogFn(),
    initialData: gameCategories,
  });

  const saveMutation = useMutation({
    mutationFn: (next: typeof categories) => saveGameCatalogFn({ data: { categories: next } }),
    onSuccess: () => {
      toast.success("Game catalog updated");
      setGameName("");
      setGameNote("");
      void qc.invalidateQueries({ queryKey: ["game-catalog"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not update games."),
  });

  return (
    <div className="mt-10">
      <h2 className="text-2xl font-semibold">Game Catalog (Add / Remove)</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Add new games or remove existing games from the catalog.
      </p>

      <form
        className="mt-5 grid gap-3 rounded-3xl border-2 border-border bg-card p-6 sm:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = gameName.trim();
          if (!trimmed) return;
          const next = categories.map((cat) =>
            cat.id === categoryId
              ? {
                  ...cat,
                  games: [
                    ...cat.games,
                    { name: trimmed, ...(gameNote.trim() ? { note: gameNote.trim() } : {}) },
                  ],
                }
              : cat,
          );
          saveMutation.mutate(next);
        }}
      >
        <select
          aria-label="Category"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="rounded-xl border-2 border-border bg-background px-3 py-2 text-sm"
        >
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <Input
          value={gameName}
          onChange={(e) => setGameName(e.target.value)}
          placeholder="Game name"
          required
        />
        <div className="flex gap-2">
          <Input
            value={gameNote}
            onChange={(e) => setGameNote(e.target.value)}
            placeholder="Note (optional)"
          />
          <Button type="submit" disabled={saveMutation.isPending}>
            Add
          </Button>
        </div>
      </form>

      <div className="mt-4 space-y-3 rounded-3xl border-2 border-border bg-card p-6">
        {categories.map((cat) => (
          <div key={cat.id}>
            <p className="text-sm font-bold">{cat.name}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {cat.games.map((g) => (
                <span
                  key={g.name}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1 text-xs"
                >
                  {g.name}
                  <button
                    type="button"
                    className="font-bold text-destructive hover:underline"
                    disabled={saveMutation.isPending}
                    onClick={() => {
                      const next = categories.map((c) =>
                        c.id === cat.id
                          ? { ...c, games: c.games.filter((item) => item.name !== g.name) }
                          : c,
                      );
                      saveMutation.mutate(next);
                    }}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TelegramKycSection() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["admin", "telegram-kyc-settings"],
    queryFn: () => getTelegramKycSettingsFn(),
  });
  const saveMutation = useMutation({
    mutationFn: (input: { chatId: string; botToken?: string }) =>
      saveTelegramKycSettingsFn({ data: input }),
    onSuccess: () => {
      toast.success("Telegram KYC bot settings saved");
      void qc.invalidateQueries({ queryKey: ["admin", "telegram-kyc-settings"] });
    },
    onError: (e) => {
      toast.error(e instanceof Error ? e.message : "Could not save Telegram settings.");
    },
  });

  return (
    <div className="mt-10">
      <h2 className="text-2xl font-semibold">Telegram KYC Bot</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        KYC photos and user details are sent directly to this Telegram chat (no images are stored on
        the website).
      </p>
      <form
        className="mt-5 grid gap-5 rounded-3xl border-2 border-border bg-card p-6"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const chatId = String(form.get("tgChatId") ?? "").trim();
          const botToken = String(form.get("tgBotToken") ?? "").trim();
          saveMutation.mutate({ chatId, ...(botToken ? { botToken } : {}) });
        }}
      >
        <div>
          <label htmlFor="tgChatId" className="text-sm font-bold">
            Admin Telegram Chat ID
          </label>
          <Input
            id="tgChatId"
            name="tgChatId"
            defaultValue={data?.chatId ?? ""}
            key={`tg-chat-${data?.chatId ?? ""}`}
            placeholder="e.g. 123456789"
            required
            className="mt-2"
          />
        </div>
        <div>
          <label htmlFor="tgBotToken" className="text-sm font-bold">
            Telegram Bot Token
          </label>
          <Input
            id="tgBotToken"
            name="tgBotToken"
            type="password"
            autoComplete="new-password"
            placeholder={
              data?.tokenConfigured
                ? "Bot token is configured (enter new token to replace)"
                : "Enter Telegram Bot Token"
            }
            required={!data?.tokenConfigured}
            className="mt-2"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Status: {data?.tokenConfigured ? "Configured" : "Not configured"}
          </p>
        </div>
        <Button type="submit" disabled={saveMutation.isPending}>
          {saveMutation.isPending ? "Saving..." : "Save Telegram KYC settings"}
        </Button>
      </form>
    </div>
  );
}

function WithdrawalFeeSection() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["withdrawal-settings"],
    queryFn: () => getWithdrawalSettingsFn(),
  });
  const saveMutation = useMutation({
    mutationFn: (input: { feePercent: number; minWithdraw: number }) =>
      saveWithdrawalSettingsFn({ data: input }),
    onSuccess: () => {
      toast.success("Withdrawal fee settings saved");
      void qc.invalidateQueries({ queryKey: ["withdrawal-settings"] });
    },
    onError: (e) => {
      toast.error(e instanceof Error ? e.message : "Could not save withdrawal settings.");
    },
  });

  return (
    <div className="mt-10">
      <h2 className="text-2xl font-semibold">Withdrawal & payout fees</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Set a percentage fee deducted from user payouts and the minimum withdrawal amount.
      </p>
      <form
        className="mt-5 grid gap-5 rounded-3xl border-2 border-border bg-card p-6 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          saveMutation.mutate({
            feePercent: Number(form.get("feePercent") ?? 0),
            minWithdraw: Number(form.get("minWithdraw") ?? 50),
          });
        }}
      >
        <div>
          <label htmlFor="feePercent" className="text-sm font-bold">
            Payout fee (%)
          </label>
          <Input
            id="feePercent"
            name="feePercent"
            type="number"
            min={0}
            max={50}
            step="0.5"
            defaultValue={data?.feePercent ?? 0}
            key={`fee-${data?.feePercent ?? 0}`}
            required
            className="mt-2"
          />
        </div>
        <div>
          <label htmlFor="minWithdraw" className="text-sm font-bold">
            Minimum withdrawal (coins)
          </label>
          <Input
            id="minWithdraw"
            name="minWithdraw"
            type="number"
            min={10}
            max={100000}
            step="1"
            defaultValue={data?.minWithdraw ?? 50}
            key={`min-${data?.minWithdraw ?? 50}`}
            required
            className="mt-2"
          />
        </div>
        <Button type="submit" className="sm:col-span-2" disabled={saveMutation.isPending}>
          {saveMutation.isPending ? "Saving..." : "Save payout settings"}
        </Button>
      </form>
    </div>
  );
}

function MxPaySection() {
  const qc = useQueryClient();
  const form = useRef<HTMLFormElement>(null);
  const { data } = useQuery({
    queryKey: ["admin", "mxpay-settings"],
    queryFn: () => getMxPaySettingsFn(),
  });
  const saveMutation = useMutation({
    mutationFn: (apiKey: string) => saveMxPaySettingsFn({ data: { apiKey } }),
    gcTime: 0,
    onSuccess: () => {
      form.current?.reset();
      saveMutation.reset();
      toast.success("MxPay API key saved");
      void qc.invalidateQueries({ queryKey: ["admin", "mxpay-settings"] });
    },
    onError: (e) => {
      form.current?.reset();
      saveMutation.reset();
      toast.error(e instanceof Error ? e.message : "Could not save MxPay API key.");
    },
  });

  return (
    <div className="mt-10">
      <h2 className="text-2xl font-semibold">Payment gateway (MxPay)</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Configure the MxPay API key (`x-api-key`) used for UPI coin purchases.
      </p>
      <form
        ref={form}
        className="mt-5 grid gap-5 rounded-3xl border-2 border-border bg-card p-6"
        onSubmit={(event) => {
          event.preventDefault();
          const input = new FormData(event.currentTarget);
          const apiKey = String(input.get("mxPayApiKey") ?? "").trim();
          if (apiKey) saveMutation.mutate(apiKey);
        }}
      >
        <div>
          <label htmlFor="mxPayApiKey" className="text-sm font-bold">
            MxPay API key
          </label>
          <Input
            id="mxPayApiKey"
            name="mxPayApiKey"
            type="password"
            autoComplete="new-password"
            placeholder={data?.keyConfigured ? "API key is configured (enter new key to replace)" : "Enter MxPay x-api-key"}
            required
            className="mt-2"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Status: {data?.keyConfigured ? "Configured" : "Not configured"}
          </p>
        </div>
        <Button type="submit" disabled={saveMutation.isPending}>
          {saveMutation.isPending ? "Saving..." : "Save MxPay key"}
        </Button>
      </form>
    </div>
  );
}
