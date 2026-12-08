"use client";
import { useState, useRef, useEffect, useMemo } from "react";
import { ChevronDown, ChevronUp, Menu, Sun, Moon, Star } from "lucide-react";
import Map, { GeolocateControl, NavigationControl, Marker } from "react-map-gl/mapbox";
import RouteLayer from "@/components/RouteLayer";
import WalkingLayer from "@/components/WalkingLayer";
import SnapMarkers, { MarkerPoint } from "@/components/SnapMarkers";
import LiveBusMarkers from "@/components/LiveBusMarkers";
import SideMenuSheet, { MenuTab } from "@/components/SideMenuSheet";
import SearchInput from "@/components/SearchInput";
import AllRoutesLayer, {
  RouteData,
  ALL_ROUTES_INTERACTIVE_LAYER_IDS,
  RoutePopupInfo,
} from "@/components/AllRoutesLayer";
import { getRouteColor } from "@/lib/routeColors";
import { getWalkingRoute } from "@/utils/walkingRoute";
import { useAuth } from "@/context/AuthContext";
import { useTransitTracker, CompletedTripPayload } from "@/hooks/useTransitTracker";
import ActiveTrackerBanner from "@/components/ActiveTrackerBanner";
import { insertUserTrip } from "@/lib/tripsService";
import { createClient } from "@/utils/supabase/client";
import { fetchActiveLiveBuses, type LiveDriverBus } from "@/lib/driverService";
import { watchResilientPosition } from "@/lib/geolocation";
import type { TransitOption } from "@/lib/routeMatcher";
import { calculateBusFarePkr } from "@/lib/commuteTypes";
import type { CommuteDemoState, FavoriteRoute } from "@/lib/commuteTypes";
import {
  getCommuteSnapshot,
  subscribeCommuteStore,
  isFavoriteRoute,
  toggleFavoriteRoute,
} from "@/lib/commuteStore";
import "mapbox-gl/dist/mapbox-gl.css";

interface WalkingLegState {
  id: string;
  coords: [number, number][];
  distanceM: number;
  durationSec: number;
}

