"use client";
import { useMemo, useState, useEffect } from "react";
import { Star, Trash2, Navigation, Play } from "lucide-react";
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
  FavoriteRoute,
  formatTimeAgo,
  StudentProfile,
} from "@/lib/commuteTypes";
import { getFavoriteRoutes, removeFavoriteRoute, subscribeCommuteStore } from "@/lib/commuteStore";
import { getRouteColor } from "@/lib/routeColors";
import type { ActiveTrackingSession } from "./SideMenuSheet";

export interface StudentDashboardViewProps {
  profile: StudentProfile | null;
  trips: CommuteTrip[];
  activeTracker?: ActiveTrackingSession | null;
  onOpenRewards?: () => void;
  onSelectFavoriteRoute?: (fav: FavoriteRoute) => void;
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
  activeTracker,
  onOpenRewards,
  onSelectFavoriteRoute,
}: StudentDashboardViewProps) {
  const [timeframe, setTimeframe] = useState<DashboardTimeframe>("month");
  const [favorites, setFavorites] = useState<FavoriteRoute[]>([]);

  useEffect(() => {
    setFavorites(getFavoriteRoutes());
    return subscribeCommuteStore(() => {
      setFavorites(getFavoriteRoutes());
    });
  }, []);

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
      sub: "Total transit fare paid",
    },
    {
      label: "Total Trips",
      value: `${metrics.tripCount}`,
      sub: `${metrics.tripCount === 1 ? "Verified ride" : "Verified rides"} logged`,
    },
    {
      label: "Bus Distance",
      value: `${metrics.totalBusKm.toFixed(2)} km`,
      sub: "Transit legs traveled",
    },
    {
      label: "Walk Distance",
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
      {/* ── Active Transit Session in Progress (Tracked in Background) ── */}
      {activeTracker?.isTracking && activeTracker.context && (
        <div
          style={{
            padding: "14px",
            borderRadius: "12px",
            background: "var(--card)",
            border: "1px solid var(--border)",
            display: "flex",
            flexDirection: "column",
            gap: 10,
            boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: "var(--primary)",
                  boxShadow: "0 0 8px var(--primary)",
                }}
              />
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 800,
                  textTransform: "uppercase",
                  letterSpacing: "0.5px",
                  color: "var(--muted-foreground)",
                }}
              >
                Active Transit Session
              </span>
              <span
                style={{
                  background: "var(--secondary)",
                  border: "1px solid var(--border)",
                  padding: "1px 6px",
                  borderRadius: "4px",
                  fontSize: "11px",
                  fontWeight: 700,
                  color: "var(--foreground)",
                }}
              >
                {activeTracker.context.routeId}
              </span>
            </div>
            <span
              style={{
                fontSize: "12px",
                fontFamily: "monospace",
                fontWeight: 700,
                color: "var(--foreground)",
              }}
            >
              {Math.floor(activeTracker.elapsedSeconds / 60)
                .toString()
                .padStart(2, "0")}
              :
              {(activeTracker.elapsedSeconds % 60).toString().padStart(2, "0")}
            </span>
          </div>

          <div
            style={{
              padding: "10px",
              borderRadius: "8px",
              background: "var(--secondary)",
              border: "1px solid var(--border)",
              fontSize: "12px",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <div style={{ fontWeight: 700, color: "var(--foreground)" }}>
              {activeTracker.context.boardStop.name} ➔ {activeTracker.context.alightStop.name}
            </div>
            <div style={{ fontSize: "11px", color: "var(--muted-foreground)" }}>
              Status:{" "}
              {activeTracker.trackingState === "ON_BOARD"
                ? "On Board Bus"
                : activeTracker.trackingState === "AT_STOP"
                ? "At Stop"
                : activeTracker.trackingState === "CONFIRMING_BOARDING"
                ? "Confirming Boarding"
                : activeTracker.trackingState === "ALIGHT_PROMPT"
                ? "Alighting Detected"
                : "Approaching Stop"}{" "}
              • {activeTracker.currentSpeedKmh} km/h ({activeTracker.movementClass})
            </div>
            {activeTracker.gpsError && (
              <div style={{ fontSize: "11px", color: "var(--destructive)", marginTop: 2 }}>
                GPS Warning: {activeTracker.gpsError}
              </div>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <button
              type="button"
              onClick={activeTracker.onShowOnMap}
              style={{
                padding: "8px 10px",
                borderRadius: "8px",
                background: "var(--foreground)",
                color: "var(--background)",
                border: "none",
                fontSize: "11px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Show on Map
            </button>
            <button
              type="button"
              onClick={activeTracker.onCancelTracking}
              style={{
                padding: "8px 10px",
                borderRadius: "8px",
                background: "var(--secondary)",
                color: "var(--destructive)",
                border: "1px solid var(--border)",
                fontSize: "11px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Cancel Tracking
            </button>
          </div>

          <button
            type="button"
            onClick={activeTracker.onConfirmAlight}
            style={{
              width: "100%",
              padding: "8px 10px",
              borderRadius: "8px",
              background: "var(--primary)",
              color: "var(--primary-foreground)",
              border: "none",
              fontSize: "11px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Complete &amp; Log Ride Now
          </button>
        </div>
      )}

      {/* ── Favorite Commute Routes Section ───────────────── */}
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
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Star size={14} className="fill-amber-400 text-amber-400" />
            <span
              style={{
                fontSize: "11px",
                fontWeight: 800,
                textTransform: "uppercase",
                letterSpacing: "0.5px",
                color: "var(--muted-foreground)",
              }}
            >
              Favorite Routes ({favorites.length})
            </span>
          </div>
        </div>

        {favorites.length === 0 ? (
          <div
            style={{
              fontSize: "12px",
              color: "var(--muted-foreground)",
              padding: "12px",
              textAlign: "center",
              background: "var(--secondary)",
              borderRadius: "8px",
              border: "1px dashed var(--border)",
              lineHeight: 1.5,
            }}
          >
            No favorite routes saved yet. Search any destination and tap the <strong>⭐</strong> button on a route to save it here for 1-tap tracking!
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {favorites.map((fav) => {
              const primaryRoute = fav.routeSummary.split("➔")[0].trim();
              const badgeColor = getRouteColor(primaryRoute);

              return (
                <div
                  key={fav.id}
                  style={{
                    padding: "10px 12px",
                    borderRadius: "10px",
                    background: "var(--secondary)",
                    border: "1px solid var(--border)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span
                        style={{
                          background: badgeColor,
                          color: "white",
                          fontWeight: 800,
                          fontSize: "11px",
                          padding: "2px 7px",
                          borderRadius: "999px",
                        }}
                      >
                        {fav.routeSummary}
                      </span>
                      <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--foreground)" }}>
                        Rs. {fav.farePkr}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeFavoriteRoute(fav.id)}
                      title="Remove from favorites"
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "var(--muted-foreground)",
                        cursor: "pointer",
                        padding: 4,
                        display: "flex",
                        alignItems: "center",
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>

                  <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--foreground)" }}>
                    {fav.originName} ➔ {fav.destName}
                  </div>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginTop: 2,
                    }}
                  >
                    <span style={{ fontSize: "11px", color: "var(--muted-foreground)" }}>
                      {fav.totalBusDistanceKm.toFixed(1)} km bus • {fav.totalWalkDistanceKm.toFixed(1)} km walk
                    </span>

                    {onSelectFavoriteRoute && (
                      <button
                        type="button"
                        onClick={() => onSelectFavoriteRoute(fav)}
                        style={{
                          padding: "4px 9px",
                          borderRadius: "6px",
                          background: "var(--foreground)",
                          color: "var(--background)",
                          border: "none",
                          fontSize: "11px",
                          fontWeight: 700,
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: 4,
                        }}
                      >
                        <Play size={10} className="fill-current" />
                        <span>Load &amp; Track</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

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

      {/* ── Commute Rewards Widget (Hidden when rewards are disconnected) */}
      {onOpenRewards && (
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
      )}

      {/* ── Route Network Usage Card ────────────── */}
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
              ROUTE NETWORK USAGE
            </div>
            <div style={{ fontSize: "18px", fontWeight: 800, color: "var(--foreground)", marginTop: 2 }}>
              {metrics.routeBreakdown.length > 0
                ? `${metrics.routeBreakdown.length} Route${metrics.routeBreakdown.length === 1 ? "" : "s"} Used`
                : "No Route Activity"}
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

        {/* Route Breakdown Bars or Zero State */}
        {metrics.routeBreakdown.length > 0 ? (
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
        ) : (
          <div style={{ fontSize: "12px", color: "var(--muted-foreground)", marginTop: 2 }}>
            No transit routes traveled in this timeframe yet.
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
                    Rs. {trip.farePkr}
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
  onSelectFavoriteRoute?: (fav: FavoriteRoute) => void;
  dark?: boolean;
}

export default function StudentDashboardSheet({
  open,
  onOpenChange,
  profile,
  trips,
  onOpenRewards,
  onSelectFavoriteRoute,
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
            Commute Dashboard
          </SheetTitle>
          <SheetDescription
            className="text-xs flex items-center gap-2 text-muted-foreground"
          >
            <span>{profile?.displayName ?? "Commuter"}</span>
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
          onSelectFavoriteRoute={(fav) => {
            onOpenChange(false);
            onSelectFavoriteRoute?.(fav);
          }}
        />
      </SheetContent>
    </Sheet>
  );
}
