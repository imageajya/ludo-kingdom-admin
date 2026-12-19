import { useSuspenseQuery } from "@tanstack/react-query";
import { publicContactQuery } from "@/lib/queries";
export function FairPlayNotice() {
  const { data: phone } = useSuspenseQuery(publicContactQuery);
  return (
    <section
      aria-label="Fair play rules"
      className="mt-5 border border-border bg-notice p-4 text-sm leading-relaxed text-notice-foreground"
    >
      <p className="font-extrabold">Heavy penalty on abusive language ⚠️</p>
      <p className="mt-2">
        50 free coins penalty warning for a wrong update · 25 free coins for not updating a loss.
        Admin review required; no automatic deduction.
      </p>
      <p className="mt-3">
        If a player mentions another platform during a game, send evidence to the admin and block
        that player in the external game chat. The admin will review the evidence and decide the
        winner.
      </p>
      <p className="mt-3 font-semibold">
        Record every game from start to finish. Keep the recording as evidence in case you need it
        later.
      </p>
      <p className="mt-3">
        A win screenshot is required when reporting “I won”. If both players claim a win or an
        accepted match is cancelled, the admin will review it.
      </p>
      <p className="mt-3 font-bold">24×7 available · Fast service</p>
      {phone && (
        <a
          className="mt-2 inline-block font-bold underline underline-offset-4"
          href={`https://wa.me/91${phone}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Admin WhatsApp: {phone}
        </a>
      )}
      <p className="mt-2 text-xs">Free coins only. Coins have no cash value.</p>
    </section>
  );
}
