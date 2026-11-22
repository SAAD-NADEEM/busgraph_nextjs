"use client";
import { useEffect, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { redeemRewards } from "@/lib/commuteStore";
import {
  CASHOUT_THRESHOLD_COINS,
  COIN_VALUE_PKR,
  COINS_PER_HELPFUL_ALERT,
  COINS_PER_BUS_SPOTTING,
  CoinTransaction,
  formatTimeAgo,
  RedeemRewardsResult,
  StudentProfile,
} from "@/lib/commuteTypes";

export interface RewardsWalletViewProps {
  profile: StudentProfile | null;
  transactions: CoinTransaction[];
  dark?: boolean;
}

export function RewardsWalletView({
  profile,
  transactions,
}: RewardsWalletViewProps) {
  const coinBalance = profile?.coinBalance ?? 0;
  const lifetimeCoins = profile?.lifetimeCoinsEarned ?? 0;

  const [coinsToRedeem, setCoinsToRedeem] = useState<number>(CASHOUT_THRESHOLD_COINS);
  const [easypaisaNumber, setEasypaisaNumber] = useState<string>("0300-1234567");
  const [accountTitle, setAccountTitle] = useState<string>("Hamza Siddiqui");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [receipt, setReceipt] = useState<RedeemRewardsResult | null>(null);

  useEffect(() => {
    if (!profile) return;
    setEasypaisaNumber(profile.easypaisaNumber || "0300-1234567");
    setAccountTitle(profile.displayName || "");
  }, [profile]);

  const canRedeem =
    coinBalance >= coinsToRedeem && coinsToRedeem >= CASHOUT_THRESHOLD_COINS;
  const payoutPkr = Math.round(coinsToRedeem * COIN_VALUE_PKR);
  const progressPct = Math.min(
    100,
    Math.round((coinBalance / CASHOUT_THRESHOLD_COINS) * 100)
  );
  const coinsMissing = Math.max(0, CASHOUT_THRESHOLD_COINS - coinBalance);

  const handleRedeem = () => {
    setErrorMsg("");
    try {
      const res = redeemRewards({
        coinsToRedeem,
        easypaisaNumber,
        accountTitle,
      });
      setReceipt(res);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not complete redemption."
      );
    }
  };

  const TICKET_PRESETS = [
    { coins: 80, label: "80 Coins", sub: "Rs. 80 Half Ticket" },
    { coins: 120, label: "120 Coins", sub: "Rs. 120 Full Ticket" },
    { coins: 240, label: "240 Coins", sub: "Rs. 240 (2x Full Tickets)" },
  ];

  return (
    <div
      style={{
        overflowY: "auto",
        flex: 1,
        padding: "16px 18px",
        display: "flex",
        flexDirection: "column",
        gap: 16,
        background: "var(--background)",
        color: "var(--foreground)",
      }}
    >
      {/* ── Wallet Hero Card ─────────────────────────────── */}
      <div
        style={{
          padding: "14px",
          borderRadius: "12px",
          background: "var(--card)",
          border: "1px solid var(--border)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted-foreground)" }}>
              AVAILABLE BALANCE
            </div>
            <div style={{ fontSize: "24px", fontWeight: 800, color: "var(--foreground)", marginTop: 2 }}>
              {coinBalance} Coins
            </div>
            <div style={{ fontSize: "11px", color: "var(--muted-foreground)" }}>
              ≈ Rs. {Math.round(coinBalance * COIN_VALUE_PKR)} value • Lifetime:{" "}
              {lifetimeCoins} coins
            </div>
          </div>
          <span
            style={{
              fontSize: "11px",
              fontWeight: 700,
              background: "var(--muted)",
              color: "var(--foreground)",
              border: "1px solid var(--border)",
              padding: "3px 9px",
              borderRadius: "999px",
            }}
          >
            1 Coin = Rs. {COIN_VALUE_PKR.toFixed(2)}
          </span>
        </div>

        <div
          style={{
            marginTop: 10,
            height: "7px",
            borderRadius: "999px",
            background: "var(--muted)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${progressPct}%`,
              height: "100%",
              borderRadius: "999px",
              background: "var(--foreground)",
              transition: "width 0.3s ease",
            }}
          />
        </div>

        <div
          style={{
            marginTop: 7,
            display: "flex",
            justifyContent: "space-between",
            fontSize: "11px",
            color: "var(--muted-foreground)",
          }}
        >
          <span>
            {coinBalance >= CASHOUT_THRESHOLD_COINS
              ? "PBS Ticket cashout unlocked!"
              : `${CASHOUT_THRESHOLD_COINS - coinBalance} coins away from Rs. 80 Half Ticket cashout`}
          </span>
          <span style={{ fontWeight: 700, color: "var(--foreground)" }}>
            {coinBalance}/{CASHOUT_THRESHOLD_COINS}
          </span>
        </div>

        <div
          style={{
            marginTop: 10,
            paddingTop: 8,
            borderTop: "1px dashed var(--border)",
            display: "flex",
            justifyContent: "space-between",
            fontSize: "11px",
            color: "var(--muted-foreground)",
          }}
        >
          <span>Spot a Bus (Live Photo): <strong style={{ color: "var(--foreground)" }}>+{COINS_PER_BUS_SPOTTING} coins</strong></span>
          <span>Ride Tracking: <strong style={{ color: "var(--foreground)" }}>Trip Logged (0 coins)</strong></span>
        </div>
      </div>

      {/* ── Instant Payout Receipt Banner ────────────────── */}
      {receipt && (
        <div
          style={{
            padding: "12px 14px",
            borderRadius: "10px",
            background: "var(--secondary)",
            border: "1px solid var(--border)",
            fontSize: "12px",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontWeight: 700,
              color: "var(--foreground)",
            }}
          >
            <span>Payout Confirmed • {receipt.receiptRef}</span>
            <button
              type="button"
              onClick={() => setReceipt(null)}
              style={{
                background: "transparent",
                border: "none",
                color: "var(--muted-foreground)",
                cursor: "pointer",
              }}
            >
              ✕
            </button>
          </div>
          <div style={{ marginTop: 4, color: "var(--foreground)", fontWeight: 600 }}>
            Rs. {receipt.pkrAmount} redeemed ({receipt.transaction.description})
          </div>
          <div style={{ marginTop: 2, fontSize: "11px", color: "var(--muted-foreground)" }}>
            Remaining balance: <strong>{receipt.newBalance} Coins</strong>
          </div>
        </div>
      )}

      {/* ── Redemption Form Card ─────────────────────────── */}
      <div
        style={{
          padding: "14px",
          borderRadius: "12px",
          background: "var(--card)",
          border: "1px solid var(--border)",
        }}
      >
        <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--foreground)", marginBottom: 4 }}>
          PBS Ticket Cashout (EasyPaisa)
        </div>
        <div style={{ fontSize: "11px", color: "var(--muted-foreground)", marginBottom: 12 }}>
          Accumulate {CASHOUT_THRESHOLD_COINS}+ coins to cash out ticket fare directly to EasyPaisa.
        </div>

        {/* Coin Tier Presets */}
        <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--muted-foreground)", marginBottom: 6 }}>
          Select PBS Ticket to Cash Out
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6, marginBottom: 12 }}>
          {TICKET_PRESETS.map((preset) => {
            const selected = coinsToRedeem === preset.coins;
            const affordable = coinBalance >= preset.coins;
            return (
              <button
                key={preset.coins}
                type="button"
                onClick={() => {
                  setErrorMsg("");
                  setCoinsToRedeem(preset.coins);
                }}
                style={{
                  padding: "8px 6px",
                  borderRadius: "8px",
                  border: selected
                    ? "1px solid var(--foreground)"
                    : "1px solid var(--border)",
                  background: selected ? "var(--foreground)" : "var(--secondary)",
                  color: selected ? "var(--background)" : affordable ? "var(--foreground)" : "var(--muted-foreground)",
                  opacity: affordable ? 1 : 0.6,
                  fontSize: "11px",
                  fontWeight: 700,
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  textAlign: "center",
                }}
              >
                <div>{preset.label}</div>
                <div style={{ fontSize: "9px", fontWeight: 500, opacity: 0.85, marginTop: 2 }}>
                  {preset.sub}
                </div>
              </button>
            );
          })}
        </div>

        {/* EasyPaisa Account Inputs */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 12 }}>
          <div>
            <label style={{ display: "block", fontSize: "11px", fontWeight: 600, color: "var(--muted-foreground)", marginBottom: 3 }}>
              EasyPaisa Mobile Number
            </label>
            <input
              type="tel"
              value={easypaisaNumber}
              onChange={(e) => setEasypaisaNumber(e.target.value)}
              placeholder="0300-1234567"
              style={{
                width: "100%",
                padding: "8px 10px",
                borderRadius: "8px",
                background: "var(--secondary)",
                border: "1px solid var(--border)",
                color: "var(--foreground)",
                fontSize: "12px",
              }}
            />
          </div>
          <div>
            <label style={{ display: "block", fontSize: "11px", fontWeight: 600, color: "var(--muted-foreground)", marginBottom: 3 }}>
              Account Title
            </label>
            <input
              type="text"
              value={accountTitle}
              onChange={(e) => setAccountTitle(e.target.value)}
              placeholder="Full Name on EasyPaisa"
              style={{
                width: "100%",
                padding: "8px 10px",
                borderRadius: "8px",
                background: "var(--secondary)",
                border: "1px solid var(--border)",
                color: "var(--foreground)",
                fontSize: "12px",
              }}
            />
          </div>
        </div>

        {errorMsg && (
          <div
            style={{
              marginBottom: 10,
              padding: "7px 10px",
              borderRadius: "7px",
              background: "var(--muted)",
              border: "1px solid var(--border)",
              color: "var(--foreground)",
              fontSize: "11px",
              fontWeight: 600,
            }}
          >
            {errorMsg}
          </div>
        )}

        <button
          type="button"
          onClick={handleRedeem}
          disabled={!canRedeem}
          style={{
            width: "100%",
            padding: "10px 12px",
            borderRadius: "8px",
            border: "none",
            background: !canRedeem ? "var(--muted)" : "var(--foreground)",
            color: !canRedeem ? "var(--muted-foreground)" : "var(--background)",
            fontWeight: 700,
            fontSize: "13px",
            cursor: !canRedeem ? "not-allowed" : "pointer",
            transition: "all 0.15s ease",
          }}
        >
          {!canRedeem
            ? coinsMissing > 0
              ? `Need ${coinsMissing} more coins (at ${coinBalance})`
              : `Balance below ${coinsToRedeem} coins`
            : `Withdraw Rs. ${payoutPkr} to EasyPaisa`}
        </button>
      </div>

      {/* ── Coin Transaction History ─────────────────────── */}
      <div
        style={{
          padding: "14px",
          borderRadius: "12px",
          background: "var(--card)",
          border: "1px solid var(--border)",
        }}
      >
        <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted-foreground)", marginBottom: 8 }}>
          COIN LEDGER ({transactions.length})
        </div>
        {transactions.length === 0 ? (
          <div style={{ fontSize: "12px", color: "var(--muted-foreground)" }}>
            No coin activity yet.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            {transactions.slice(0, 12).map((txn) => {
              const isPositive = txn.coinsDelta >= 0;
              return (
                <div
                  key={txn._id}
                  style={{
                    padding: "8px 10px",
                    borderRadius: "8px",
                    background: "var(--secondary)",
                    border: "1px solid var(--border)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    fontSize: "11px",
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ color: "var(--foreground)", fontWeight: 600, lineHeight: 1.3 }}>
                      {txn.description}
                    </div>
                    <div style={{ color: "var(--muted-foreground)", fontSize: "10px", marginTop: 2 }}>
                      {formatTimeAgo(txn.createdAt)}
                    </div>
                  </div>
                  <span
                    style={{
                      fontWeight: 800,
                      fontSize: "12px",
                      color: "var(--foreground)",
                      flexShrink: 0,
                    }}
                  >
                    {isPositive ? `+${txn.coinsDelta}` : txn.coinsDelta} coins
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

interface RewardsWalletSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: StudentProfile | null;
  transactions: CoinTransaction[];
  dark?: boolean;
}

export default function RewardsWalletSheet({
  open,
  onOpenChange,
  profile,
  transactions,
}: RewardsWalletSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showOverlay={false}
        className="!fixed !z-50 !inset-[10px] !h-auto !w-auto !max-w-none rounded-xl border border-border shadow-2xl flex flex-col bg-background text-foreground overflow-hidden sm:!inset-y-0 sm:!right-0 sm:!left-auto sm:!h-full sm:!w-1/4 sm:!min-w-[320px] sm:!max-w-none sm:!rounded-none sm:!border-0 sm:!border-l sm:!border-border"
      >
        <SheetHeader
          className="px-5 pt-5 pb-3 border-b border-border"
        >
          <SheetTitle
            className="text-base font-bold flex items-center gap-2 text-foreground"
          >
            Commute Rewards &amp; EasyPaisa
          </SheetTitle>
          <SheetDescription
            className="text-xs text-muted-foreground"
          >
            Earn coins from verified on-spot bus spottings • Cash out via EasyPaisa
          </SheetDescription>
        </SheetHeader>

        <RewardsWalletView
          profile={profile}
          transactions={transactions}
        />
      </SheetContent>
    </Sheet>
  );
}
