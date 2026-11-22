"use client";
import { useMemo } from "react";
import { Source, Layer } from "react-map-gl/mapbox";
import { getRouteColor } from "@/lib/routeColors";
import { haversineDistance } from "@/lib/haversine";

export interface RouteData {
  routeId: string;
  name: string;
  direction: string;
  coordinates: [number, number][];
}

export interface RoutePopupInfo {
  routeId: string;
  baseId: string;
  name: string;
  label: string;
  startStop: string;
  endStop: string;
  endpointType?: "start" | "end";
  stopName?: string;
  totalKm: number;
  lng: number;
  lat: number;
}

export const ALL_ROUTES_INTERACTIVE_LAYER_IDS = [
  "all-routes-hitbox",
  "all-routes-line",
  "all-routes-endpoints",
  "all-routes-endpoints-hitbox",
];

/**
 * Extracts start terminal, end terminal, and friendly label from the route name.
 * e.g. "R11 (Miran Nakka to Ziauddin Hospital)" -> { startStop: "Miran Nakka", endStop: "Ziauddin Hospital", label: "Miran Nakka to Ziauddin Hospital" }
 */
export function parseRouteEndpoints(name: string): { startStop: string; endStop: string; label: string } {
  const match = name.match(/\((.+)\)/);
  const label = (match ? match[1] : name).trim();
  const parts = label.split(/\s+to\s+/i);
  const startStop = (parts[0] || "Origin").trim();
  const endStop = (parts[1] || parts[0] || "Destination").trim();
  return { startStop, endStop, label };
}

/**
 * Calculates accurate polyline length along coordinates in kilometers using Haversine.
 */
export function computePolylineDistanceKm(coordinates: [number, number][]): number {
  if (!coordinates || coordinates.length < 2) return 0;
  let totalMeters = 0;
  for (let i = 0; i < coordinates.length - 1; i++) {
    const [lng1, lat1] = coordinates[i];
    const [lng2, lat2] = coordinates[i + 1];
    totalMeters += haversineDistance({ lat: lat1, lng: lng1 }, { lat: lat2, lng: lng2 });
  }
  return Math.round((totalMeters / 1000) * 10) / 10;
}

interface AllRoutesLayerProps {
  routes: RouteData[];
  /** Set of routeId strings to render. If omitted, all routes are shown. */
  visibleRouteIds?: Set<string>;
}

/**
 * Renders the entire bus network using unified, high-performance GeoJSON layers.
 * Supports clicking anywhere on route polylines or terminal pins to view route details.
 */
export default function AllRoutesLayer({ routes, visibleRouteIds }: AllRoutesLayerProps) {
  const visible = useMemo(() => {
    return visibleRouteIds
      ? routes.filter((r) => visibleRouteIds.has(r.routeId))
      : routes;
  }, [routes, visibleRouteIds]);

  const geojson: GeoJSON.FeatureCollection = useMemo(() => {
    const features: GeoJSON.Feature[] = [];

    for (const route of visible) {
      if (!route.coordinates || route.coordinates.length < 2) continue;

      const color = getRouteColor(route.routeId);
      const startCoord = route.coordinates[0];
      const endCoord = route.coordinates[route.coordinates.length - 1];
      const baseId = route.routeId.split("_")[0];
      const { startStop, endStop, label } = parseRouteEndpoints(route.name);
      const totalKm = computePolylineDistanceKm(route.coordinates);

      // 1. Route Polyline Feature
      features.push({
        type: "Feature",
        properties: {
          kind: "line",
          routeId: route.routeId,
          baseId,
          name: route.name,
          label,
          startStop,
          endStop,
          totalKm,
          color,
        },
        geometry: {
          type: "LineString",
          coordinates: route.coordinates,
        },
      });

      // 2. Start Terminal Endpoint Feature
      if (startCoord) {
        features.push({
          type: "Feature",
          properties: {
            kind: "endpoint",
            endpointType: "start",
            stopName: startStop,
            routeId: route.routeId,
            baseId,
            name: route.name,
            label,
            startStop,
            endStop,
            totalKm,
            color,
          },
          geometry: {
            type: "Point",
            coordinates: startCoord,
          },
        });
      }

      // 3. End Terminal Endpoint Feature
      if (
        endCoord &&
        (endCoord[0] !== startCoord?.[0] || endCoord[1] !== startCoord?.[1])
      ) {
        features.push({
          type: "Feature",
          properties: {
            kind: "endpoint",
            endpointType: "end",
            stopName: endStop,
            routeId: route.routeId,
            baseId,
            name: route.name,
            label,
            startStop,
            endStop,
            totalKm,
            color,
          },
          geometry: {
            type: "Point",
            coordinates: endCoord,
          },
        });
      }
    }

    return {
      type: "FeatureCollection",
      features,
    };
  }, [visible]);

  return (
    <Source id="all-routes-network-source" type="geojson" data={geojson}>
      {/* 1. Transparent wide hitbox for effortless click/tap anywhere on polyline */}
      <Layer
        id="all-routes-hitbox"
        type="line"
        filter={["==", ["get", "kind"], "line"]}
        layout={{ "line-join": "round", "line-cap": "round" }}
        paint={{
          "line-color": "#ffffff",
          "line-width": 20,
          "line-opacity": 0,
        }}
      />

      {/* 2. White casing underneath for high contrast on dark & light map themes */}
      <Layer
        id="all-routes-casing"
        type="line"
        filter={["==", ["get", "kind"], "line"]}
        layout={{ "line-join": "round", "line-cap": "round" }}
        paint={{
          "line-color": "#ffffff",
          "line-width": 7,
          "line-opacity": 0.55,
        }}
      />

      {/* 3. Main colored bus route line with official company color */}
      <Layer
        id="all-routes-line"
        type="line"
        filter={["==", ["get", "kind"], "line"]}
        layout={{ "line-join": "round", "line-cap": "round" }}
        paint={{
          "line-color": ["get", "color"],
          "line-width": 4.5,
          "line-opacity": 0.88,
        }}
      />

      {/* 4. Transparent enlarged circle hitbox for terminal pins */}
      <Layer
        id="all-routes-endpoints-hitbox"
        type="circle"
        filter={["==", ["get", "kind"], "endpoint"]}
        paint={{
          "circle-radius": 16,
          "circle-color": "#ffffff",
          "circle-opacity": 0,
        }}
      />

      {/* 5. Terminal circle / pin at each end of the route */}
      <Layer
        id="all-routes-endpoints"
        type="circle"
        filter={["==", ["get", "kind"], "endpoint"]}
        paint={{
          "circle-radius": 6.5,
          "circle-color": ["get", "color"],
          "circle-stroke-width": 2.5,
          "circle-stroke-color": "#ffffff",
          "circle-opacity": 1,
        }}
      />
    </Source>
  );
}
