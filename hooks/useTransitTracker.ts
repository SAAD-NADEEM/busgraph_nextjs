"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import {
  classifyMovement,
  DetectionStop,
  findNearestStopWithin,
  MovementClass,
  SpeedSmoother,
  TrackingState,
  TransitTrackingContext,
  calculatePbsFare,
} from "@/lib/transitDetector";

export interface CompletedTripPayload {
  route_id: string;
  board_stop_name: string;
  alight_stop_name: string;
  boarded_at: string;
  alighted_at: string;
  bus_distance_km: number;
  walk_distance_km: number;
  duration_minutes: number;
  fare_paid: number;
  detection_confidence: number;
  alight_confirmed_by: "user_tap" | "timeout" | "auto_geofence";
}

interface UseTransitTrackerOptions {
  onTripCompleted?: (trip: CompletedTripPayload) => Promise<void> | void;
}

export function useTransitTracker({ onTripCompleted }: UseTransitTrackerOptions = {}) {
  const [isTracking, setIsTracking] = useState(false);
  const [isBannerVisible, setIsBannerVisible] = useState(false);
  const [context, setContext] = useState<TransitTrackingContext | null>(null);
  const [trackingState, setTrackingState] = useState<TrackingState>("IDLE");
  const [movementClass, setMovementClass] = useState<MovementClass>("STATIONARY");
  const [currentSpeedKmh, setCurrentSpeedKmh] = useState(0);
  const [sustainedSeconds, setSustainedSeconds] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [detectedBoardStop, setDetectedBoardStop] = useState<DetectionStop | null>(null);
  const [detectedAlightStop, setDetectedAlightStop] = useState<DetectionStop | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const speedSmootherRef = useRef(new SpeedSmoother(5));
  const boardTimeRef = useRef<Date | null>(null);
  const sustainedTimerRef = useRef<NodeJS.Timeout | null>(null);
  const elapsedTimerRef = useRef<NodeJS.Timeout | null>(null);
  const alightTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Stop tracking and clean timers
  const cleanup = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== "undefined") {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (sustainedTimerRef.current) {
      clearInterval(sustainedTimerRef.current);
      sustainedTimerRef.current = null;
    }
    if (elapsedTimerRef.current) {
      clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
    if (alightTimeoutRef.current) {
      clearTimeout(alightTimeoutRef.current);
      alightTimeoutRef.current = null;
    }
    speedSmootherRef.current.reset();
  }, []);

  // Complete and log the trip
  const finishTrip = useCallback(
    async (confirmedBy: "user_tap" | "timeout" | "auto_geofence") => {
      if (!context) return;

      const now = new Date();
      const boardTime = boardTimeRef.current ?? new Date(now.getTime() - 20 * 60_000);
      const durationMinutes = Math.max(
        1,
        Math.round((now.getTime() - boardTime.getTime()) / 60_000)
      );

      const payload: CompletedTripPayload = {
        route_id: context.routeId,
        board_stop_name: detectedBoardStop?.name || context.boardStop.name,
        alight_stop_name: detectedAlightStop?.name || context.alightStop.name,
        boarded_at: boardTime.toISOString(),
        alighted_at: now.toISOString(),
        bus_distance_km: Number(context.busDistanceKm.toFixed(2)),
        walk_distance_km: Number(context.walkDistanceKm.toFixed(2)),
        duration_minutes: durationMinutes,
        fare_paid: calculatePbsFare(context.busDistanceKm),
        detection_confidence: 0.94,
        alight_confirmed_by: confirmedBy,
      };

      try {
        if (onTripCompleted) {
          await onTripCompleted(payload);
        }
      } catch (err) {
        console.error("Failed to complete trip callback:", err);
      } finally {
        cleanup();
        setIsTracking(false);
        setIsBannerVisible(false);
        setTrackingState("COMPLETED");
        setTimeout(() => {
          setTrackingState("IDLE");
          setContext(null);
        }, 3000);
      }
    },
    [context, detectedBoardStop, detectedAlightStop, onTripCompleted, cleanup]
  );

  // Manual trigger if user wants to force confirm boarding
  const manualConfirmBoarding = useCallback(() => {
    if (!context) return;
    boardTimeRef.current = new Date();
    setDetectedBoardStop(context.boardStop);
    setTrackingState("ON_BOARD");
    setSustainedSeconds(60);

    if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
    elapsedTimerRef.current = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
  }, [context]);

  // Manual trigger to confirm alighting
  const confirmAlighting = useCallback(
    (confirmedBy: "user_tap" | "timeout" = "user_tap") => {
      finishTrip(confirmedBy);
    },
    [finishTrip]
  );

  // Start active tracking
  const startTracking = useCallback(
    (newContext: TransitTrackingContext) => {
      cleanup();
      setContext(newContext);
      setIsTracking(true);
      setIsBannerVisible(true);
      setTrackingState("SEARCHING_STOP");
      setGpsError(null);
      setSustainedSeconds(0);
      setElapsedSeconds(0);
      setDetectedBoardStop(null);
      setDetectedAlightStop(null);
      boardTimeRef.current = null;

      if (typeof window === "undefined" || !navigator.geolocation) {
        setGpsError("Geolocation is not supported by your browser.");
        return;
      }

      watchIdRef.current = navigator.geolocation.watchPosition(
        (position) => {
          const rawSpeed = position.coords.speed ?? 0;
          const smoothedMps = speedSmootherRef.current.add(rawSpeed);
          const currentClass = classifyMovement(smoothedMps);
          const currentKmh = Math.round(smoothedMps * 3.6);

          setCurrentSpeedKmh(currentKmh);
          setMovementClass(currentClass);

          const userCoords = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          };

          setTrackingState((prevState) => {
            // State: SEARCHING_STOP or AT_STOP
            if (prevState === "SEARCHING_STOP" || prevState === "AT_STOP") {
              const nearStop = findNearestStopWithin(userCoords, newContext.stopsOnRoute, 80);

              if (nearStop) {
                setDetectedBoardStop(nearStop.stop);

                // Layer 1 + 2: Near stop and velocity shifts to VEHICLE (>= 5.5 m/s)
                if (currentClass === "VEHICLE") {
                  return "CONFIRMING_BOARDING";
                }
                return "AT_STOP";
              }
              return "SEARCHING_STOP";
            }

            // State: CONFIRMING_BOARDING (Layer 4: Sustained 60s vehicle speed)
            if (prevState === "CONFIRMING_BOARDING") {
              if (currentClass !== "VEHICLE") {
                // Speed dropped before 60 seconds — reset
                setSustainedSeconds(0);
                return "SEARCHING_STOP";
              }
              return "CONFIRMING_BOARDING";
            }

            // State: ON_BOARD
            if (prevState === "ON_BOARD") {
              // Check proximity to destination stop
              const nearDestStop = findNearestStopWithin(
                userCoords,
                [newContext.alightStop],
                150
              );

              if (nearDestStop && (currentClass === "WALKING" || currentClass === "STATIONARY")) {
                setDetectedAlightStop(nearDestStop.stop);
                // Start 5-minute fallback auto-confirm
                if (!alightTimeoutRef.current) {
                  alightTimeoutRef.current = setTimeout(() => {
                    finishTrip("timeout");
                  }, 5 * 60 * 1000);
                }
                return "ALIGHT_PROMPT";
              }
              return "ON_BOARD";
            }

            return prevState;
          });
        },
        (err) => {
          console.warn("GPS watch position warning:", err.message);
          setGpsError(err.message);
        },
        {
          enableHighAccuracy: true,
          maximumAge: 10000,
          timeout: 15000,
        }
      );
    },
    [cleanup, finishTrip]
  );

  // Timer for Layer 4: 60-second sustained vehicle speed
  useEffect(() => {
    if (trackingState === "CONFIRMING_BOARDING") {
      sustainedTimerRef.current = setInterval(() => {
        setSustainedSeconds((prev) => {
          if (prev >= 60) {
            if (sustainedTimerRef.current) clearInterval(sustainedTimerRef.current);
            boardTimeRef.current = new Date();
            setTrackingState("ON_BOARD");

            // Start elapsed ride timer
            if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
            elapsedTimerRef.current = setInterval(() => {
              setElapsedSeconds((e) => e + 1);
            }, 1000);

            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } else {
      if (sustainedTimerRef.current) {
        clearInterval(sustainedTimerRef.current);
        sustainedTimerRef.current = null;
      }
    }

    return () => {
      if (sustainedTimerRef.current) clearInterval(sustainedTimerRef.current);
    };
  }, [trackingState]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  const hideBanner = useCallback(() => {
    setIsBannerVisible(false);
  }, []);

  const showBanner = useCallback(() => {
    setIsBannerVisible(true);
  }, []);

  const cancelTracking = useCallback(() => {
    cleanup();
    setIsTracking(false);
    setIsBannerVisible(false);
    setContext(null);
    setTrackingState("IDLE");
    setGpsError(null);
    setSustainedSeconds(0);
    setElapsedSeconds(0);
    setDetectedBoardStop(null);
    setDetectedAlightStop(null);
    boardTimeRef.current = null;
  }, [cleanup]);

  return {
    isTracking,
    isBannerVisible,
    context,
    trackingState,
    movementClass,
    currentSpeedKmh,
    sustainedSeconds,
    elapsedSeconds,
    detectedBoardStop,
    detectedAlightStop,
    gpsError,
    startTracking,
    hideBanner,
    showBanner,
    cancelTracking,
    stopTracking: cancelTracking,
    manualConfirmBoarding,
    confirmAlighting,
  };
}
