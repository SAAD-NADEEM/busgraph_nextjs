"use client";
import { useState } from "react";
import { Marker } from "react-map-gl/mapbox";
import { getRouteColor } from "@/lib/routeColors";
import { formatTimeAgo } from "@/lib/commuteTypes";
import type { LiveDriverBus } from "@/lib/driverService";

interface LiveBusMarkersProps {
  buses: LiveDriverBus[];
  dark?: boolean;
}

/**
 * Renders active driver-transmitted live buses on the Mapbox map.
 * Each marker displays its route badge and an expandable status card.
 */
export default function LiveBusMarkers({ buses }: LiveBusMarkersProps) {
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);

  return (
    <>
      {buses.map((bus) => {
        const routeColor = getRouteColor(bus.routeId);
        const isOpen = selectedDriverId === bus.driverId;

        return (
          <Marker
            key={bus.driverId}
            longitude={bus.lng}
            latitude={bus.lat}
            anchor="center"
            style={{ zIndex: isOpen ? 20 : 8 }}
          >
            <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center" }}>
              {isOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    position: "absolute",
                    bottom: "38px",
                    width: "210px",
                    padding: "10px 12px",
                    borderRadius: "10px",
                    background: "var(--card)",
                    border: "1px solid var(--border)",
                    color: "var(--foreground)",
                    boxShadow: "0 8px 24px rgba(0, 0, 0, 0.38)",
                    fontSize: "12px",
                    zIndex: 25,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 6,
                    }}
                  >
                    <span
                      style={{
                        background: routeColor,
                        color: "#ffffff",
                        fontWeight: 700,
                        fontSize: "11px",
                        padding: "2px 8px",
                        borderRadius: "999px",
                      }}
                    >
                      {bus.routeId} Live
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedDriverId(null)}
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "var(--muted-foreground)",
                        cursor: "pointer",
                        fontSize: "13px",
                        padding: "0 2px",
                      }}
                      aria-label="Close bus details"
                    >
                      ✕
                    </button>
                  </div>

                  <div style={{ fontWeight: 600, fontSize: "12px", marginBottom: 3 }}>
                    {bus.driverName}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: "11px",
                      color: "var(--muted-foreground)",
                    }}
                  >
                    <span>{Math.round(bus.speedKmh)} km/h</span>
                    <span>{formatTimeAgo(bus.updatedAt)}</span>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedDriverId(isOpen ? null : bus.driverId);
                }}
                title={`${bus.routeId} (${Math.round(bus.speedKmh)} km/h) - ${formatTimeAgo(bus.updatedAt)}`}
                style={{
                  position: "relative",
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  padding: "4px 9px",
                  borderRadius: "999px",
                  background: routeColor,
                  color: "#ffffff",
                  border: "2px solid #ffffff",
                  boxShadow: "0 4px 12px rgba(0, 0, 0, 0.45)",
                  fontSize: "11px",
                  fontWeight: 800,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                <span
                  className="animate-ping"
                  style={{
                    position: "absolute",
                    inset: -3,
                    borderRadius: "999px",
                    background: routeColor,
                    opacity: 0.35,
                    pointerEvents: "none",
                  }}
                />
                <span style={{ position: "relative" }}>{bus.routeId}</span>
              </button>
            </div>
          </Marker>
        );
      })}
    </>
  );
}
