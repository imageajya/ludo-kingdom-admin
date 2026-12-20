export const ADMIN_PERMISSIONS = [
  { key: "overview", label: "Overview", to: "/admin" },
  { key: "players", label: "Users", to: "/admin/players" },
  { key: "kyc", label: "KYC", to: "/admin/kyc" },
  { key: "bets", label: "Bets & disputes", to: "/admin/bets" },
  { key: "deposits", label: "Deposits", to: "/admin/deposits" },
  { key: "withdrawals", label: "Withdrawals", to: "/admin/withdrawals" },
  { key: "transactions", label: "Coin history", to: "/admin/transactions" },
  { key: "settings", label: "Settings", to: "/admin/settings" },
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number]["key"];

export const ALL_ADMIN_PERMISSIONS: AdminPermission[] = ADMIN_PERMISSIONS.map((p) => p.key);
