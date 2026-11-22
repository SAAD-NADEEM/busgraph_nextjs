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
  CROWD_META,
  CrowdLevel,
  ExitBusResult,
  formatTimeAgo,
  LiveBusSpotting,
} from "@/lib/commuteTypes";
import { boardBus, exitBus, updateLiveSpottingCrowd } from "@/lib/commuteStore";
import { submitLiveBusSpotting } from "@/lib/spottingService";
import { useAuth } from "@/context/AuthContext";
import LiveCameraModal from "./LiveCameraModal";
import {
  Camera,
  MapPin,
  MapPinOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  Navigation,
  Bus,
  Eye,
  X,
} from "lucide-react";
import { GoogleLogo } from "./AuthPrompt";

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
  onSpottingCreated?: (spotting: LiveBusSpotting) => void;
  dark?: boolean;
}

export function LiveTrackerView({
  activeBoarding,
  spottings,
  coinBalance,
  selectedOption,
  onFocusLocation,
  onSpottingCreated,
}: LiveTrackerViewProps) {
  const { user, isAuthenticated, displayName, signInWithGoogle, refreshProfile } = useAuth();

  // ── Spotting Form State ─────────────────────────────────────
  const [spotRouteId, setSpotRouteId] = useState<string>("R11");
  const [spotGpsCoord, setSpotGpsCoord] = useState<{
    lat: number;
    lng: number;
    label: string;
  } | null>(null);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [crowdLevel, setCrowdLevel] = useState<CrowdLevel>("seats");

  // Camera State (Strictly live in-app WebRTC)
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Modal Lightbox for viewing photos
  const [viewingPhotoUrl, setViewingPhotoUrl] = useState<string | null>(null);

  // ── Legacy / Riding State ───────────────────────────────────
  const [exitHubIdx, setExitHubIdx] = useState<number>(1);
  const [exitSource, setExitSource] = useState<"planned" | "stop" | "gps">("stop");
  const [elapsedLabel, setElapsedLabel] = useState<string>("00:00");
  const [lastReceipt, setLastReceipt] = useState<ExitBusResult | null>(null);

  const sortedHubs = useMemo(
    () => [...KARACHI_TRANSIT_STOPS].sort((a, b) => a.name.localeCompare(b.name)),
    []
  );

  useEffect(() => {
    if (!activeBoarding) return;
    setElapsedLabel(formatElapsed(activeBoarding.boardedAt));
    const timer = setInterval(() => {
      setElapsedLabel(formatElapsed(activeBoarding.boardedAt));
    }, 1000);
    return () => clearInterval(timer);
  }, [activeBoarding]);

  // Request GPS position (strictly live location, no stop snapping)
  const requestGps = (onReady?: (loc: { lat: number; lng: number; label: string }) => void) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationError("Geolocation unavailable on this device");
      setIsLocating(false);
      return;
    }
    setIsLocating(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const loc = {
          lat,
          lng,
          label: `${lat.toFixed(5)}° N, ${lng.toFixed(5)}° E`,
        };
        setSpotGpsCoord(loc);
        setIsLocating(false);
        setLocationError(null);
        onReady?.(loc);
      },
      (err) => {
        setIsLocating(false);
        setSpotGpsCoord(null);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError("Location permission denied");
        } else {
          setLocationError("Unable to acquire live location");
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 }
    );
  };

  // Auto-request GPS once when view opens
  useEffect(() => {
    requestGps();
  }, []);

  const handlePhotoCaptured = (photoBlob: Blob, previewUrl: string) => {
    setCapturedBlob(photoBlob);
    setCapturedPreview(previewUrl);
    setSubmitFeedback(null);
  };

  const handleClearPhoto = () => {
    if (capturedPreview) {
      URL.revokeObjectURL(capturedPreview);
    }
    setCapturedBlob(null);
    setCapturedPreview(null);
  };

  const handleSubmitSpotting = async () => {
    if (!spotGpsCoord) {
      setSubmitFeedback({
        type: "error",
        message: "Live location is required to spot a bus. Please enable Location.",
      });
      requestGps();
      return;
    }

    if (!capturedBlob) {
      setSubmitFeedback({
        type: "error",
        message: "Live verification photo is required to report a bus and earn 8 coins.",
      });
      return;
    }

    if (!user) {
      setSubmitFeedback({
        type: "error",
        message: "Please sign in with Google to submit reports and claim rewards.",
      });
      return;
    }

    const lat = spotGpsCoord.lat;
    const lng = spotGpsCoord.lng;
    const stopName = `Live Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`;

    setSubmitting(true);
    setSubmitFeedback(null);

    try {
      const result = await submitLiveBusSpotting({
        userId: user.id,
        reporterName: displayName || "Passenger",
        routeId: spotRouteId,
        stopName,
        lat,
        lng,
        crowdLevel,
        photoBlob: capturedBlob,
      });

      if (!result.success || !result.spotting) {
        throw new Error(result.error || "Could not publish bus report.");
      }

      setSubmitFeedback({
        type: "success",
        message: result.reasoning
          ? `Verified: ${result.reasoning} (+8 Coins Credited)`
          : "Report verified! +8 Commute Coins credited to your account.",
      });

      // Clear captured photo
      handleClearPhoto();

      // Trigger map focus & parent callback
      onFocusLocation(lat, lng);
      onSpottingCreated?.(result.spotting);

      // Refresh auth profile to update live coin balance
      await refreshProfile();
    } catch (err: any) {
      console.error("Submission failed:", err);
      setSubmitFeedback({
        type: "error",
        message: err.message || "Failed to submit live spotting. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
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
    } else if (exitSource === "gps" && spotGpsCoord) {
      alightStopName = spotGpsCoord.label;
      alightLat = spotGpsCoord.lat;
      alightLng = spotGpsCoord.lng;
    }

    // Ride completion logged (0 coins per user rules)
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
      {/* ── Active Ride (If currently boarded) ────────────────── */}
      {activeBoarding && (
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
                background: "var(--secondary)",
                color: "var(--foreground)",
                border: "1px solid var(--border)",
                fontSize: "12px",
                fontWeight: 800,
                padding: "3px 10px",
                borderRadius: "999px",
              }}
            >
              Riding Bus {activeBoarding.routeId}
            </span>
            <span
              style={{
                fontFamily: "monospace",
                fontWeight: 700,
                fontSize: "13px",
                color: "var(--foreground)",
              }}
            >
              LIVE {elapsedLabel}
            </span>
          </div>

          <div style={{ marginTop: 10, fontSize: "12px", color: "var(--muted-foreground)" }}>
            Boarded at: <strong style={{ color: "var(--foreground)" }}>{activeBoarding.boardStopName}</strong>
          </div>

          {/* Quick Crowd Level Update */}
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--muted-foreground)", marginBottom: 5 }}>
              Update In-Bus Crowd Level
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
              Alighting Stop
            </div>
            <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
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
          </div>

          <button
            type="button"
            onClick={handleExitConfirm}
            style={{
              marginTop: 14,
              width: "100%",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid var(--border)",
              background: "var(--secondary)",
              color: "var(--foreground)",
              fontWeight: 700,
              fontSize: "13px",
              cursor: "pointer",
            }}
          >
            Complete Ride (Save to Commute Stats)
          </button>
        </div>
      )}

      {/* ── Spot a Live Bus Form (+8 Coins) ─────────────────── */}
      <div
        style={{
          padding: "16px",
          borderRadius: "14px",
          background: "var(--card)",
          border: "1px solid var(--border)",
          boxShadow: "0 4px 16px rgba(0,0,0,0.15)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
          <div>
            <div style={{ fontSize: "14px", fontWeight: 800, color: "var(--foreground)" }}>
              Spot a Live Bus
            </div>
            <div style={{ fontSize: "11px", color: "var(--muted-foreground)", marginTop: 2 }}>
              Snap an on-spot photo to verify real bus presence
            </div>
          </div>
          <span
            style={{
              background: "var(--secondary)",
              border: "1px solid var(--border)",
              color: "var(--foreground)",
              fontSize: "11px",
              fontWeight: 800,
              padding: "3px 8px",
              borderRadius: "999px",
            }}
          >
            +8 Coins
          </span>
        </div>

        {/* Feedback Alert */}
        {submitFeedback && (
          <div
            style={{
              padding: "10px 12px",
              borderRadius: "8px",
              marginBottom: 12,
              fontSize: "12px",
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: submitFeedback.type === "success" ? "var(--secondary)" : "var(--destructive)/10",
              border: `1px solid ${submitFeedback.type === "success" ? "var(--border)" : "var(--destructive)"}`,
              color: submitFeedback.type === "success" ? "var(--foreground)" : "var(--destructive)",
            }}
          >
            {submitFeedback.type === "success" ? (
              <CheckCircle2 size={16} />
            ) : (
              <AlertCircle size={16} />
            )}
            <span style={{ flex: 1, lineHeight: 1.4 }}>{submitFeedback.message}</span>
            <button
              type="button"
              onClick={() => setSubmitFeedback(null)}
              style={{ background: "transparent", border: "none", color: "inherit", cursor: "pointer" }}
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Route Selector */}
        <div style={{ marginBottom: 12 }}>
          <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "var(--muted-foreground)", marginBottom: 4 }}>
            BUS ROUTE NUMBER
          </label>
          <select
            value={spotRouteId}
            onChange={(e) => setSpotRouteId(e.target.value)}
            style={{
              width: "100%",
              padding: "9px 12px",
              borderRadius: "8px",
              background: "var(--secondary)",
              color: "var(--foreground)",
              border: "1px solid var(--border)",
              fontSize: "13px",
              fontWeight: 700,
            }}
          >
            {AVAILABLE_ROUTE_IDS.map((id) => (
              <option key={id} value={id}>
                Route {id}
              </option>
            ))}
          </select>
        </div>

        {/* Location Picker (Pure Live GPS - No Stop Snapping) */}
        <div style={{ marginBottom: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 5 }}>
            <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--muted-foreground)" }}>
              CURRENT LIVE LOCATION
            </label>
            {spotGpsCoord && (
              <span
                style={{
                  fontSize: "10px",
                  fontWeight: 600,
                  color: "#22c55e",
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#22c55e", display: "inline-block" }} />
                Live GPS Locked
              </span>
            )}
          </div>

          {/* Location Box (Pure Live GPS coordinates, greyed out if disabled/unavailable) */}
          <div
            style={{
              padding: "10px 12px",
              borderRadius: "8px",
              background: !spotGpsCoord ? "var(--muted)" : "var(--secondary)",
              border: `1px ${!spotGpsCoord ? "dashed" : "solid"} var(--border)`,
              opacity: !spotGpsCoord ? 0.6 : 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              transition: "all 0.2s ease",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0, flex: 1 }}>
              {isLocating ? (
                <Loader2 size={15} className="animate-spin text-muted-foreground flex-shrink-0" />
              ) : spotGpsCoord ? (
                <Navigation size={15} style={{ color: "var(--primary, #f97316)", flexShrink: 0 }} />
              ) : (
                <MapPinOff size={15} style={{ color: "var(--muted-foreground)", flexShrink: 0 }} />
              )}

              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 700,
                    color: spotGpsCoord ? "var(--foreground)" : "var(--muted-foreground)",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {isLocating
                    ? "Acquiring live GPS fix..."
                    : spotGpsCoord
                    ? spotGpsCoord.label
                    : "Location unavailable"}
                </div>
                {spotGpsCoord && (
                  <div style={{ fontSize: "10px", color: "var(--muted-foreground)", marginTop: 1 }}>
                    Raw Device GPS • Pure Coordinates (No Stop Snapping)
                  </div>
                )}
              </div>
            </div>

            {spotGpsCoord ? (
              <button
                type="button"
                onClick={() => requestGps()}
                disabled={isLocating}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "var(--muted-foreground)",
                  cursor: "pointer",
                  padding: 4,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
                title="Refresh Live Location"
              >
                <RefreshCw size={13} className={isLocating ? "animate-spin" : ""} />
              </button>
            ) : null}
          </div>

          {/* Under-text: If not enabled, grey it and put a small text under it saying "enable Location" */}
          {!spotGpsCoord ? (
            <div
              style={{
                marginTop: 6,
                display: "flex",
                alignItems: "center",
                gap: 5,
                fontSize: "11px",
              }}
            >
              <AlertCircle size={12} style={{ color: "#f59e0b", flexShrink: 0 }} />
              <span style={{ color: "var(--muted-foreground)" }}>
                {locationError ? `${locationError}. ` : "Location not detected. "}
              </span>
              <button
                type="button"
                onClick={() => requestGps()}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  fontSize: "11px",
                  fontWeight: 700,
                  color: "var(--primary, #f97316)",
                  cursor: "pointer",
                  textDecoration: "underline",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 3,
                }}
              >
                enable Location
              </button>
            </div>
          ) : (
            <div
              style={{
                marginTop: 5,
                fontSize: "10px",
                color: "var(--muted-foreground)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <span>Device GPS locked • Correlated to route polyline</span>
              <button
                type="button"
                onClick={() => requestGps()}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  fontSize: "10px",
                  color: "var(--muted-foreground)",
                  textDecoration: "underline",
                  cursor: "pointer",
                }}
              >
                Re-scan
              </button>
            </div>
          )}
        </div>

        {/* Crowd Level */}
        <div style={{ marginBottom: 14 }}>
          <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "var(--muted-foreground)", marginBottom: 4 }}>
            PASSENGER CROWD CAPACITY
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
            {(["seats", "standing", "crowded"] as CrowdLevel[]).map((lvl) => {
              const meta = CROWD_META[lvl];
              const active = crowdLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setCrowdLevel(lvl)}
                  style={{
                    padding: "7px 4px",
                    borderRadius: "8px",
                    fontSize: "11px",
                    fontWeight: 600,
                    cursor: "pointer",
                    border: active ? "1px solid var(--border)" : "1px solid transparent",
                    background: active ? "var(--secondary)" : "var(--muted)",
                    color: active ? "var(--foreground)" : "var(--muted-foreground)",
                  }}
                >
                  {meta.short}
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Mandatory In-App Live Camera Verification Card ─── */}
        <div
          style={{
            padding: "12px",
            borderRadius: "10px",
            background: "var(--secondary)",
            border: "1px solid var(--border)",
            marginBottom: 14,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--foreground)", display: "flex", alignItems: "center", gap: 6 }}>
              <Camera size={14} />
              <span>MANDATORY ON-SPOT PHOTO</span>
            </span>
            <span style={{ fontSize: "10px", color: "var(--muted-foreground)" }}>
              In-App Live Camera Only
            </span>
          </div>

          {capturedPreview ? (
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <div
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: "8px",
                  overflow: "hidden",
                  border: "2px solid var(--border)",
                  flexShrink: 0,
                  position: "relative",
                  background: "#000",
                }}
              >
                <img
                  src={capturedPreview}
                  alt="Captured bus"
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              </div>

              <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: "11px", fontWeight: 700, color: "var(--foreground)" }}>
                  <CheckCircle2 size={14} />
                  <span>Photo Ready</span>
                </div>
                <div style={{ fontSize: "10px", color: "var(--muted-foreground)", lineHeight: 1.3 }}>
                  Live WebRTC frame captured • Ready to verify bus presence
                </div>
                <button
                  type="button"
                  onClick={() => setIsCameraOpen(true)}
                  style={{
                    alignSelf: "flex-start",
                    marginTop: 2,
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    padding: "4px 8px",
                    borderRadius: "6px",
                    background: "var(--card)",
                    border: "1px solid var(--border)",
                    color: "var(--foreground)",
                    fontSize: "10px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <RefreshCw size={10} />
                  <span>Retake</span>
                </button>
              </div>
            </div>
          ) : (
            <div>
              <button
                type="button"
                onClick={() => setIsCameraOpen(true)}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: "8px",
                  border: "1px solid var(--border)",
                  background: "var(--card)",
                  color: "var(--foreground)",
                  fontSize: "12px",
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
              >
                <Camera size={16} />
                <span>Open Live Camera to Snap Bus</span>
              </button>
              <div style={{ fontSize: "10px", color: "var(--muted-foreground)", textAlign: "center", marginTop: 6 }}>
                Anti-Fraud: Uploads from device gallery or external camera apps are disabled.
              </div>
            </div>
          )}
        </div>

        {/* Submit or Google Sign-In Button */}
        {!isAuthenticated ? (
          <div
            style={{
              padding: "10px 12px",
              borderRadius: "8px",
              background: "var(--secondary)",
              border: "1px solid var(--border)",
              display: "flex",
              flexDirection: "column",
              gap: 8,
              textAlign: "center",
            }}
          >
            <span style={{ fontSize: "11px", color: "var(--muted-foreground)" }}>
              Sign in with Google to submit reports and accumulate Commute Coins
            </span>
            <button
              type="button"
              onClick={() => signInWithGoogle()}
              style={{
                width: "100%",
                padding: "8px 12px",
                borderRadius: "6px",
                background: "var(--foreground)",
                color: "var(--background)",
                border: "none",
                fontSize: "12px",
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                cursor: "pointer",
              }}
            >
              <GoogleLogo size={14} />
              <span>Sign In with Google</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleSubmitSpotting}
            disabled={!capturedBlob || submitting || !spotGpsCoord}
            style={{
              width: "100%",
              padding: "11px 14px",
              borderRadius: "8px",
              border: "none",
              background: !capturedBlob || submitting || !spotGpsCoord ? "var(--muted)" : "var(--foreground)",
              color: !capturedBlob || submitting || !spotGpsCoord ? "var(--muted-foreground)" : "var(--background)",
              fontSize: "13px",
              fontWeight: 800,
              cursor: !capturedBlob || submitting || !spotGpsCoord ? "not-allowed" : "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              transition: "all 0.15s ease",
            }}
          >
            {submitting ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>Verifying Route & Bus AI...</span>
              </>
            ) : !spotGpsCoord ? (
              <>
                <Navigation size={15} />
                <span>Enable Location to Submit</span>
              </>
            ) : (
              <>
                <Bus size={16} />
                <span>Submit Live Bus Report (+8 Coins)</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* ── Active Community Bus Spottings List ───────────────── */}
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <span style={{ fontSize: "13px", fontWeight: 800, color: "var(--foreground)" }}>
            Live Buses on Map ({spottings.length})
          </span>
          <span style={{ fontSize: "11px", color: "var(--muted-foreground)" }}>
            Balance: {coinBalance} Coins
          </span>
        </div>

        {spottings.length === 0 ? (
          <div
            style={{
              fontSize: "12px",
              color: "var(--muted-foreground)",
              padding: "16px",
              textAlign: "center",
              background: "var(--card)",
              borderRadius: "10px",
              border: "1px solid var(--border)",
            }}
          >
            No active bus reports right now. Be the first to spot a bus above!
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {spottings.map((spot) => {
              const crowd = CROWD_META[spot.crowdLevel];
              return (
                <div
                  key={spot._id}
                  style={{
                    padding: "12px",
                    borderRadius: "10px",
                    background: "var(--card)",
                    border: spot.isOwnSession
                      ? "1px solid var(--foreground)"
                      : "1px solid var(--border)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span
                        style={{
                          background: "var(--secondary)",
                          color: "var(--foreground)",
                          border: "1px solid var(--border)",
                          fontSize: "11px",
                          fontWeight: 800,
                          padding: "2px 8px",
                          borderRadius: "999px",
                        }}
                      >
                        {spot.routeId}
                      </span>
                      {spot.isOwnSession && (
                        <span style={{ fontSize: "10px", fontWeight: 700, color: "var(--foreground)" }}>
                          (You)
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: "11px", color: "var(--muted-foreground)" }}>
                      {formatTimeAgo(spot.spottedAt)}
                    </span>
                  </div>

                  <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    {spot.photoUrl && (
                      <button
                        type="button"
                        onClick={() => setViewingPhotoUrl(spot.photoUrl!)}
                        style={{
                          width: 52,
                          height: 52,
                          borderRadius: "6px",
                          overflow: "hidden",
                          border: "1px solid var(--border)",
                          flexShrink: 0,
                          background: "#000",
                          cursor: "pointer",
                          padding: 0,
                          position: "relative",
                        }}
                        title="Click to view full verification photo"
                      >
                        <img
                          src={spot.photoUrl}
                          alt="Bus verification"
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                        <div
                          style={{
                            position: "absolute",
                            bottom: 2,
                            right: 2,
                            background: "rgba(0,0,0,0.6)",
                            borderRadius: "3px",
                            padding: "1px 3px",
                            color: "white",
                          }}
                        >
                          <Eye size={10} />
                        </div>
                      </button>
                    )}

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--foreground)" }}>
                        {spot.stopName}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "11px", marginTop: 2 }}>
                        <span style={{ color: "var(--muted-foreground)" }}>Crowd: {crowd.label}</span>
                      </div>
                      <div style={{ fontSize: "10px", color: "var(--muted-foreground)", marginTop: 2 }}>
                        Reported by {spot.reportedBy}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", justifyContent: "flex-end", borderTop: "1px solid var(--border)", paddingTop: 6 }}>
                    <button
                      type="button"
                      onClick={() => onFocusLocation(spot.lat, spot.lng)}
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "var(--foreground)",
                        fontSize: "11px",
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: 4,
                        padding: "2px 6px",
                      }}
                    >
                      <Navigation size={12} />
                      <span>Locate on Map</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Live In-App Camera Modal (WebRTC Only) ─────────────── */}
      <LiveCameraModal
        open={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onPhotoCaptured={handlePhotoCaptured}
      />

      {/* ── Lightbox for Viewing Spotting Photo ────────────────── */}
      {viewingPhotoUrl && (
        <div
          onClick={() => setViewingPhotoUrl(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 110,
            background: "rgba(0,0,0,0.85)",
            backdropFilter: "blur(6px)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: "460px",
              width: "100%",
              background: "var(--card)",
              borderRadius: "12px",
              overflow: "hidden",
              border: "1px solid var(--border)",
              boxShadow: "0 20px 40px rgba(0,0,0,0.5)",
            }}
          >
            <div
              style={{
                padding: "10px 14px",
                borderBottom: "1px solid var(--border)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--foreground)" }}>
                Verified On-Spot Bus Photo
              </span>
              <button
                type="button"
                onClick={() => setViewingPhotoUrl(null)}
                style={{ background: "transparent", border: "none", color: "var(--muted-foreground)", cursor: "pointer" }}
              >
                <X size={16} />
              </button>
            </div>
            <div style={{ width: "100%", height: "300px", background: "#000" }}>
              <img
                src={viewingPhotoUrl}
                alt="Bus verification detail"
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
              />
            </div>
            <div style={{ padding: "8px 12px", fontSize: "11px", color: "var(--muted-foreground)", textAlign: "center" }}>
              Live in-app capture • Anti-fraud timestamped
            </div>
          </div>
        </div>
      )}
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
  onSpottingCreated?: (spotting: LiveBusSpotting) => void;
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
  onSpottingCreated,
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
            Crowdsource real-time bus spottings &amp; earn +8 Commute Coins
          </SheetDescription>
        </SheetHeader>

        <LiveTrackerView
          activeBoarding={activeBoarding}
          spottings={spottings}
          coinBalance={coinBalance}
          selectedOption={selectedOption}
          onFocusLocation={onFocusLocation}
          onSpottingCreated={onSpottingCreated}
        />
      </SheetContent>
    </Sheet>
  );
}
