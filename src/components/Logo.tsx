export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-2 font-display text-xl font-semibold ${className ?? ""}`}
    >
      <span
        aria-hidden="true"
        className="grid size-8 shrink-0 grid-cols-2 gap-0.5 rounded-lg bg-board-line p-1"
      >
        <span className="rounded-sm bg-ludo-red" />
        <span className="rounded-sm bg-ludo-green" />
        <span className="rounded-sm bg-ludo-blue" />
        <span className="rounded-sm bg-ludo-yellow" />
      </span>
      Ludo Royale
    </span>
  );
}
