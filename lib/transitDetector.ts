/**
 * Multi-layer passive transit detection engine for BusGraph.
 * Implements geofenced stop proximity (80m), velocity-based movement classification,
 * route-correlated boarding inference, and 60-second sustained speed confirmation.
 */

import { haversineDistance, LatLng } from "./haversine";

export type MovementClass = "STATIONARY" | "WALKING" | "RUNNING" | "VEHICLE";

export type TrackingState =
  | "IDLE"
  | "SEARCHING_STOP"
  | "AT_STOP"
  | "CONFIRMING_BOARDING"
  | "ON_BOARD"
  | "APPROACHING_ALIGHT"
  | "ALIGHT_PROMPT"
  | "COMPLETED";

export interface DetectionStop {
  name: string;
  point: LatLng;
}

export interface TransitTrackingContext {
  routeId: string;
  boardStop: DetectionStop;
  alightStop: DetectionStop;
  stopsOnRoute: DetectionStop[];
  busDistanceKm: number;
  walkDistanceKm: number;
}

/**
 * Layer 1 — Velocity Classifier
 * Buckets speed into STATIONARY, WALKING, RUNNING, or VEHICLE
 */
export function classifyMovement(speedMps: number): MovementClass {
  if (speedMps < 0.5) return "STATIONARY";
  if (speedMps < 2.2) return "WALKING";
  if (speedMps < 5.5) return "RUNNING";
  return "VEHICLE"; // 20+ km/h
}

/**
 * Rolling average speed buffer (5 samples) to smooth out GPS noise
 */
export class SpeedSmoother {
  private buffer: number[] = [];
  private readonly maxSamples: number;

  constructor(maxSamples: number = 5) {
    this.maxSamples = maxSamples;
  }

  add(readingMps: number): number {
    this.buffer.push(Math.max(0, readingMps));
    if (this.buffer.length > this.maxSamples) {
      this.buffer.shift();
    }
    const sum = this.buffer.reduce((acc, val) => acc + val, 0);
    return sum / this.buffer.length;
  }

  reset() {
    this.buffer = [];
  }
}

/**
 * Layer 2 — Stop Proximity Geofence (80m default)
 */
export function findNearestStopWithin(
  userCoords: LatLng,
  stops: DetectionStop[],
  radiusMetres: number = 80
): { stop: DetectionStop; distanceM: number } | null {
  let closest: { stop: DetectionStop; distanceM: number } | null = null;

  for (const stop of stops) {
    const dist = haversineDistance(userCoords, stop.point);
    if (dist <= radiusMetres) {
      if (!closest || dist < closest.distanceM) {
        closest = { stop, distanceM: dist };
      }
    }
  }

  return closest;
}

/**
 * Layer 3 — Route Correlation Check
 * Verifies the detected stop belongs to the passenger's active route corridor
 */
export function isStopOnActiveRoute(
  stopName: string,
  stopsOnRoute: DetectionStop[]
): boolean {
  return stopsOnRoute.some(
    (s) => s.name.toLowerCase() === stopName.toLowerCase()
  );
}

/**
 * PBS Fare calculation: Rs. 80 for <= 15 km, Rs. 120 for 15+ km
 */
export function calculatePbsFare(distanceKm: number): number {
  return distanceKm <= 15 ? 80 : 120;
}
