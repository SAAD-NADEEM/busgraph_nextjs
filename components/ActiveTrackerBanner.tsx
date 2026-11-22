"use client";

import React from "react";
import {
  TrackingState,
  MovementClass,
  TransitTrackingContext,
  DetectionStop,
} from "@/lib/transitDetector";
import {
  Radio,
  CheckCircle2,
  X,
  Navigation,
  Compass,
  AlertCircle,
} from "lucide-react";

interface ActiveTrackerBannerProps {
  isTracking: boolean;
  isBannerVisible?: boolean;
  trackingState: TrackingState;
  context: TransitTrackingContext | null;
  movementClass: MovementClass;
  currentSpeedKmh: number;
  sustainedSeconds: number;
  elapsedSeconds: number;
  detectedBoardStop: DetectionStop | null;
  detectedAlightStop: DetectionStop | null;
  gpsError: string | null;
  onManualBoard: () => void;
  onConfirmAlight: () => void;
  onHide: () => void;
  onCancel: () => void;
}

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

export default function ActiveTrackerBanner({
  isTracking,
  isBannerVisible = true,
  trackingState,
  context,
  movementClass,
  currentSpeedKmh,
  sustainedSeconds,
  elapsedSeconds,
  detectedBoardStop,
  detectedAlightStop,
  gpsError,
  onManualBoard,
  onConfirmAlight,
  onHide,
  onCancel,
}: ActiveTrackerBannerProps) {
  if (!isTracking || !context || !isBannerVisible) return null;

  const progressPct = Math.min(100, Math.round((sustainedSeconds / 60) * 100));

  return (
    <div
      style={{
        position: "absolute",
        bottom: 20,
        left: "50%",
        transform: "translateX(-50%)",
        width: "410px",
        maxWidth: "92vw",
        background: "var(--card)",
        color: "var(--foreground)",
        border: "1px solid var(--border)",
        borderRadius: "14px",
        boxShadow: "0 10px 40px rgba(0,0,0,0.45)",
        backdropFilter: "blur(12px)",
        padding: "14px 16px",
        zIndex: 45,
        display: "flex",
        flexDirection: "column",
        gap: "10px",
        transition: "all 0.2s ease-in-out",
      }}
    >
      {/* Top Header Row */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background:
                trackingState === "ON_BOARD"
                  ? "var(--primary)"
                  : "var(--muted-foreground)",
              boxShadow:
                trackingState === "ON_BOARD"
                  ? "0 0 8px var(--primary)"
                  : "none",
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
            Passive Transit Engine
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
            {context.routeId}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            style={{
              fontSize: "12px",
              fontFamily: "monospace",
              fontWeight: 700,
              color: "var(--foreground)",
            }}
          >
            {formatDuration(elapsedSeconds)}
          </span>
          <button
            type="button"
            onClick={onHide}
            title="Hide from map (tracking continues in background)"
            style={{
              background: "transparent",
              border: "none",
              color: "var(--muted-foreground)",
              cursor: "pointer",
              padding: "2px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: "4px",
            }}
            aria-label="Hide tracking banner"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* GPS Warning if any */}
      {gpsError && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 6,
            fontSize: "11px",
            color: "var(--destructive)",
            background: "var(--secondary)",
            padding: "6px 10px",
            borderRadius: "6px",
            border: "1px solid var(--border)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <AlertCircle size={14} />
            <span>GPS Warning: {gpsError}</span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            style={{
              background: "transparent",
              border: "1px solid var(--border)",
              color: "var(--foreground)",
              fontSize: "10px",
              padding: "2px 6px",
              borderRadius: "4px",
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            Cancel Session
          </button>
        </div>
      )}

      {/* Detection State Info */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 4,
          padding: "10px",
          borderRadius: "8px",
          background: "var(--secondary)",
          border: "1px solid var(--border)",
        }}
      >
        {trackingState === "SEARCHING_STOP" && (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "12px", fontWeight: 700 }}>
              <Navigation size={14} />
              <span>Layer 2: Approaching Stop</span>
            </div>
            <div style={{ fontSize: "11px", color: "var(--muted-foreground)" }}>
              Walk to {context.boardStop.name} (80m geofence active)
            </div>
          </>
        )}

        {trackingState === "AT_STOP" && (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "12px", fontWeight: 700 }}>
              <Radio size={14} />
              <span>At Stop: {detectedBoardStop?.name || context.boardStop.name}</span>
            </div>
            <div style={{ fontSize: "11px", color: "var(--muted-foreground)" }}>
              Waiting for bus boarding ({movementClass} • {currentSpeedKmh} km/h)
            </div>
          </>
        )}

        {trackingState === "CONFIRMING_BOARDING" && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", fontWeight: 700 }}>
              <span>Layer 4: Sustained Speed Confirm</span>
              <span>{sustainedSeconds}/60s</span>
            </div>
            <div
              style={{
                height: 4,
                borderRadius: "999px",
                background: "var(--muted)",
                overflow: "hidden",
                margin: "2px 0",
              }}
            >
              <div
                style={{
                  width: `${progressPct}%`,
                  height: "100%",
                  background: "var(--foreground)",
                  transition: "width 0.2s linear",
                }}
              />
            </div>
            <div style={{ fontSize: "11px", color: "var(--muted-foreground)" }}>
              Vehicle velocity detected ({currentSpeedKmh} km/h). Confirming bus ride...
            </div>
          </>
        )}

        {trackingState === "ON_BOARD" && (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "12px", fontWeight: 700 }}>
              <Compass size={14} />
              <span>Transit Verified • On Route {context.routeId}</span>
            </div>
            <div style={{ fontSize: "11px", color: "var(--muted-foreground)" }}>
              Speed: {currentSpeedKmh} km/h • En route to {context.alightStop.name}
            </div>
          </>
        )}

        {trackingState === "ALIGHT_PROMPT" && (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "12px", fontWeight: 700 }}>
              <CheckCircle2 size={14} />
              <span>Alighting Detected Near {detectedAlightStop?.name || context.alightStop.name}</span>
            </div>
            <div style={{ fontSize: "11px", color: "var(--muted-foreground)" }}>
              Speed dropped to {currentSpeedKmh} km/h. Tap to finish ride or auto-confirms in 5 mins.
            </div>
          </>
        )}

        {trackingState === "COMPLETED" && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "12px", fontWeight: 700 }}>
            <CheckCircle2 size={14} />
            <span>Trip Verified &amp; Saved to Dashboard</span>
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div style={{ display: "flex", gap: 8 }}>
        {trackingState === "ALIGHT_PROMPT" ? (
          <button
            type="button"
            onClick={onConfirmAlight}
            style={{
              flex: 1,
              padding: "9px 12px",
              borderRadius: "8px",
              background: "var(--foreground)",
              color: "var(--background)",
              border: "none",
              fontSize: "12px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Confirm Alight &amp; Save Ride
          </button>
        ) : trackingState === "ON_BOARD" ? (
          <button
            type="button"
            onClick={onConfirmAlight}
            style={{
              flex: 1,
              padding: "9px 12px",
              borderRadius: "8px",
              background: "var(--primary)",
              color: "var(--primary-foreground)",
              border: "none",
              fontSize: "12px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            End Ride &amp; Log Trip
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={onManualBoard}
              style={{
                flex: 1,
                padding: "8px 10px",
                borderRadius: "8px",
                background: "var(--secondary)",
                color: "var(--foreground)",
                border: "1px solid var(--border)",
                fontSize: "11px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Force Board Bus
            </button>
            <button
              type="button"
              onClick={onConfirmAlight}
              style={{
                flex: 1,
                padding: "8px 10px",
                borderRadius: "8px",
                background: "var(--secondary)",
                color: "var(--foreground)",
                border: "1px solid var(--border)",
                fontSize: "11px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Manual Complete
            </button>
          </>
        )}
      </div>
    </div>
  );
}
