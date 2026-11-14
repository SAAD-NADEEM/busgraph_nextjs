"use client";
import { useMemo, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  computeDashboardMetrics,
  DashboardTimeframe,
} from "@/lib/commuteAnalytics";
import {
  CASHOUT_THRESHOLD_COINS,
  COIN_VALUE_PKR,
  CommuteTrip,
  formatTimeAgo,
  StudentProfile,
} from "@/lib/commuteTypes";

export interface StudentDashboardViewProps {
  profile: StudentProfile | null;
  trips: CommuteTrip[];
  onOpenRewards?: () => void;
  dark?: boolean;
}

const TIMEFRAME_OPTIONS: { id: DashboardTimeframe; label: string }[] = [
  { id: "month", label: "This Month" },
  { id: "year", label: "This Year" },
  { id: "all", label: "All Time" },
];

export function StudentDashboardView({
  profile,
  trips,
  onOpenRewards,
}: StudentDashboardViewProps) {
  const [timeframe, setTimeframe] = useState<DashboardTimeframe>("month");

  const metrics = useMemo(
    () => computeDashboardMetrics(trips, timeframe),
    [trips, timeframe]
  );

  const coinBalance = profile?.coinBalance ?? 0;
  const progressPct = Math.min(
    100,
    Math.round((coinBalance / CASHOUT_THRESHOLD_COINS) * 100)
  );
  const coinsRemaining = Math.max(0, CASHOUT_THRESHOLD_COINS - coinBalance);
  const cashValuePkr = Math.round(coinBalance * COIN_VALUE_PKR);
  const thresholdPkr = Math.round(CASHOUT_THRESHOLD_COINS * COIN_VALUE_PKR);

  const kpiCards = [
    {
      label: "Money Spent",
      value: `Rs. ${metrics.totalFarePkr.toLocaleString()}`,
      sub: `${metrics.tripCount} verified bus ride${metrics.tripCount === 1 ? "" : "s"}`,
    },
    {
      label: "Saved vs Ride-Hail",
      value: `Rs. ${metrics.totalSavingsPkr.toLocaleString()}`,
      sub: `vs Rs. ${metrics.totalRideHailPkr.toLocaleString()} ride-hail`,
    },
    {
      label: "Bus Distance",
      value: `${metrics.totalBusKm.toFixed(2)} km`,
      sub: "Rapid & EV transit legs",
    },
    {
      label: "Walked",
      value: `${metrics.totalWalkKm.toFixed(2)} km`,
      sub: "First & last-mile steps",
    },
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
      {/* ── Timeframe Filter Pills ────────────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gap: 6,
          padding: "4px",
          borderRadius: "10px",
          background: "var(--card)",
          border: "1px solid var(--border)",
        }}
      >
        {TIMEFRAME_OPTIONS.map((opt) => {
          const active = timeframe === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTimeframe(opt.id)}
              style={{
                padding: "6px 8px",
                borderRadius: "7px",
                border: active ? "1px solid var(--border)" : "1px solid transparent",
                background: active ? "var(--secondary)" : "transparent",
                color: active ? "var(--foreground)" : "var(--muted-foreground)",
                fontSize: "12px",
                fontWeight: active ? 700 : 500,
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* ── Financial & Distance 2x2 Grid ─────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 10,
        }}
      >
        {kpiCards.map((kpi) => (
          <div
            key={kpi.label}
            style={{
              padding: "12px 14px",
              borderRadius: "11px",
              background: "var(--card)",
              border: "1px solid var(--border)",
            }}
          >
            <div
              style={{
                fontSize: "11px",
                color: "var(--muted-foreground)",
                fontWeight: 600,
              }}
            >
              {kpi.label}
            </div>
            <div
              style={{
                fontSize: "18px",
                fontWeight: 800,
                color: "var(--foreground)",
                marginTop: 4,
              }}
            >
              {kpi.value}
            </div>
            <div
              style={{
                fontSize: "10px",
                color: "var(--muted-foreground)",
                marginTop: 2,
              }}
            >
              {kpi.sub}
            </div>
          </div>
        ))}
      </div>

      {/* ── Commute Rewards Widget (Coins + Cashout Progress) */}
      <div
        style={{
          padding: "14px",
          borderRadius: "12px",
          background: "var(--card)",
          border: "1px solid var(--border)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted-foreground)" }}>
              COMMUTE REWARDS BALANCE
            </div>
            <div style={{ fontSize: "20px", fontWeight: 800, color: "var(--foreground)", marginTop: 2 }}>
              {coinBalance} Coins{" "}
              <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--muted-foreground)" }}>
                (≈ Rs. {cashValuePkr})
              </span>
            </div>
          </div>
          <div
            style={{
              fontSize: "11px",
              fontWeight: 800,
              color: "var(--foreground)",
              background: "var(--muted)",
              border: "1px solid var(--border)",
              padding: "3px 9px",
              borderRadius: "999px",
            }}
          >
            {progressPct}%
          </div>
        </div>

        {/* Progress bar toward EasyPaisa threshold */}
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
            {coinsRemaining === 0
              ? `Ready to redeem Rs. ${thresholdPkr} via EasyPaisa!`
              : `${coinsRemaining} more coins for Rs. ${thresholdPkr} EasyPaisa cashout`}
          </span>
          <span style={{ fontWeight: 700, color: "var(--foreground)" }}>
            {coinBalance}/{CASHOUT_THRESHOLD_COINS}
          </span>
        </div>

        {onOpenRewards && (
          <button
            type="button"
            onClick={onOpenRewards}
            style={{
              marginTop: 10,
              width: "100%",
              padding: "8px 12px",
              borderRadius: "8px",
              border: "1px solid var(--border)",
              background: "var(--secondary)",
              color: "var(--foreground)",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            Redeem Coins via EasyPaisa →
          </button>
        )}
      </div>

      {/* ── Carbon Footprint & Primary Line Card ────────────── */}
      <div
        style={{
          padding: "14px",
          borderRadius: "12px",
          background: "var(--card)",
          border: "1px solid var(--border)",
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted-foreground)" }}>
              CARBON FOOTPRINT REDUCTION
            </div>
            <div style={{ fontSize: "18px", fontWeight: 800, color: "var(--foreground)", marginTop: 2 }}>
              {metrics.totalCo2SavedKg.toFixed(2)} kg CO₂ saved
            </div>
          </div>

          {metrics.primaryBusLine && (
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: "10px", fontWeight: 600, color: "var(--muted-foreground)" }}>
                PRIMARY LINE
              </div>
              <span
                style={{
                  display: "inline-block",
                  marginTop: 3,
                  background: "var(--secondary)",
                  color: "var(--foreground)",
                  border: "1px solid var(--border)",
                  fontSize: "11px",
                  fontWeight: 800,
                  padding: "2px 8px",
                  borderRadius: "999px",
                }}
              >
                {metrics.primaryBusLine.routeId} ({metrics.primaryBusLine.sharePct}%)
              </span>
            </div>
          )}
        </div>

        {/* Route Breakdown Bars */}
        {metrics.routeBreakdown.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 2 }}>
            {metrics.routeBreakdown.map((rb) => (
              <div key={rb.routeId} style={{ fontSize: "11px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                  <span style={{ fontWeight: 700, color: "var(--foreground)" }}>
                    {rb.routeId}
                  </span>
                  <span style={{ color: "var(--muted-foreground)" }}>
                    {rb.count} ride{rb.count === 1 ? "" : "s"} • {rb.totalKm} km
                  </span>
                </div>
                <div
                  style={{
                    height: "5px",
                    borderRadius: "999px",
                    background: "var(--muted)",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${rb.sharePct}%`,
                      height: "100%",
                      background: "var(--foreground)",
                      borderRadius: "999px",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Most Frequent Stops / Transit Hubs ──────────────── */}
      <div
        style={{
          padding: "14px",
          borderRadius: "12px",
          background: "var(--card)",
          border: "1px solid var(--border)",
        }}
      >
        <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted-foreground)", marginBottom: 8 }}>
          MOST FREQUENT STOPS &amp; HUBS
        </div>
        {metrics.topStops.length === 0 ? (
          <div style={{ fontSize: "12px", color: "var(--muted-foreground)" }}>
            No trips in this timeframe yet.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {metrics.topStops.map((stop, idx) => (
              <div
                key={stop.stopName}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "7px 10px",
                  borderRadius: "8px",
                  background: "var(--secondary)",
                  fontSize: "12px",
                }}
              >
                <span style={{ color: "var(--foreground)", fontWeight: 600 }}>
                  <span style={{ color: "var(--muted-foreground)", marginRight: 6 }}>#{idx + 1}</span>
                  {stop.stopName}
                </span>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    color: "var(--muted-foreground)",
                    flexShrink: 0,
                    marginLeft: 8,
                  }}
                >
                  {stop.visits} visit{stop.visits === 1 ? "" : "s"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Recent Trips Log ──────────────────────────────── */}
      <div
        style={{
          padding: "14px",
          borderRadius: "12px",
          background: "var(--card)",
          border: "1px solid var(--border)",
        }}
      >
        <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted-foreground)", marginBottom: 8 }}>
          RECENT VERIFIED COMMUTE TRIPS
        </div>
        {metrics.recentTrips.length === 0 ? (
          <div style={{ fontSize: "12px", color: "var(--muted-foreground)" }}>
            No trips logged in this timeframe.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {metrics.recentTrips.slice(0, 5).map((trip) => (
              <div
                key={trip._id}
                style={{
                  padding: "9px 11px",
                  borderRadius: "9px",
                  background: "var(--secondary)",
                  border: "1px solid var(--border)",
                  fontSize: "11px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span
                    style={{
                      background: "var(--muted)",
                      color: "var(--foreground)",
                      border: "1px solid var(--border)",
                      fontWeight: 700,
                      fontSize: "10px",
                      padding: "1px 7px",
                      borderRadius: "999px",
                    }}
                  >
                    {trip.routeId}
                  </span>
                  <span style={{ color: "var(--foreground)", fontWeight: 700 }}>
                    +{trip.coinsEarned} coins • Saved Rs. {trip.savingsPkr}
                  </span>
                </div>
                <div style={{ color: "var(--foreground)", fontWeight: 600, marginTop: 4 }}>
                  {trip.boardStopName} ➔ {trip.alightStopName}
                </div>
                <div style={{ color: "var(--muted-foreground)", marginTop: 2 }}>
                  {trip.busDistanceKm} km bus • {trip.walkDistanceKm} km walk • {formatTimeAgo(trip.exitedAt)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface StudentDashboardSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: StudentProfile | null;
  trips: CommuteTrip[];
  onOpenRewards?: () => void;
  dark?: boolean;
}

export default function StudentDashboardSheet({
  open,
  onOpenChange,
  profile,
  trips,
  onOpenRewards,
}: StudentDashboardSheetProps) {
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
            Student Commute Dashboard
          </SheetTitle>
          <SheetDescription
            className="text-xs flex items-center gap-2 text-muted-foreground"
          >
            <span>{profile?.displayName ?? "Student Commuter"}</span>
            {profile?.verifiedStudent && (
              <span
                style={{
                  background: "var(--muted)",
                  color: "var(--foreground)",
                  border: "1px solid var(--border)",
                  padding: "1px 6px",
                  borderRadius: "999px",
                  fontSize: "10px",
                  fontWeight: 700,
                }}
              >
                ✓ Verified Student
              </span>
            )}
          </SheetDescription>
        </SheetHeader>

        <StudentDashboardView
          profile={profile}
          trips={trips}
          onOpenRewards={() => {
            onOpenChange(false);
            onOpenRewards?.();
          }}
        />
      </SheetContent>
    </Sheet>
  );
}
