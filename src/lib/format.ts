import { format, formatDistanceToNow } from "date-fns";

const coinFormat = new Intl.NumberFormat("en-IN");

export function formatCoins(value: number): string {
  return coinFormat.format(value);
}

export function formatDateTime(value: string): string {
  return format(new Date(value), "d MMM yyyy, h:mm a");
}

export function timeAgo(value: string): string {
  return formatDistanceToNow(new Date(value), { addSuffix: true });
}

const REASONS: Record<string, string> = {
  signup_bonus: "Welcome bonus",
  bet_placed: "Bet placed",
  bet_refund: "Bet refunded",
  bet_won: "Bet won",
  admin_adjustment: "Changed by admin",
};

export function reasonLabel(reason: string): string {
  return REASONS[reason] ?? reason;
}
