"use client";
import { useEffect, useMemo, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { haversineDistance } from "@/lib/haversine";
import { KARACHI_TRANSIT_STOPS } from "@/lib/stopResolver";
import type { TransitOption } from "@/lib/routeMatcher";
import {
  ActiveBoardingSession,
  AVAILABLE_ROUTE_IDS,
  CASHOUT_THRESHOLD_COINS,
  CROWD_META,
  CrowdLevel,
  ExitBusResult,
  formatTimeAgo,
  LiveBusSpotting,
} from "@/lib/commuteTypes";
import { boardBus, exitBus, updateLiveSpottingCrowd } from "@/lib/commuteStore";

function findNearestHubName(lat: number, lng: number): string {
  let best = KARACHI_TRANSIT_STOPS[0];
  let bestDist = Infinity;
  for (const hub of KARACHI_TRANSIT_STOPS) {
    const d = haversineDistance({ lat, lng }, hub.point);
    if (d < bestDist) {
      bestDist = d;
      best = hub;
    }
  }
  return bestDist <= 3000
    ? `Near ${best.name}`
    : `GPS Point (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
}

function formatElapsed(boardedAtIso: string): string {
  const sec = Math.max(0, Math.floor((Date.now() - new Date(boardedAtIso).getTime()) / 1000));
  const mm = String(Math.floor(sec / 60)).padStart(2, "0");
  const ss = String(sec % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

export interface LiveTrackerViewProps {
  activeBoarding: ActiveBoardingSession | null;
  spottings: LiveBusSpotting[];
  coinBalance: number;
  selectedOption: TransitOption | null;
  onFocusLocation: (lat: number, lng: number) => void;
  dark?: boolean;
}

export function LiveTrackerView({
  activeBoarding,
  spottings,
  coinBalance,
  selectedOption,
  onFocusLocation,
}: LiveTrackerViewProps) {
  const plannedFirstLeg = selectedOption?.legs[0] ?? null;
  const plannedLastLeg = selectedOption?.legs[selectedOption.legs.length - 1] ?? null;

  const [routeId, setRouteId] = useState<string>("R11");
  const [boardSource, setBoardSource] = useState<"planned" | "stop" | "gps">("stop");
  const [selectedHubIdx, setSelectedHubIdx] = useState<number>(0);
  const [exitHubIdx, setExitHubIdx] = useState<number>(1);
  const [exitSource, setExitSource] = useState<"planned" | "stop" | "gps">("stop");
  const [crowdLevel, setCrowdLevel] = useState<CrowdLevel>("seats");

  const [gpsCoord, setGpsCoord] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>("");
  const [elapsedLabel, setElapsedLabel] = useState<string>("00:00");
  const [lastReceipt, setLastReceipt] = useState<ExitBusResult | null>(null);

  useEffect(() => {
    if (plannedFirstLeg && !activeBoarding) {
      setRouteId(plannedFirstLeg.routeId);
      setBoardSource("planned");
    }
    if (activeBoarding?.plannedAlightStopName) {
      setExitSource("planned");
    } else {
      setExitSource("stop");
    }
  }, [plannedFirstLeg, activeBoarding]);

  useEffect(() => {
    if (!activeBoarding) return;
    setElapsedLabel(formatElapsed(activeBoarding.boardedAt));
    const timer = setInterval(() => {
      setElapsedLabel(formatElapsed(activeBoarding.boardedAt));
    }, 1000);
    return () => clearInterval(timer);
  }, [activeBoarding]);

  const sortedHubs = useMemo(
    () => [...KARACHI_TRANSIT_STOPS].sort((a, b) => a.name.localeCompare(b.name)),
    []
  );

  const requestGps = (onReady?: (loc: { lat: number; lng: number; label: string }) => void) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsStatus("Geolocation unavailable in this browser — pick a stop instead.");
      return;
    }
    setGpsStatus("Reading GPS location...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const loc = { lat, lng, label: findNearestHubName(lat, lng) };
        setGpsCoord(loc);
        setGpsStatus(`GPS locked: ${loc.label}`);
        onReady?.(loc);
      },
      () => {
        setGpsStatus("Location permission denied or timed out — use Stop Picker.");
      },
      { enableHighAccuracy: true, timeout: 4000, maximumAge: 15000 }
    );
  };

  const handleBoardConfirm = () => {
    setLastReceipt(null);
    let boardStopName = sortedHubs[selectedHubIdx].name;
    let boardLat = sortedHubs[selectedHubIdx].point.lat;
    let boardLng = sortedHubs[selectedHubIdx].point.lng;

    if (boardSource === "planned" && plannedFirstLeg) {
      boardStopName = plannedFirstLeg.boardStopName;
      boardLat = plannedFirstLeg.boardPoint.lat;
      boardLng = plannedFirstLeg.boardPoint.lng;
    } else if (boardSource === "gps" && gpsCoord) {
      boardStopName = gpsCoord.label;
      boardLat = gpsCoord.lat;
      boardLng = gpsCoord.lng;
    }

    boardBus({
      routeId,
      boardStopName,
      boardLat,
      boardLng,
      crowdLevel,
      plannedAlightStopName:
        boardSource === "planned" && plannedLastLeg ? plannedLastLeg.alightStopName : undefined,
      plannedAlightLat:
        boardSource === "planned" && plannedLastLeg ? plannedLastLeg.alightPoint.lat : undefined,
      plannedAlightLng:
        boardSource === "planned" && plannedLastLeg ? plannedLastLeg.alightPoint.lng : undefined,
      plannedBusDistanceM:
        boardSource === "planned" && selectedOption ? selectedOption.totalBusDistanceM : undefined,
      plannedWalkDistanceM:
        boardSource === "planned" && selectedOption ? selectedOption.totalWalkDistanceM : undefined,
    });

    onFocusLocation(boardLat, boardLng);
  };

  const handleExitConfirm = () => {
    if (!activeBoarding) return;
    let alightStopName = sortedHubs[exitHubIdx].name;
    let alightLat = sortedHubs[exitHubIdx].point.lat;
    let alightLng = sortedHubs[exitHubIdx].point.lng;

    if (
      exitSource === "planned" &&
      activeBoarding.plannedAlightStopName &&
      activeBoarding.plannedAlightLat !== undefined &&
      activeBoarding.plannedAlightLng !== undefined
    ) {
      alightStopName = activeBoarding.plannedAlightStopName;
      alightLat = activeBoarding.plannedAlightLat;
      alightLng = activeBoarding.plannedAlightLng;
    } else if (exitSource === "gps" && gpsCoord) {
      alightStopName = gpsCoord.label;
      alightLat = gpsCoord.lat;
      alightLng = gpsCoord.lng;
    }

    const result = exitBus({
      alightStopName,
      alightLat,
      alightLng,
    });
    setLastReceipt(result);
    onFocusLocation(alightLat, alightLng);
  };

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
      {/* ── Recent Completed Trip Receipt ───────────────────── */}
      {lastReceipt && !activeBoarding && (
        <div
          style={{
            padding: "12px 14px",
            borderRadius: "10px",
            background: "var(--card)",
            border: "1px solid var(--border)",
            fontSize: "12px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontWeight: 700, color: "var(--foreground)" }}>
            <span>Trip Logged (+{lastReceipt.coinsEarned} Coins)</span>
            <button
              type="button"
              onClick={() => setLastReceipt(null)}
              style={{ background: "transparent", border: "none", color: "var(--muted-foreground)", cursor: "pointer" }}
            >
              ✕
            </button>
          </div>
          <div style={{ marginTop: 6, color: "var(--foreground)", fontWeight: 600 }}>
            {lastReceipt.trip.routeId}: {lastReceipt.trip.boardStopName} ➔ {lastReceipt.trip.alightStopName}
          </div>
          <div style={{ marginTop: 6, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, color: "var(--muted-foreground)", fontSize: "11px" }}>
            <span>Bus: <strong>{lastReceipt.trip.busDistanceKm} km</strong></span>
            <span>Fare: <strong>Rs. {lastReceipt.trip.farePkr}</strong></span>
            <span>Saved: <strong>Rs. {lastReceipt.trip.savingsPkr}</strong></span>
            <span>Balance: <strong>{lastReceipt.newBalance}/{CASHOUT_THRESHOLD_COINS}</strong></span>
          </div>
        </div>
      )}

      {/* ── STATE A: Currently Riding ("I Exited" Controls) ─── */}
      {activeBoarding ? (
        <div
          style={{
            padding: "14px",
            borderRadius: "12px",
            background: "var(--card)",
            border: "1px solid var(--border)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span
              style={{
                background: "var(--muted)",
                color: "var(--foreground)",
                border: "1px solid var(--border)",
                fontSize: "12px",
                fontWeight: 800,
                padding: "3px 10px",
                borderRadius: "999px",
              }}
            >
              Riding {activeBoarding.routeId}
            </span>
            <span
              style={{
                fontFamily: "monospace",
                fontWeight: 700,
                fontSize: "13px",
                color: "var(--foreground)",
              }}
            >
              ● LIVE {elapsedLabel}
            </span>
          </div>

          <div style={{ marginTop: 10, fontSize: "12px", color: "var(--muted-foreground)" }}>
            Boarded at:{" "}
            <strong style={{ color: "var(--foreground)" }}>{activeBoarding.boardStopName}</strong>
          </div>
          <div style={{ fontSize: "11px", color: "var(--muted-foreground)", marginTop: 2 }}>
            ✓ Your live bus pin is broadcasting on the map
          </div>

          {/* Quick Crowd Level Update mid-ride */}
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--muted-foreground)", marginBottom: 5 }}>
              Update Crowd Level
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
              {(["seats", "standing", "crowded"] as CrowdLevel[]).map((lvl) => {
                const meta = CROWD_META[lvl];
                const active = activeBoarding.crowdLevel === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => updateLiveSpottingCrowd(lvl)}
                    style={{
                      padding: "6px 4px",
                      borderRadius: "8px",
                      fontSize: "11px",
                      fontWeight: 600,
                      cursor: "pointer",
                      border: active ? "1px solid var(--border)" : "1px solid transparent",
                      background: active ? "var(--secondary)" : "var(--card)",
                      color: active ? "var(--foreground)" : "var(--muted-foreground)",
                      transition: "all 0.15s ease",
                    }}
                  >
                    {meta.short}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Exit Stop Selection */}
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--muted-foreground)", marginBottom: 5 }}>
              Select Exit Stop
            </div>
            <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
              {activeBoarding.plannedAlightStopName && (
                <button
                  type="button"
                  onClick={() => setExitSource("planned")}
                  style={{
                    fontSize: "11px",
                    padding: "5px 10px",
                    borderRadius: "6px",
                    cursor: "pointer",
                    border: exitSource === "planned" ? "1px solid var(--border)" : "1px solid transparent",
                    background: exitSource === "planned" ? "var(--secondary)" : "var(--card)",
                    color: exitSource === "planned" ? "var(--foreground)" : "var(--muted-foreground)",
                  }}
                >
                  Route Stop
                </button>
              )}
              <button
                type="button"
                onClick={() => setExitSource("stop")}
                style={{
                  fontSize: "11px",
                  padding: "5px 10px",
                  borderRadius: "6px",
                  cursor: "pointer",
                  border: exitSource === "stop" ? "1px solid var(--border)" : "1px solid transparent",
                  background: exitSource === "stop" ? "var(--secondary)" : "var(--card)",
                  color: exitSource === "stop" ? "var(--foreground)" : "var(--muted-foreground)",
                }}
              >
                Pick Stop
              </button>
              <button
                type="button"
                onClick={() => {
                  setExitSource("gps");
                  requestGps();
                }}
                style={{
                  fontSize: "11px",
                  padding: "5px 10px",
                  borderRadius: "6px",
                  cursor: "pointer",
                  border: exitSource === "gps" ? "1px solid var(--border)" : "1px solid transparent",
                  background: exitSource === "gps" ? "var(--secondary)" : "var(--card)",
                  color: exitSource === "gps" ? "var(--foreground)" : "var(--muted-foreground)",
                }}
              >
                Use GPS
              </button>
            </div>

            {exitSource === "planned" && activeBoarding.plannedAlightStopName && (
              <div style={{ fontSize: "12px", padding: "8px 10px", borderRadius: "8px", background: "var(--secondary)", border: "1px solid var(--border)", color: "var(--foreground)" }}>
                {activeBoarding.plannedAlightStopName}
              </div>
            )}

            {exitSource === "stop" && (
              <select
                value={exitHubIdx}
                onChange={(e) => setExitHubIdx(Number(e.target.value))}
                style={{
                  width: "100%",
                  padding: "8px 10px",
                  borderRadius: "8px",
                  background: "var(--secondary)",
                  color: "var(--foreground)",
                  border: "1px solid var(--border)",
                  fontSize: "12px",
                }}
              >
                {sortedHubs.map((hub, i) => (
                  <option key={hub.name} value={i}>
                    {hub.name}
                  </option>
                ))}
              </select>
            )}

            {exitSource === "gps" && (
              <div style={{ fontSize: "11px", color: "var(--muted-foreground)" }}>
                {gpsStatus || "Acquiring GPS..."}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleExitConfirm}
            disabled={exitSource === "gps" && !gpsCoord}
            style={{
              marginTop: 14,
              width: "100%",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid var(--border)",
              background: exitSource === "gps" && !gpsCoord ? "var(--muted)" : "var(--secondary)",
              color: "var(--foreground)",
              fontWeight: 700,
              fontSize: "13px",
              cursor: exitSource === "gps" && !gpsCoord ? "not-allowed" : "pointer",
              transition: "all 0.15s ease",
            }}
          >
            I Exited Bus (+15 Coins)
          </button>
        </div>
      ) : (
        /* ── STATE B: Not Riding ("I Boarded" Form) ─────────── */
        <div
          style={{
            padding: "14px",
            borderRadius: "12px",
            background: "var(--card)",
            border: "1px solid var(--border)",
          }}
        >
          <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--foreground)", marginBottom: 10 }}>
            Board &amp; Spot a Live Bus
          </div>

          <label style={{ display: "block", fontSize: "11px", fontWeight: 600, color: "var(--muted-foreground)", marginBottom: 4 }}>
            Which Bus Route?
          </label>
          <select
            value={routeId}
            onChange={(e) => setRouteId(e.target.value)}
            style={{
              width: "100%",
              padding: "8px 10px",
              borderRadius: "8px",
              background: "var(--secondary)",
              color: "var(--foreground)",
              border: "1px solid var(--border)",
              fontSize: "13px",
              fontWeight: 600,
              marginBottom: 10,
            }}
          >
            {AVAILABLE_ROUTE_IDS.map((id) => (
              <option key={id} value={id}>
                Bus {id}
              </option>
            ))}
          </select>

          <label style={{ display: "block", fontSize: "11px", fontWeight: 600, color: "var(--muted-foreground)", marginBottom: 4 }}>
            Boarding Stop / Location
          </label>
          <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
            {plannedFirstLeg && (
              <button
                type="button"
                onClick={() => setBoardSource("planned")}
                style={{
                  fontSize: "11px",
                  padding: "5px 10px",
                  borderRadius: "6px",
                  cursor: "pointer",
                  border: boardSource === "planned" ? "1px solid var(--border)" : "1px solid transparent",
                  background: boardSource === "planned" ? "var(--secondary)" : "var(--card)",
                  color: boardSource === "planned" ? "var(--foreground)" : "var(--muted-foreground)",
                }}
              >
                Planned Stop
              </button>
            )}
            <button
              type="button"
              onClick={() => setBoardSource("stop")}
              style={{
                fontSize: "11px",
                padding: "5px 10px",
                borderRadius: "6px",
                cursor: "pointer",
                border: boardSource === "stop" ? "1px solid var(--border)" : "1px solid transparent",
                background: boardSource === "stop" ? "var(--secondary)" : "var(--card)",
                color: boardSource === "stop" ? "var(--foreground)" : "var(--muted-foreground)",
              }}
            >
              Pick Stop
            </button>
            <button
              type="button"
              onClick={() => {
                setBoardSource("gps");
                requestGps();
              }}
              style={{
                fontSize: "11px",
                padding: "5px 10px",
                borderRadius: "6px",
                cursor: "pointer",
                border: boardSource === "gps" ? "1px solid var(--border)" : "1px solid transparent",
                background: boardSource === "gps" ? "var(--secondary)" : "var(--card)",
                color: boardSource === "gps" ? "var(--foreground)" : "var(--muted-foreground)",
              }}
            >
              Use GPS
            </button>
          </div>

          {boardSource === "planned" && plannedFirstLeg && (
            <div
              style={{
                padding: "8px 10px",
                borderRadius: "8px",
                background: "var(--secondary)",
                border: "1px solid var(--border)",
                fontSize: "12px",
                color: "var(--foreground)",
                marginBottom: 10,
              }}
            >
              {plannedFirstLeg.boardStopName}
            </div>
          )}

          {boardSource === "stop" && (
            <select
              value={selectedHubIdx}
              onChange={(e) => setSelectedHubIdx(Number(e.target.value))}
              style={{
                width: "100%",
                padding: "8px 10px",
                borderRadius: "8px",
                background: "var(--secondary)",
                color: "var(--foreground)",
                border: "1px solid var(--border)",
                fontSize: "12px",
                marginBottom: 10,
              }}
            >
              {sortedHubs.map((hub, i) => (
                <option key={hub.name} value={i}>
                  {hub.name}
                </option>
              ))}
            </select>
          )}

          {boardSource === "gps" && (
            <div style={{ fontSize: "11px", color: "var(--muted-foreground)", marginBottom: 10 }}>
              {gpsStatus || "Acquiring GPS..."}
            </div>
          )}

          <label style={{ display: "block", fontSize: "11px", fontWeight: 600, color: "var(--muted-foreground)", marginBottom: 4 }}>
            Crowd Status Inside Bus
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6, marginBottom: 12 }}>
            {(["seats", "standing", "crowded"] as CrowdLevel[]).map((lvl) => {
              const meta = CROWD_META[lvl];
              const active = crowdLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setCrowdLevel(lvl)}
                  style={{
                    padding: "6px 4px",
                    borderRadius: "8px",
                    fontSize: "11px",
                    fontWeight: 600,
                    cursor: "pointer",
                    border: active ? "1px solid var(--border)" : "1px solid transparent",
                    background: active ? "var(--secondary)" : "var(--card)",
                    color: active ? "var(--foreground)" : "var(--muted-foreground)",
                    transition: "all 0.15s ease",
                  }}
                >
                  {meta.short}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleBoardConfirm}
            disabled={boardSource === "gps" && !gpsCoord}
            style={{
              width: "100%",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "none",
              background: boardSource === "gps" && !gpsCoord ? "var(--muted)" : "var(--foreground)",
              color: "var(--background)",
              fontWeight: 700,
              fontSize: "13px",
              cursor: boardSource === "gps" && !gpsCoord ? "not-allowed" : "pointer",
              transition: "all 0.15s ease",
            }}
          >
            I Boarded This Bus
          </button>
        </div>
      )}

      {/* ── Active Community Bus Spottings ───────────────────── */}
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--foreground)" }}>
            Live Buses on Map ({spottings.length})
          </span>
          <span style={{ fontSize: "11px", color: "var(--muted-foreground)" }}>
            {coinBalance} Coins
          </span>
        </div>

        {spottings.length === 0 ? (
          <div style={{ fontSize: "12px", color: "var(--muted-foreground)", padding: "12px", textAlign: "center", background: "var(--card)", borderRadius: "10px", border: "1px solid var(--border)" }}>
            No active bus reports right now. Tap &quot;I Boarded&quot; to share!
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {spottings.map((spot) => {
              const crowd = CROWD_META[spot.crowdLevel];
              return (
                <button
                  key={spot._id}
                  type="button"
                  onClick={() => onFocusLocation(spot.lat, spot.lng)}
                  style={{
                    textAlign: "left",
                    padding: "10px 12px",
                    borderRadius: "10px",
                    background: "var(--card)",
                    border: spot.isOwnSession
                      ? "1px solid var(--foreground)"
                      : "1px solid var(--border)",
                    cursor: "pointer",
                    width: "100%",
                    transition: "all 0.15s ease",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span
                      style={{
                        background: "var(--muted)",
                        color: "var(--foreground)",
                        border: "1px solid var(--border)",
                        fontSize: "11px",
                        fontWeight: 800,
                        padding: "1px 7px",
                        borderRadius: "999px",
                      }}
                    >
                      {spot.routeId} {spot.isOwnSession ? "• YOU" : ""}
                    </span>
                    <span style={{ fontSize: "10px", color: "var(--muted-foreground)" }}>
                      {formatTimeAgo(spot.spottedAt)}
                    </span>
                  </div>
                  <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--foreground)", marginTop: 5 }}>
                    {spot.stopName}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", marginTop: 3 }}>
                    <span style={{ color: "var(--muted-foreground)" }}>{crowd.label}</span>
                    <span style={{ color: "var(--foreground)", fontWeight: 600 }}>Locate →</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

interface LiveTrackerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeBoarding: ActiveBoardingSession | null;
  spottings: LiveBusSpotting[];
  coinBalance: number;
  selectedOption: TransitOption | null;
  onFocusLocation: (lat: number, lng: number) => void;
  dark?: boolean;
}

export default function LiveTrackerSheet({
  open,
  onOpenChange,
  activeBoarding,
  spottings,
  coinBalance,
  selectedOption,
  onFocusLocation,
}: LiveTrackerSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showOverlay={false}
        className="!fixed !z-50 !inset-[10px] !h-auto !w-auto !max-w-none rounded-xl border border-border shadow-2xl flex flex-col bg-background text-foreground overflow-hidden sm:!inset-y-0 sm:!right-0 sm:!left-auto sm:!h-full sm:!w-1/4 sm:!min-w-[320px] sm:!max-w-none sm:!rounded-none sm:!border-0 sm:!border-l sm:!border-border"
      >
        <SheetHeader className="px-5 pt-5 pb-3 border-b border-border">
          <SheetTitle className="text-base font-bold flex items-center gap-2 text-foreground">
            Live Bus Tracker
          </SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground">
            Crowdsource real-time bus spots &amp; earn Commute Coins
          </SheetDescription>
        </SheetHeader>

        <LiveTrackerView
          activeBoarding={activeBoarding}
          spottings={spottings}
          coinBalance={coinBalance}
          selectedOption={selectedOption}
          onFocusLocation={onFocusLocation}
        />
      </SheetContent>
    </Sheet>
  );
}