export default function HomePage() {
  const [originCoords, setOriginCoords] = useState<[number, number] | null>(null);
  const [destCoords, setDestCoords] = useState<[number, number] | null>(null);
  const [originName, setOriginName] = useState("");
  const [destName, setDestName] = useState("");

  // Multi-option state
  const [options, setOptions] = useState<TransitOption[]>([]);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);

  // Walking paths cache for selected option
  const [walkingLegs, setWalkingLegs] = useState<WalkingLegState[]>([]);

  // Side Menu & Tabs state
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuTab, setMenuTab] = useState<MenuTab>("legend");
  const [allRoutes, setAllRoutes] = useState<RouteData[]>([]);
  const [loadingRoutes, setLoadingRoutes] = useState(false);
  const [visibleRouteIds, setVisibleRouteIds] = useState<Set<string>>(new Set());
  const [selectedRoutePopup, setSelectedRoutePopup] = useState<RoutePopupInfo | null>(null);
  const [mapCursor, setMapCursor] = useState<string>("auto");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [searchKey, setSearchKey] = useState(0);
  const [mapTheme, setMapTheme] = useState<"dark" | "streets">("dark");
  const isDark = mapTheme === "dark";
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [commuteState, setCommuteState] = useState<CommuteDemoState | null>(null);
  const mapRef = useRef<any>(null);

  const { user, refreshTrips } = useAuth();

  const handleTripCompleted = async (tripData: CompletedTripPayload) => {
    if (user) {
      await insertUserTrip(user.id, tripData);
      await refreshTrips();
    }
  };

  const tracker = useTransitTracker({
    onTripCompleted: handleTripCompleted,
  });

  useEffect(() => {
    setCommuteState(getCommuteSnapshot());

    // Load all routes on initial mount so all bus lines are drawn immediately
    setLoadingRoutes(true);
    fetch("/api/all-routes")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: RouteData[]) => {
        if (data.length > 0) {
          setAllRoutes(data);
          setVisibleRouteIds(new Set(data.map((r) => r.routeId)));
        }
      })
      .catch((err) => console.error("Failed to load all routes on mount:", err))
      .finally(() => setLoadingRoutes(false));

    return subscribeCommuteStore(() => {
      setCommuteState(getCommuteSnapshot());
    });
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      if (isDark) {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
    }
  }, [isDark]);

  const [liveDriverBuses, setLiveDriverBuses] = useState<LiveDriverBus[]>([]);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    let stopWatch: (() => void) | null = null;
    let cancelled = false;

    const startIfGranted = () => {
      if (cancelled || stopWatch) return;
      stopWatch = watchResilientPosition(
        (point) => {
          setUserLocation({ lat: point.lat, lng: point.lng });
        },
        () => {}
      );
    };

    if (typeof navigator !== "undefined" && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" })
        .then((status) => {
          if (status.state === "granted") {
            startIfGranted();
          }
          status.onchange = () => {
            if (status.state === "granted") {
              startIfGranted();
            } else if (stopWatch) {
              stopWatch();
              stopWatch = null;
              setUserLocation(null);
            }
          };
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
      if (stopWatch) stopWatch();
    };
  }, []);

  useEffect(() => {
    const supabase = createClient();
    fetchActiveLiveBuses().then((data) => {
      setLiveDriverBuses(data);
    });

    const channel = supabase
      .channel("live-buses-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "live_buses" },
        () => {
          fetchActiveLiveBuses().then((data) => {
            setLiveDriverBuses(data);
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const activeBoarding = commuteState?.activeBoarding ?? null;

  const selectedOption =
    options.find((o) => o.id === selectedOptionId) || options[0] || null;

  const [favVersion, setFavVersion] = useState(0);

  const handleToggleFavorite = (opt: TransitOption, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!originCoords || !destCoords) return;
    const routeSummary = opt.legs.map((l) => l.routeId).join(" ➔ ");
    const estimatedFare =
      opt.totalFarePkr ??
      opt.legs.reduce(
        (sum, leg) => sum + calculateBusFarePkr(leg.rideDistanceM / 1000),
        0
      );

    toggleFavoriteRoute({
      originName: originName || "Selected Origin",
      destName: destName || "Selected Destination",
      originCoords,
      destCoords,
      routeSummary,
      farePkr: estimatedFare,
      totalBusDistanceKm: opt.totalBusDistanceM / 1000,
      totalWalkDistanceKm: opt.totalWalkDistanceM / 1000,
      option: opt,
    });
    setFavVersion((v) => v + 1);
  };

  const handleOpenMenuTab = (tab: MenuTab = "legend") => {
    setMenuTab(tab);
    setMenuOpen(true);
    if (tab === "legend" && allRoutes.length === 0) {
      setLoadingRoutes(true);
      fetch("/api/all-routes")
        .then((res) => (res.ok ? res.json() : []))
        .then((data: RouteData[]) => {
          if (data.length > 0) {
            setAllRoutes(data);
            setVisibleRouteIds(new Set(data.map((r) => r.routeId)));
          }
        })
        .catch((err) => console.error("Failed to load all routes:", err))
        .finally(() => setLoadingRoutes(false));
    }
  };

  const handleToggleRoute = (routeId: string, checked: boolean) => {
    setVisibleRouteIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(routeId);
      else next.delete(routeId);
      return next;
    });
  };

  const handleReset = () => {
    setSelectedRoutePopup(null);
    setOriginCoords(null);
    setDestCoords(null);
    setOriginName("");
    setDestName("");
    setOptions([]);
    setSelectedOptionId(null);
    setWalkingLegs([]);
    setError("");
    setSearchKey((k) => k + 1);
    setIsCollapsed(false);
    mapRef.current?.flyTo({ center: [67.0011, 24.8607], zoom: 12, duration: 800 });
  };

  // Fetch walking routes whenever the active option changes
  const loadOptionPaths = async (opt: TransitOption) => {
    const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "";
    const legsToFetch: { id: string; from: { lat: number; lng: number }; to: { lat: number; lng: number } }[] = [];

    // Walk to first bus
    legsToFetch.push({
      id: "walk-start",
      from: opt.walkToStart.from,
      to: opt.walkToStart.to,
    });

    // Transfer walks (if multi-bus)
    opt.transfers.forEach((tr, i) => {
      legsToFetch.push({
        id: `walk-transfer-${i}`,
        from: tr.from,
        to: tr.to,
      });
    });

    // Walk from last bus to destination
    legsToFetch.push({
      id: "walk-end",
      from: opt.walkFromEnd.from,
      to: opt.walkFromEnd.to,
    });

    const results = await Promise.all(
      legsToFetch.map(async (item) => {
        const res = await getWalkingRoute(item.from, item.to, token);
        return {
          id: item.id,
          coords: res.coordinates,
          distanceM: res.distance,
          durationSec: res.duration,
        };
      })
    );

    setWalkingLegs(results);

    // Zoom and center map to include all legs
    const allLngs: number[] = [opt.walkToStart.from.lng, opt.walkFromEnd.to.lng];
    const allLats: number[] = [opt.walkToStart.from.lat, opt.walkFromEnd.to.lat];

    opt.legs.forEach((l) => {
      l.busPath.forEach(([lng, lat]) => {
        allLngs.push(lng);
        allLats.push(lat);
      });
    });

    if (allLngs.length > 0 && mapRef.current) {
      mapRef.current.fitBounds(
        [
          [Math.min(...allLngs), Math.min(...allLats)],
          [Math.max(...allLngs), Math.max(...allLats)],
        ],
        { padding: 80 }
      );
    }
  };

  const handleSelectOption = (optId: string) => {
    setSelectedRoutePopup(null);
    setSelectedOptionId(optId);
    const chosen = options.find((o) => o.id === optId);
    if (chosen) {
      loadOptionPaths(chosen);
    }
  };

  const handleSelectFavoriteRoute = (fav: FavoriteRoute) => {
    setOriginName(fav.originName);
    setDestName(fav.destName);
    setOriginCoords(fav.originCoords);
    setDestCoords(fav.destCoords);
    setOptions([fav.option]);
    setSelectedOptionId(fav.option.id);
    setIsCollapsed(false);
    setMenuOpen(false);
    loadOptionPaths(fav.option);
  };

  const handleSubmit = async () => {
    if (!originCoords || !destCoords) {
      setError("Please select both locations from the dropdown.");
      return;
    }
    setLoading(true);
    setError("");
    setOptions([]);
    setSelectedOptionId(null);
    setWalkingLegs([]);

    try {
      const origin = { lat: originCoords[1], lng: originCoords[0] };
      const destination = { lat: destCoords[1], lng: destCoords[0] };

      const res = await fetch("/api/find-route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ origin, destination }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "No route options found.");
      }

      const data = await res.json();
      const foundOptions: TransitOption[] = data.options || [];

      if (foundOptions.length === 0) {
        throw new Error("No routes found connecting these areas.");
      }

      setOptions(foundOptions);
      setSelectedOptionId(foundOptions[0].id);
      await loadOptionPaths(foundOptions[0]);
    } catch (err: any) {
      setError(err.message || "Could not find a route.");
    } finally {
      setLoading(false);
    }
  };

  // Build markers for the selected option
  const markers: MarkerPoint[] = [];
  if (selectedOption) {
    // User start
    markers.push({
      lat: selectedOption.walkToStart.from.lat,
      lng: selectedOption.walkToStart.from.lng,
      label: "Start",
      type: "origin",
      badge: "Origin",
    });

    // Each bus boarding / alighting
    selectedOption.legs.forEach((leg, i) => {
      // Boarding marker
      markers.push({
        lat: leg.boardPoint.lat,
        lng: leg.boardPoint.lng,
        label: i === 0 ? `Board ${leg.routeId} at ${leg.boardStopName}` : `Switch to ${leg.routeId} at ${leg.boardStopName}`,
        type: i === 0 ? "board" : "transfer",
        badge: i === 0 ? `Board ${leg.routeId}` : `Switch ➔ ${leg.routeId}`,
      });

      // Transfer exit marker (if not the last leg)
      if (i < selectedOption.legs.length - 1) {
        markers.push({
          lat: leg.alightPoint.lat,
          lng: leg.alightPoint.lng,
          label: `Alight ${leg.routeId} at ${leg.alightStopName}`,
          type: "transfer",
          badge: `Exit ${leg.routeId}`,
        });
      }

      // Final alighting marker
      if (i === selectedOption.legs.length - 1) {
        markers.push({
          lat: leg.alightPoint.lat,
          lng: leg.alightPoint.lng,
          label: `Alight ${leg.routeId} at ${leg.alightStopName}`,
          type: "alight",
          badge: `Exit ${leg.routeId}`,
        });
      }
    });

    // User destination
    markers.push({
      lat: selectedOption.walkFromEnd.to.lat,
      lng: selectedOption.walkFromEnd.to.lng,
      label: "Destination",
      type: "destination",
      badge: "Destination",
    });
  }

  const anyRouteVisible =
    !selectedOption && visibleRouteIds.size > 0 && allRoutes.length > 0;

  const FEEDER_THRESHOLD_M = 1800;

  const fmtDist = (m: number) =>
    m < 1000 ? `${Math.round(m)}m` : `${(m / 1000).toFixed(2)}km`;

  const fmtWalk = (distM: number, durationSec?: number) => {
    const mins = Math.max(1, Math.round((durationSec ?? distM / 1.33) / 60));
    return `~${mins} min${mins === 1 ? "" : "s"} (${fmtDist(distM)})`;
  };

  /** Renders first/last-mile mode as walk (<=1.8km) or rickshaw/chingchi feeder (>1.8km). */
  const renderAccessMode = (distM: number, durationSec?: number) => {
    if (distM <= FEEDER_THRESHOLD_M) {
      return (
        <>
          Walk{" "}
          <strong style={{ color: "var(--foreground)" }}>
            {fmtWalk(distM, durationSec)}
          </strong>
        </>
      );
    }
    const rickshawMins = Math.max(3, Math.round(distM / 360) + 2);
    return (
      <>
        Feeder / Rickshaw or Walk{" "}
        <strong style={{ color: "var(--foreground)" }}>
          ~{rickshawMins} mins rickshaw ({fmtDist(distM)})
        </strong>{" "}
        <span style={{ fontSize: "11px", color: "var(--muted-foreground)" }}>
          (or {fmtWalk(distM, durationSec)} walk)
        </span>
      </>
    );
  };

  return (
    <div style={{ width: "100vw", height: "100vh", position: "relative" }}>
      <Map
        ref={mapRef}
        initialViewState={{ longitude: 67.0011, latitude: 24.8607, zoom: 12 }}
        style={{ width: "100%", height: "100%" }}
        mapStyle={
          mapTheme === "dark"
            ? "mapbox://styles/mapbox/dark-v11"
            : "mapbox://styles/mapbox/streets-v12"
        }
        mapboxAccessToken={process.env.NEXT_PUBLIC_MAPBOX_TOKEN}
        interactiveLayerIds={anyRouteVisible ? ALL_ROUTES_INTERACTIVE_LAYER_IDS : undefined}
        cursor={mapCursor}
        onMouseEnter={(e) => {
          if (e.features && e.features.length > 0) {
            setMapCursor("pointer");
          }
        }}
        onMouseLeave={() => {
          setMapCursor("auto");
        }}
        onClick={(e) => {
          const feat = e.features?.[0];
          if (feat && feat.properties && feat.properties.routeId) {
            const p = feat.properties;
            let lng = e.lngLat.lng;
            let lat = e.lngLat.lat;
            if (feat.geometry.type === "Point") {
              const coords = (feat.geometry as any).coordinates;
              lng = coords[0];
              lat = coords[1];
            }
            setSelectedRoutePopup({
              routeId: p.routeId,
              baseId: p.baseId || p.routeId,
              name: p.name,
              label: p.label || p.name,
              startStop: p.startStop,
              endStop: p.endStop,
              endpointType: p.endpointType,
              stopName: p.stopName,
              totalKm: Number(p.totalKm) || 0,
              lng,
              lat,
            });
          } else {
            setSelectedRoutePopup(null);
          }
        }}
      >
        <GeolocateControl
          position="bottom-right"
          trackUserLocation
          showUserHeading
          positionOptions={{ enableHighAccuracy: true, timeout: 10000 }}
        />
        <NavigationControl position="bottom-right" />

        {/* Global route catalog */}
        {anyRouteVisible && (
          <AllRoutesLayer routes={allRoutes} visibleRouteIds={visibleRouteIds} />
        )}

        {/* Bus legs for current option — each with unique id and layer id */}
        {selectedOption &&
          selectedOption.legs.map((leg, i) => (
            <RouteLayer
              key={`bus-leg-${selectedOption.id}-${leg.routeId}-${i}`}
              id={`bus-${selectedOption.id}-${leg.routeId}-${i}`}
              coordinates={leg.busPath}
              color={getRouteColor(leg.routeId)}
            />
          ))}

        {/* Walking paths (street matched) */}
        {walkingLegs.map((w) => (
          <WalkingLayer key={w.id} id={w.id} coordinates={w.coords} />
        ))}

        {/* Markers */}
        {userLocation && (
          <Marker
            longitude={userLocation.lng}
            latitude={userLocation.lat}
            anchor="center"
            style={{ zIndex: 6 }}
          >
            <div
              title="Your current location"
              style={{
                width: 14,
                height: 14,
                borderRadius: "50%",
                background: "#3b82f6",
                border: "2.5px solid #ffffff",
                boxShadow: "0 0 0 4px rgba(59, 130, 246, 0.25), 0 2px 6px rgba(0,0,0,0.4)",
              }}
            />
          </Marker>
        )}
        <SnapMarkers markers={markers} />
        <LiveBusMarkers buses={liveDriverBuses} dark={isDark} />

        {/* Route Info Box on click of route polyline or terminal pins */}
        {selectedRoutePopup && (
          <Marker
            longitude={selectedRoutePopup.lng}
            latitude={selectedRoutePopup.lat}
            anchor="bottom"
            offset={[0, -10]}
            style={{ zIndex: 100 }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: "220px",
                padding: "10px 12px",
                borderRadius: "10px",
                background: "var(--card)",
                backdropFilter: "blur(12px)",
                border: "1px solid var(--border)",
                color: "var(--foreground)",
                boxShadow: "0 8px 24px rgba(0, 0, 0, 0.45)",
                fontSize: "12px",
                fontFamily: "inherit",
              }}
            >
              {/* Header: Bus Name & Total Kms + Close button */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  paddingBottom: "6px",
                  marginBottom: "6px",
                  borderBottom: "1px solid var(--border)",
                }}
              >
                <div style={{ display: "flex", alignItems: "baseline", gap: "6px" }}>
                  <span style={{ fontWeight: 700, fontSize: "13px", color: "var(--foreground)" }}>
                    {selectedRoutePopup.baseId}
                  </span>
                  <span style={{ fontSize: "11px", color: "var(--muted-foreground)" }}>
                    {selectedRoutePopup.totalKm} km
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedRoutePopup(null)}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "var(--muted-foreground)",
                    cursor: "pointer",
                    fontSize: "13px",
                    padding: "0 2px",
                    lineHeight: 1,
                  }}
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>

              {/* Start & End stops */}
              <div style={{ display: "flex", flexDirection: "column", gap: "3px", fontSize: "11px", lineHeight: 1.35 }}>
                <div>
                  <span style={{ color: "var(--muted-foreground)" }}>Start: </span>
                  <span style={{ color: "var(--foreground)", fontWeight: 500 }}>
                    {selectedRoutePopup.startStop}
                  </span>
                </div>
                <div>
                  <span style={{ color: "var(--muted-foreground)" }}>End: </span>
                  <span style={{ color: "var(--foreground)", fontWeight: 500 }}>
                    {selectedRoutePopup.endStop}
                  </span>
                </div>
              </div>
            </div>
          </Marker>
        )}
      </Map>

      {/* ── Active Passive Transit Detection Banner ── */}
      <ActiveTrackerBanner
        isTracking={tracker.isTracking}
        isBannerVisible={tracker.isBannerVisible}
        trackingState={tracker.trackingState}
        context={tracker.context}
        movementClass={tracker.movementClass}
        currentSpeedKmh={tracker.currentSpeedKmh}
        sustainedSeconds={tracker.sustainedSeconds}
        elapsedSeconds={tracker.elapsedSeconds}
        detectedBoardStop={tracker.detectedBoardStop}
        detectedAlightStop={tracker.detectedAlightStop}
        gpsError={tracker.gpsError}
        onManualBoard={tracker.manualConfirmBoarding}
        onConfirmAlight={() => tracker.confirmAlighting("user_tap")}
        onHide={tracker.hideBanner}
        onCancel={tracker.cancelTracking}
      />

      {/* Floating Theme Toggle (Dark / Light) */}
      <button
        onClick={() => setMapTheme((t) => (t === "dark" ? "streets" : "dark"))}
        title={mapTheme === "dark" ? "Switch to Streets map" : "Switch to Dark map"}
        style={{
          position: "absolute",
          bottom: 142,
          right: 16,
          zIndex: 10,
          width: 44,
          height: 44,
          borderRadius: "50%",
          background: "var(--card)",
          color: "var(--foreground)",
          border: "1px solid var(--border)",
          boxShadow: "0 2px 12px rgba(0,0,0,0.25)",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
        aria-label="Toggle map theme"
      >
        {mapTheme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
      </button>

      {/* Floating Menu Button (Routes & App Tabs) */}
      <button
        onClick={() => handleOpenMenuTab("legend")}
        title="Menu & App Features"
        style={{
          position: "absolute",
          bottom: 90,
          right: 16,
          zIndex: 10,
          width: 44,
          height: 44,
          borderRadius: "50%",
          background: "var(--card)",
          color: "var(--foreground)",
          border: "1px solid var(--border)",
          boxShadow: "0 2px 12px rgba(0,0,0,0.25)",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
        aria-label="Open menu"
      >
        <Menu size={20} />
        {tracker.isTracking && (
          <span
            style={{
              position: "absolute",
              top: 6,
              right: 6,
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: "var(--primary)",
              boxShadow: "0 0 6px var(--primary)",
            }}
          />
        )}
      </button>

      {/* Unified Side Menu with Tabs (Routes, Dashboard) */}
      <SideMenuSheet
        open={menuOpen}
        onOpenChange={setMenuOpen}
        activeTab={menuTab}
        onTabChange={setMenuTab}
        routes={allRoutes}
        loadingRoutes={loadingRoutes}
        visibleRouteIds={visibleRouteIds}
        onToggleRoute={handleToggleRoute}
        profile={commuteState?.profile ?? null}
        trips={commuteState?.trips ?? []}
        activeBoarding={activeBoarding}
        selectedOption={selectedOption}
        onFocusLocation={(lat, lng) => {
          mapRef.current?.flyTo({ center: [lng, lat], zoom: 14, duration: 700 });
        }}
        activeTracker={{
          isTracking: tracker.isTracking,
          isBannerVisible: tracker.isBannerVisible,
          trackingState: tracker.trackingState,
          context: tracker.context,
          currentSpeedKmh: tracker.currentSpeedKmh,
          movementClass: tracker.movementClass,
          elapsedSeconds: tracker.elapsedSeconds,
          sustainedSeconds: tracker.sustainedSeconds,
          detectedBoardStop: tracker.detectedBoardStop,
          detectedAlightStop: tracker.detectedAlightStop,
          gpsError: tracker.gpsError,
          onShowOnMap: () => {
            tracker.showBanner();
            setMenuOpen(false);
          },
          onCancelTracking: tracker.cancelTracking,
          onConfirmAlight: () => tracker.confirmAlighting("user_tap"),
        }}
        dark={isDark}
        onSelectFavoriteRoute={handleSelectFavoriteRoute}
      />

      {/* ── Collapsed Floating Summary Panel ─────────────────────── */}
      {isCollapsed && (
        <div
          onClick={() => setIsCollapsed(false)}
          title="Click to expand search panel"
          style={{
            position: "absolute",
            top: 20,
            left: "50%",
            transform: "translateX(-50%)",
            background: "var(--card)",
            backdropFilter: "blur(12px)",
            color: "var(--foreground)",
            border: "1px solid var(--border)",
            padding: "12px 16px",
            borderRadius: "14px",
            boxShadow: "0 10px 40px rgba(0,0,0,0.4)",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
            width: "410px",
            maxWidth: "92vw",
            zIndex: 40,
            cursor: "pointer",
            transition: "all 0.2s ease-in-out",
          }}
        >
          {/* Header Row: Logo + BusGraph on left, Up Arrow button on right */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              width: "100%",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "14px", fontWeight: 700 }}>
              <img
                src="/icons/icon-192x192.png"
                alt="BusGraph"
                width={20}
                height={20}
                style={{ borderRadius: "4px", objectFit: "contain" }}
              />
              <span>BusGraph</span>
            </div>

            <button
              onClick={(e) => {
                e.stopPropagation();
                setIsCollapsed(false);
              }}
              title="Expand panel"
              style={{
                background: "var(--secondary)",
                border: "1px solid var(--border)",
                color: "var(--muted-foreground)",
                padding: "6px",
                borderRadius: "6px",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
              aria-label="Expand panel"
            >
              <ChevronUp size={16} />
            </button>
          </div>

          {/* Second Row: Bus Name + Km info in query state, or search text in no-query state */}
          {selectedOption ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                fontSize: "12px",
                flexWrap: "wrap",
              }}
            >
              <span style={{ fontWeight: 600, color: "var(--foreground)" }}>
                {selectedOption.type === "direct"
                  ? `Bus ${selectedOption.legs[0].routeId}`
                  : `${selectedOption.legs[0].routeId} ➔ ${selectedOption.legs[1].routeId}`}
              </span>

              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: "11px", color: "var(--muted-foreground)" }}>
                  {fmtDist(selectedOption.totalBusDistanceM)} bus • {fmtDist(selectedOption.totalWalkDistanceM)} {selectedOption.needsFeeder ? "feeder/walk" : "walk"}
                </span>

                {(selectedOption.needsFeeder || selectedOption.isHighWalk) && (
                  <span
                    style={{
                      fontSize: 10,
                      background: "var(--muted)",
                      color: "var(--foreground)",
                      border: "1px solid var(--border)",
                      padding: "2px 6px",
                      borderRadius: 4,
                      fontWeight: 700,
                    }}
                  >
                    {selectedOption.needsFeeder ? "Feeder" : "High Walk"}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div
              style={{
                fontSize: "12px",
                color: "var(--muted-foreground)",
              }}
            >
              {originName || destName
                ? `${originName ? originName.split(",")[0] : "Start"} ➔ ${destName ? destName.split(",")[0] : "Destination"}`
                : "Search routes across Karachi"}
            </div>
          )}
        </div>
      )}

      {/* ── Search & Results Panel ──────────────────────────────── */}
      <div
        style={{
          position: "absolute",
          top: 20,
          left: "50%",
          transform: "translateX(-50%)",
          background: "var(--card)",
          backdropFilter: "blur(12px)",
          color: "var(--card-foreground)",
          padding: "16px",
          borderRadius: "14px",
          boxShadow: "0 10px 40px rgba(0,0,0,0.4)",
          border: "1px solid var(--border)",
          display: isCollapsed ? "none" : "flex",
          flexDirection: "column",
          gap: "10px",
          width: "410px",
          maxWidth: "92vw",
          zIndex: 40,
          overflow: "visible",
        }}
      >
        {/* Header with Title & Collapse Button */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            paddingBottom: "2px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontWeight: 700,
              fontSize: "14px",
              color: "var(--foreground)",
            }}
          >
            <img
              src="/icons/icon-192x192.png"
              alt="BusGraph"
              width={20}
              height={20}
              style={{ borderRadius: "4px", objectFit: "contain" }}
            />
            <span>BusGraph</span>
          </div>

          <button
            onClick={() => setIsCollapsed(true)}
            title="Collapse panel"
            style={{
              background: "var(--secondary)",
              border: "1px solid var(--border)",
              color: "var(--muted-foreground)",
              padding: "6px",
              borderRadius: "6px",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            aria-label="Collapse panel"
          >
            <ChevronDown size={16} />
          </button>
        </div>

        {/* Origin Search Input (higher z-index so dropdown floats over destination) */}
        <div style={{ position: "relative", zIndex: 30 }}>
          <SearchInput
            key={`origin-${searchKey}`}
            placeholder="Starting point"
            initialValue={originName}
            onSelect={(name, coords) => {
              setOriginCoords(coords);
              setOriginName(name);
            }}
            onClear={() => {
              setOriginCoords(null);
              setOriginName("");
            }}
            dark={isDark}
          />
        </div>

        {/* Destination Search Input (zIndex 20 so it floats over buttons) */}
        <div style={{ position: "relative", zIndex: 20 }}>
          <SearchInput
            key={`dest-${searchKey}`}
            placeholder="Destination"
            initialValue={destName}
            onSelect={(name, coords) => {
              setDestCoords(coords);
              setDestName(name);
            }}
            onClear={() => {
              setDestCoords(null);
              setDestName("");
            }}
            dark={isDark}
          />
        </div>

          <button
            onClick={handleSubmit}
            disabled={loading}
            style={{
              padding: "10px",
              borderRadius: "8px",
              background: "var(--primary)",
              color: "var(--primary-foreground)",
              border: "none",
              cursor: "pointer",
              fontWeight: 600,
              fontSize: "14px",
            }}
          >
            {loading ? "Searching best routes..." : "Find Routes"}
          </button>

          {options.length > 0 && (
            <button
              onClick={handleReset}
              style={{
                padding: "7px 10px",
                borderRadius: "8px",
                background: "transparent",
                color: "var(--muted-foreground)",
                border: "1px solid var(--border)",
                cursor: "pointer",
                fontWeight: 500,
                fontSize: "12px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "6px",
              }}
            >
              ✕ Clear &amp; Start Over
            </button>
          )}

          {error && (
            <p style={{ color: "var(--destructive)", fontSize: "13px", margin: 0 }}>{error}</p>
          )}

          {/* ── Multiple Route Options Selector ─────────────────────── */}
          {options.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: "var(--muted-foreground)",
                  textTransform: "uppercase",
                  letterSpacing: "0.5px",
                }}
              >
                Suggested Route Options ({options.length}):
              </div>
              <div
                style={{
                  display: "flex",
                  gap: 6,
                  overflowX: "auto",
                  paddingBottom: 4,
                  scrollbarWidth: "thin",
                }}
              >
                {options.map((opt, idx) => {
                  const isSelected = opt.id === selectedOptionId;
                  const isTransfer = opt.type === "transfer";
                  const routeSummary = opt.legs.map((l) => l.routeId).join(" ➔ ");
                  const isFav = isFavoriteRoute(
                    originName || "Selected Origin",
                    destName || "Selected Destination",
                    routeSummary
                  );

                  return (
                    <button
                      key={opt.id}
                      onClick={() => handleSelectOption(opt.id)}
                      style={{
                        flex: "1 0 auto",
                        padding: "8px 10px",
                        borderRadius: 8,
                        border: isSelected
                          ? "2px solid var(--foreground)"
                          : "1px solid var(--border)",
                        background: isSelected
                          ? "var(--secondary)"
                          : "var(--card)",
                        cursor: "pointer",
                        textAlign: "left",
                        minWidth: 120,
                        position: "relative",
                      }}
                    >
                      <div
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 4,
                          color: isSelected
                            ? "var(--foreground)"
                            : "var(--muted-foreground)",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                          <span>Option {idx + 1}</span>
                          <span
                            onClick={(e) => handleToggleFavorite(opt, e)}
                            title={isFav ? "Remove from favorites" : "Save to favorites"}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              cursor: "pointer",
                              padding: "2px",
                              borderRadius: "4px",
                            }}
                          >
                            <Star
                              size={12}
                              className={isFav ? "fill-amber-400 text-amber-400" : "text-muted-foreground"}
                            />
                          </span>
                        </div>
                        {(opt.needsFeeder || opt.isHighWalk) && (
                          <span
                            style={{
                              fontSize: 9,
                              background: "var(--muted)",
                              color: "var(--foreground)",
                              border: "1px solid var(--border)",
                              padding: "1px 5px",
                              borderRadius: 4,
                              fontWeight: 700,
                            }}
                          >
                            {opt.needsFeeder ? "Feeder" : "High Walk"}
                          </span>
                        )}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: "var(--foreground)",
                          marginTop: 2,
                        }}
                      >
                        {isTransfer
                          ? `${opt.legs[0].routeId} ➔ ${opt.legs[1].routeId}`
                          : opt.legs[0].routeId}
                      </div>
                      <div
                        style={{
                          fontSize: 10,
                          color: "var(--muted-foreground)",
                          marginTop: 2,
                        }}
                      >
                        {fmtDist(opt.totalWalkDistanceM)} {opt.needsFeeder ? "feeder/walk" : "walk"}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── Selected Option Step-by-Step Card ────────────────────── */}
          {selectedOption && (() => {
            const walkStartLeg = walkingLegs.find((w) => w.id === "walk-start");
            const walkEndLeg = walkingLegs.find((w) => w.id === "walk-end");

            return (
              <div
                style={{
                  marginTop: "4px",
                  padding: "14px",
                  background: "var(--secondary)",
                  borderRadius: "10px",
                  fontSize: "13px",
                  lineHeight: "1.6",
                  border: "1px solid var(--border)",
                  maxHeight: "50vh",
                  overflowY: "auto",
                  scrollbarWidth: "thin",
                }}
              >
                {/* Option Header */}
                {(() => {
                  const currentSummary = selectedOption.legs.map((l) => l.routeId).join(" ➔ ");
                  const isCurrentFav = isFavoriteRoute(
                    originName || "Selected Origin",
                    destName || "Selected Destination",
                    currentSummary
                  );

                  return (
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        borderBottom: "1px solid var(--border)",
                        paddingBottom: 8,
                        marginBottom: 10,
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 700,
                          color: "var(--foreground)",
                          fontSize: "14px",
                        }}
                      >
                        {selectedOption.type === "direct" ? "Direct Journey" : "Transfer Journey"}
                      </span>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <button
                          type="button"
                          onClick={(e) => handleToggleFavorite(selectedOption, e)}
                          title={isCurrentFav ? "Remove from favorites" : "Save to favorites"}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 4,
                            background: isCurrentFav ? "rgba(245, 158, 11, 0.15)" : "var(--muted)",
                            border: isCurrentFav ? "1px solid #f59e0b" : "1px solid var(--border)",
                            color: isCurrentFav ? "#f59e0b" : "var(--foreground)",
                            borderRadius: "999px",
                            padding: "2px 8px",
                            fontSize: "11px",
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          <Star size={11} className={isCurrentFav ? "fill-amber-400 text-amber-400" : ""} />
                          <span>{isCurrentFav ? "Saved" : "Favorite"}</span>
                        </button>
                        <span
                          style={{
                            fontSize: 11,
                            background: "var(--muted)",
                            color: "var(--foreground)",
                            border: "1px solid var(--border)",
                            padding: "2px 8px",
                            borderRadius: 12,
                            fontWeight: 600,
                          }}
                        >
                          {selectedOption.type === "direct" ? "1 Bus" : "2 Buses (1 Switch)"}
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {/* Step 1: First-mile leg (walk or feeder) with explicit stop name */}
                <div style={{ padding: "6px 0", color: "var(--muted-foreground)" }}>
                  {renderAccessMode(
                    walkStartLeg?.distanceM ?? selectedOption.walkToStart.distanceM,
                    walkStartLeg?.durationSec
                  )}
                  <div
                    style={{
                      fontSize: "12px",
                      color: "var(--foreground)",
                      fontWeight: 600,
                      marginTop: 2,
                      paddingLeft: "18px",
                    }}
                  >
                    Boarding Stop: {selectedOption.legs[0].boardStopName}
                  </div>
                </div>

                {/* Legs display with explicit boarding and alighting/switch stops */}
                {selectedOption.legs.map((leg, i) => {
                  const legColor = getRouteColor(leg.routeId);
                  const transferLeg = walkingLegs.find((w) => w.id === `walk-transfer-${i}`);
                  const isLastLeg = i === selectedOption.legs.length - 1;

                  return (
                    <div key={`opt-leg-${i}`} style={{ margin: "4px 0" }}>
                      {/* Bus Ride segment */}
                      <div
                        style={{
                          padding: "8px 10px",
                          background: "var(--card)",
                          borderRadius: "8px",
                          border: "1px solid var(--border)",
                          borderLeftWidth: "4px",
                          borderLeftStyle: "solid",
                          borderLeftColor: legColor,
                          boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
                          margin: "4px 0",
                        }}
                      >
                        <div style={{ fontWeight: 700, color: legColor, fontSize: "13px" }}>
                          Ride {leg.routeId} ({fmtDist(leg.rideDistanceM)})
                        </div>
                        <div style={{ fontSize: "11px", color: "var(--muted-foreground)" }}>
                          {leg.routeName}
                        </div>
                        <div
                          style={{
                            fontSize: "12px",
                            color: "var(--muted-foreground)",
                            marginTop: "4px",
                          }}
                        >
                          • Board at:{" "}
                          <strong style={{ color: "var(--foreground)" }}>
                            {leg.boardStopName}
                          </strong>
                        </div>
                        <div style={{ fontSize: "12px", color: "var(--muted-foreground)" }}>
                          • Alight at:{" "}
                          <strong style={{ color: "var(--foreground)" }}>
                            {leg.alightStopName}
                          </strong>
                        </div>
                      </div>

                      {/* Switch/Transfer Section */}
                      {!isLastLeg && (
                        <div
                          style={{
                            margin: "8px 0",
                            padding: "8px 10px",
                            background: "var(--muted)",
                            border: "1px solid var(--border)",
                            borderRadius: "8px",
                            fontSize: "12px",
                            color: "var(--foreground)",
                          }}
                        >
                          <div
                            style={{
                              fontWeight: 700,
                              display: "flex",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            Switch Buses: {leg.routeId} ➔ {selectedOption.legs[i + 1].routeId}
                          </div>
                          <div style={{ marginTop: 2 }}>
                            • Get off <strong>{leg.routeId}</strong> at:{" "}
                            <strong>{leg.alightStopName}</strong>
                          </div>
                          <div>
                            • Walk{" "}
                            {fmtWalk(
                              transferLeg?.distanceM ?? selectedOption.transfers[i]?.distanceM ?? 0,
                              transferLeg?.durationSec
                            )}{" "}
                            to switch
                          </div>
                          <div>
                            • Catch <strong>{selectedOption.legs[i + 1].routeId}</strong> at:{" "}
                            <strong>{selectedOption.legs[i + 1].boardStopName}</strong>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Step Last: Last-mile leg (walk or feeder) with explicit ending stop */}
                <div style={{ padding: "6px 0", color: "var(--muted-foreground)" }}>
                  {renderAccessMode(
                    walkEndLeg?.distanceM ?? selectedOption.walkFromEnd.distanceM,
                    walkEndLeg?.durationSec
                  )}{" "}
                  from{" "}
                  <strong style={{ color: "var(--foreground)" }}>
                    {selectedOption.legs[selectedOption.legs.length - 1].alightStopName}
                  </strong>{" "}
                  to your final destination
                </div>

                {/* Totals footer */}
                <div
                  style={{
                    marginTop: "10px",
                    paddingTop: "8px",
                    borderTop: "1px dashed var(--border)",
                    fontSize: "11px",
                    color: "var(--muted-foreground)",
                    display: "flex",
                    justifyContent: "space-between",
                  }}
                >
                  <span>
                    Total Walking:{" "}
                    <strong style={{ color: "var(--foreground)" }}>
                      {fmtDist(selectedOption.totalWalkDistanceM)}
                    </strong>
                  </span>
                  <span>
                    Total Bus Ride:{" "}
                    <strong style={{ color: "var(--foreground)" }}>
                      {fmtDist(selectedOption.totalBusDistanceM)}
                    </strong>
                  </span>
                </div>

                {/* 4-Layer Passive Transit Detection Trigger */}
                <button
                  type="button"
                  onClick={() => {
                    if (!selectedOption) return;
                    const firstLeg = selectedOption.legs[0];
                    const lastLeg = selectedOption.legs[selectedOption.legs.length - 1];

                    const stopsOnRoute = [
                      { name: firstLeg.boardStopName, point: firstLeg.boardPoint },
                      ...selectedOption.legs.map((l) => ({ name: l.alightStopName, point: l.alightPoint })),
                      ...selectedOption.legs.map((l) => ({ name: l.boardStopName, point: l.boardPoint })),
                    ];

                    tracker.startTracking({
                      routeId: firstLeg.routeId,
                      boardStop: { name: firstLeg.boardStopName, point: firstLeg.boardPoint },
                      alightStop: { name: lastLeg.alightStopName, point: lastLeg.alightPoint },
                      stopsOnRoute,
                      busDistanceKm: selectedOption.totalBusDistanceM / 1000,
                      walkDistanceKm: selectedOption.totalWalkDistanceM / 1000,
                    });
                    setIsCollapsed(true);
                  }}
                  style={{
                    marginTop: "10px",
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "8px",
                    border: "none",
                    background: tracker.isTracking ? "var(--secondary)" : "var(--foreground)",
                    color: tracker.isTracking ? "var(--foreground)" : "var(--background)",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                  }}
                >
                  {tracker.isTracking
                    ? `Tracking Active: Route ${tracker.context?.routeId} (${tracker.currentSpeedKmh} km/h)`
                    : `Start Tracking Route ${selectedOption.legs[0].routeId}`}
                </button>
              </div>
            );
          })()}
        </div>
      </div>
    );
  }
