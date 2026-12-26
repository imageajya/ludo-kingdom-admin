export interface WalletLedgerEntry {
  id: string;
  amount: number;
  reason: string;
  note: string | null;
  challenge_id: string | null;
  created_at: string;
}

export interface WalletBreakdown {
  totalCoins: number;
  depositWallet: number;
  withdrawableWallet: number;
}

interface BetFunding {
  deposit: number;
  withdrawable: number;
}

/**
 * Rebuilds the two displayed wallets from the immutable coin ledger.
 * Purchases stay non-withdrawable; bets spend deposits before winnings.
 */
export function calculateWalletBreakdown(
  totalCoins: number,
  entries: WalletLedgerEntry[],
): WalletBreakdown {
  let depositWallet = 0;
  let withdrawableWallet = 0;
  const betFunding = new Map<string, BetFunding>();

  const spend = (debit: number, challengeId: string | null) => {
    const fromDeposit = Math.min(depositWallet, debit);
    const fromWithdrawable = Math.min(withdrawableWallet, debit - fromDeposit);
    depositWallet -= fromDeposit;
    withdrawableWallet -= fromWithdrawable;
    if (challengeId) {
      betFunding.set(challengeId, {
        deposit: fromDeposit,
        withdrawable: fromWithdrawable,
      });
    }
  };

  const refundBet = (credit: number, challengeId: string | null) => {
    const funding = challengeId ? betFunding.get(challengeId) : undefined;
    if (!funding) {
      // A legacy refund without its original bet stays non-withdrawable.
      depositWallet += credit;
      return;
    }
    const toDeposit = Math.min(credit, funding.deposit);
    const toWithdrawable = Math.min(credit - toDeposit, funding.withdrawable);
    depositWallet += toDeposit;
    withdrawableWallet += toWithdrawable;
    // Preserve any unexpected excess without converting it into winnings.
    depositWallet += credit - toDeposit - toWithdrawable;
    if (challengeId) betFunding.delete(challengeId);
  };

  const ordered = [...entries].sort(
    (a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );

  for (const entry of ordered) {
    const amount = Number(entry.amount);
    if (!Number.isFinite(amount) || amount === 0) continue;
    const note = entry.note ?? "";

    if (amount > 0 && (entry.reason === "bet_won" || note.includes("referral bonus"))) {
      withdrawableWallet += amount;
      continue;
    }
    if (entry.reason === "bet_placed" && amount < 0) {
      spend(-amount, entry.challenge_id);
      continue;
    }
    if (amount > 0 && (entry.reason === "bet_refund" || entry.reason === "bet_refunded")) {
      refundBet(amount, entry.challenge_id);
      continue;
    }
    if (amount < 0 && note.startsWith("Withdrawal request ")) {
      withdrawableWallet = Math.max(0, withdrawableWallet + amount);
      continue;
    }
    if (amount > 0 && note.startsWith("Withdrawal rejected & refunded")) {
      withdrawableWallet += amount;
      continue;
    }
    if (amount > 0) {
      // Purchases, admin grants and other non-winning credits are deposits.
      depositWallet += amount;
      continue;
    }
    spend(-amount, null);
  }

  const total = Math.max(0, Math.trunc(Number(totalCoins) || 0));
  const tracked = depositWallet + withdrawableWallet;
  if (tracked < total) {
    // Coins predating the available ledger must not become withdrawable.
    depositWallet += total - tracked;
  } else if (tracked > total) {
    const excess = tracked - total;
    const fromDeposit = Math.min(depositWallet, excess);
    depositWallet -= fromDeposit;
    withdrawableWallet = Math.max(0, withdrawableWallet - (excess - fromDeposit));
  }

  const withdrawable = Math.min(total, Math.max(0, Math.trunc(withdrawableWallet)));
  return {
    totalCoins: total,
    depositWallet: total - withdrawable,
    withdrawableWallet: withdrawable,
  };
}
