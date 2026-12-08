"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Map, { Layer, Marker, Source } from "react-map-gl/mapbox";
import { Crosshair, LogOut, Play, RefreshCw, Square } from "lucide-react";
import { getRouteColor } from "@/lib/routeColors";
import { watchResilientPosition } from "@/lib/geolocation";
import type { RouteData } from "@/components/AllRoutesLayer";
import {
  fetchOwnLiveBus,
  upsertDriverBusState,
  type DriverProfile,
} from "@/lib/driverService";
import "mapbox-gl/dist/mapbox-gl.css";

interface DriverConsoleProps {
  driver: DriverProfile;
  onSignOut: () => void;
}

interface GpsPoint {
  lat: number;
  lng: number;
  heading: number;
  speedKmh: number;
}

function formatDuration(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, "0")).join(":");
}

export default function DriverConsole({ driver, onSignOut }: DriverConsoleProps) {
  const [routeSegments, setRouteSegments] = useState<RouteData[]>([]);
  const [gps, setGps] = useState<GpsPoint | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsRetryKey, setGpsRetryKey] = useState(0);
  const [isMoving, setIsMoving] = useState(false);
  const [tripStartedAt, setTripStartedAt] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [actionBusy, setActionBusy] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const mapRef = useRef<any>(null);
  const lastPushMsRef = useRef<number>(0);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const isMovingRef = useRef(false);
  const tripStartedAtRef = useRef<string | null>(null);

  isMovingRef.current = isMoving;
  tripStartedAtRef.current = tripStartedAt;

  const routeColor = getRouteColor(driver.assignedRouteId);

  // 1. Load only the driver's assigned route polyline
  useEffect(() => {
    fetch("/api/all-routes")
      .then((res) => (res.ok ? res.json() : []))
      .then((all: RouteData[]) => {
        const target = driver.assignedRouteId.toUpperCase();
        const matching = all.filter(
          (r) => r.routeId.split("_")[0].toUpperCase() === target
        );
        setRouteSegments(matching);
      })
      .catch(() => {});
  }, [driver.assignedRouteId]);

  // 2. Restore prior live_buses trip state if driver refreshes mid-trip
  useEffect(() => {
    fetchOwnLiveBus(driver.userId).then((existing) => {
      if (existing && existing.isMoving) {
        setIsMoving(true);
        setTripStartedAt(existing.tripStartedAt ?? new Date().toISOString());
      }
    });
  }, [driver.userId]);

  // 3. Fit map bounds to assigned route once loaded
  useEffect(() => {
    if (!mapRef.current || routeSegments.length === 0) return;
    let minLng = Infinity;
    let minLat = Infinity;
    let maxLng = -Infinity;
    let maxLat = -Infinity;

    for (const seg of routeSegments) {
      for (const [lng, lat] of seg.coordinates) {
        if (lng < minLng) minLng = lng;
        if (lat < minLat) minLat = lat;
        if (lng > maxLng) maxLng = lng;
        if (lat > maxLat) maxLat = lat;
      }
    }

    if (Number.isFinite(minLng)) {
      mapRef.current.fitBounds(
        [
          [minLng, minLat],
          [maxLng, maxLat],
        ],
        { padding: 56, duration: 700 }
      );
    }
  }, [routeSegments]);

  // 4. Continuous resilient GPS watcher (high accuracy with automatic network fallback)
  useEffect(() => {
    const stopWatch = watchResilientPosition(
      (point) => {
        const next: GpsPoint = {
          lat: point.lat,
          lng: point.lng,
          heading: point.heading,
          speedKmh: point.speedKmh,
        };
        setGps(next);
        setGpsError(null);

        if (isMovingRef.current) {
          const now = Date.now();
          if (now - lastPushMsRef.current >= 3000) {
            lastPushMsRef.current = now;
            upsertDriverBusState({
              driverId: driver.userId,
              routeId: driver.assignedRouteId,
              driverName: driver.fullName,
              lat: next.lat,
              lng: next.lng,
              heading: next.heading,
              speedKmh: next.speedKmh,
              isMoving: true,
              tripStartedAt: tripStartedAtRef.current,
            }).then((res) => {
              if (res.error) setSyncError(res.error);
              else setSyncError(null);
            });
          }
        }
      },
      (message) => {
        setGpsError(message);
      }
    );

    return stopWatch;
  }, [driver.userId, driver.assignedRouteId, driver.fullName, gpsRetryKey]);

  // 5. Elapsed trip timer
  useEffect(() => {
    if (!isMoving || !tripStartedAt) {
      setElapsedSeconds(0);
      return;
    }
    const updateElapsed = () => {
      const sec = Math.max(
        0,
        Math.floor((Date.now() - new Date(tripStartedAt).getTime()) / 1000)
      );
      setElapsedSeconds(sec);
    };
    updateElapsed();
    const timer = setInterval(updateElapsed, 1000);
    return () => clearInterval(timer);
  }, [isMoving, tripStartedAt]);

  // 6. Screen Wake Lock while trip is active
  useEffect(() => {
    const manageWakeLock = async () => {
      if (isMoving && "wakeLock" in navigator) {
        try {
          wakeLockRef.current = await navigator.wakeLock.request("screen");
        } catch {
          // Ignore if browser blocks wake lock
        }
      } else if (!isMoving && wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
        } catch {
          // Ignore
        }
        wakeLockRef.current = null;
      }
    };
    manageWakeLock();

    return () => {
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [isMoving]);

  const routeGeoJson = useMemo(() => {
    return {
      type: "FeatureCollection" as const,
      features: routeSegments.map((seg) => ({
        type: "Feature" as const,
        properties: { routeId: seg.routeId },
        geometry: {
          type: "LineString" as const,
          coordinates: seg.coordinates,
        },
      })),
    };
  }, [routeSegments]);

  const primarySegment = routeSegments[0] ?? null;
  const routeTitle = useMemo(() => {
    if (!primarySegment) return `Route ${driver.assignedRouteId}`;
    const stripped = primarySegment.name
      .replace(new RegExp(`^${driver.assignedRouteId}\\s*`, "i"), "")
      .replace(/^\((.*)\)$/, "$1")
      .trim();
    return stripped || primarySegment.name;
  }, [primarySegment, driver.assignedRouteId]);

  const startPin = primarySegment?.coordinates[0] ?? null;
  const endPin =
    primarySegment && primarySegment.coordinates.length > 1
      ? primarySegment.coordinates[primarySegment.coordinates.length - 1]
      : null;

  const handleStartTrip = async () => {
    if (isMoving || actionBusy) return;
    if (!gps) {
      setSyncError("Waiting for GPS signal before starting trip.");
      return;
    }

    setActionBusy(true);
    setSyncError(null);
    const startedIso = new Date().toISOString();
    lastPushMsRef.current = Date.now();

    const res = await upsertDriverBusState({
      driverId: driver.userId,
      routeId: driver.assignedRouteId,
      driverName: driver.fullName,
      lat: gps.lat,
      lng: gps.lng,
      heading: gps.heading,
      speedKmh: gps.speedKmh,
      isMoving: true,
      tripStartedAt: startedIso,
    });

    setActionBusy(false);
    if (res.error) {
      setSyncError(res.error);
      return;
    }

    setTripStartedAt(startedIso);
    setIsMoving(true);
  };

  const handleStopTrip = async () => {
    if (!isMoving || actionBusy) return;
    setActionBusy(true);
    setSyncError(null);

    const fallbackCoord = gps ?? {
      lat: startPin?.[1] ?? 24.8607,
      lng: startPin?.[0] ?? 67.0011,
      heading: 0,
      speedKmh: 0,
    };

    const res = await upsertDriverBusState({
      driverId: driver.userId,
      routeId: driver.assignedRouteId,
      driverName: driver.fullName,
      lat: fallbackCoord.lat,
      lng: fallbackCoord.lng,
      heading: fallbackCoord.heading,
      speedKmh: 0,
      isMoving: false,
      tripStartedAt: null,
    });

    setActionBusy(false);
    if (res.error) {
      setSyncError(res.error);
      return;
    }

    setIsMoving(false);
    setTripStartedAt(null);
  };

  const handleRecenter = () => {
    if (!mapRef.current || !gps) return;
    mapRef.current.flyTo({
      center: [gps.lng, gps.lat],
      zoom: 15,
      duration: 600,
    });
  };

  return (
    <div
      style={{
        height: "100dvh",
        width: "100vw",
        display: "flex",
        flexDirection: "column",
        background: "#0D1114",
        color: "#F2F5F7",
        overflow: "hidden",
      }}
    >
      {/* Top Cab Header */}
      <header
        style={{
          padding: "12px 16px",
          background: "#151B20",
          borderBottom: "1px solid #263038",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
          <span
            style={{
              background: routeColor,
              color: "#FFFFFF",
              fontFamily: "var(--font-heading)",
              fontWeight: 800,
              fontSize: "13px",
              padding: "4px 10px",
              borderRadius: "6px",
              flexShrink: 0,
            }}
          >
            {driver.assignedRouteId}
          </span>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontFamily: "var(--font-heading)",
                fontSize: "14px",
                fontWeight: 600,
                color: "#F2F5F7",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {routeTitle}
            </div>
            <div style={{ fontSize: "12px", color: "#9AA7B2" }}>{driver.fullName}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            padding: "7px 11px",
            borderRadius: "8px",
            border: "1px solid #263038",
            background: "#0D1114",
            color: "#CBD5DF",
            fontSize: "12px",
            fontWeight: 500,
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          <LogOut size={14} />
          <span>Sign out</span>
        </button>
      </header>

      {/* Route Map Viewport */}
      <div style={{ position: "relative", flex: 1, minHeight: 0 }}>
        <Map
          ref={mapRef}
          initialViewState={{
            longitude: 67.0011,
            latitude: 24.8607,
            zoom: 12,
          }}
          style={{ width: "100%", height: "100%" }}
          mapStyle="mapbox://styles/mapbox/dark-v11"
          mapboxAccessToken={process.env.NEXT_PUBLIC_MAPBOX_TOKEN}
        >
          {routeSegments.length > 0 && (
            <Source id="driver-assigned-route" type="geojson" data={routeGeoJson}>
              <Layer
                id="driver-route-casing"
                type="line"
                layout={{ "line-join": "round", "line-cap": "round" }}
                paint={{
                  "line-color": "#0D1114",
                  "line-width": 8,
                  "line-opacity": 0.7,
                }}
              />
              <Layer
                id="driver-route-line"
                type="line"
                layout={{ "line-join": "round", "line-cap": "round" }}
                paint={{
                  "line-color": routeColor,
                  "line-width": 4.5,
                  "line-opacity": 0.95,
                }}
              />
            </Source>
          )}

          {startPin && (
            <Marker longitude={startPin[0]} latitude={startPin[1]} anchor="center">
              <div
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: "50%",
                  background: "#1F8A5B",
                  border: "2px solid #FFFFFF",
                  boxShadow: "0 2px 6px rgba(0,0,0,0.6)",
                }}
                title="Route terminal"
              />
            </Marker>
          )}

          {endPin && (
            <Marker longitude={endPin[0]} latitude={endPin[1]} anchor="center">
              <div
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: "50%",
                  background: "#C93B3B",
                  border: "2px solid #FFFFFF",
                  boxShadow: "0 2px 6px rgba(0,0,0,0.6)",
                }}
                title="Route terminal"
              />
            </Marker>
          )}

          {gps && (
            <Marker longitude={gps.lng} latitude={gps.lat} anchor="center" style={{ zIndex: 20 }}>
              <div style={{ position: "relative", width: 22, height: 22 }}>
                <span
                  className={isMoving ? "animate-ping" : ""}
                  style={{
                    position: "absolute",
                    inset: -4,
                    borderRadius: "50%",
                    background: isMoving ? "#1F8A5B" : "#C85A17",
                    opacity: 0.38,
                  }}
                />
                <div
                  style={{
                    position: "relative",
                    width: 22,
                    height: 22,
                    borderRadius: "50%",
                    background: isMoving ? "#1F8A5B" : "#C85A17",
                    border: "3px solid #FFFFFF",
                    boxShadow: "0 3px 10px rgba(0,0,0,0.55)",
                  }}
                />
              </div>
            </Marker>
          )}
        </Map>

        {gps && (
          <button
            type="button"
            onClick={handleRecenter}
            aria-label="Center on my location"
            style={{
              position: "absolute",
              bottom: 16,
              right: 16,
              width: 44,
              height: 44,
              borderRadius: "50%",
              background: "#151B20",
              border: "1px solid #263038",
              color: "#F2F5F7",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              boxShadow: "0 4px 14px rgba(0,0,0,0.45)",
            }}
          >
            <Crosshair size={18} />
          </button>
        )}
      </div>

      {/* Bottom Trip Control Dock */}
      <footer
        style={{
          background: "#151B20",
          borderTop: "1px solid #263038",
          padding: "14px 16px 18px",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
          flexShrink: 0,
        }}
      >
        {(gpsError || syncError) && (
          <div
            style={{
              padding: "8px 12px",
              borderRadius: "8px",
              background: "rgba(201, 59, 59, 0.14)",
              border: "1px solid rgba(201, 59, 59, 0.4)",
              color: "#FCA5A5",
              fontSize: "12px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px",
            }}
          >
            <span>{syncError || gpsError}</span>
            {gpsError && (
              <button
                type="button"
                onClick={() => {
                  setGpsError(null);
                  setGpsRetryKey((k) => k + 1);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                  padding: "4px 9px",
                  borderRadius: "6px",
                  border: "1px solid rgba(252, 165, 165, 0.35)",
                  background: "transparent",
                  color: "#FCA5A5",
                  fontSize: "11px",
                  fontWeight: 600,
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                <RefreshCw size={12} />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span
              style={{
                width: 9,
                height: 9,
                borderRadius: "50%",
                background: isMoving ? "#1F8A5B" : "#7D8B97",
                display: "inline-block",
              }}
            />
            <span
              style={{
                fontFamily: "var(--font-heading)",
                fontSize: "14px",
                fontWeight: 600,
                color: isMoving ? "#6EE7B7" : "#CBD5DF",
              }}
            >
              {isMoving ? "On trip" : gps ? "At terminal" : "Waiting for GPS"}
            </span>
          </div>

          <div
            style={{
              fontFamily: "var(--font-mono)",
              fontVariantNumeric: "tabular-nums",
              fontSize: "13px",
              color: "#9AA7B2",
              display: "flex",
              alignItems: "center",
              gap: "12px",
            }}
          >
            {isMoving && <span>{formatDuration(elapsedSeconds)}</span>}
            <span>{gps ? `${Math.round(gps.speedKmh)} km/h` : "-- km/h"}</span>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "10px",
          }}
        >
          <button
            type="button"
            onClick={handleStartTrip}
            disabled={isMoving || actionBusy || !gps}
            style={{
              padding: "14px 16px",
              borderRadius: "10px",
              border: "none",
              background: isMoving || !gps ? "#1B2A24" : "#1F8A5B",
              color: isMoving || !gps ? "#647B71" : "#FFFFFF",
              fontSize: "15px",
              fontWeight: 700,
              cursor: isMoving || actionBusy || !gps ? "not-allowed" : "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
            }}
          >
            <Play size={16} fill="currentColor" />
            <span>Start</span>
          </button>

          <button
            type="button"
            onClick={handleStopTrip}
            disabled={!isMoving || actionBusy}
            style={{
              padding: "14px 16px",
              borderRadius: "10px",
              border: "none",
              background: !isMoving ? "#281D1F" : "#C93B3B",
              color: !isMoving ? "#7D5E62" : "#FFFFFF",
              fontSize: "15px",
              fontWeight: 700,
              cursor: !isMoving || actionBusy ? "not-allowed" : "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
            }}
          >
            <Square size={15} fill="currentColor" />
            <span>Stop</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
