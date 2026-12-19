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
        Game mein koi dusre platform ka naam use kare toh admin ko proof bhejein aur us player ko
        external game mein chat block karein. Admin proof verify karke winner decide karega.
      </p>
      <p className="mt-3 font-semibold">
        Make a screen recording of every game, from starting to end. 👉 Har game ka proof rakho,
        baad mein kaam aayega 👈
      </p>
      <p className="mt-3">
        I won ke saath screenshot zaroori hai. Dono win bolein ya accepted match cancel ho, toh
        admin verify karega.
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
