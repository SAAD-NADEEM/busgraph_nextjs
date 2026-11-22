import { createClient } from "@/utils/supabase/client";
import type { CompletedTripPayload } from "@/hooks/useTransitTracker";
import type { CommuteTrip } from "./commuteTypes";

export async function fetchUserTrips(userId: string): Promise<CommuteTrip[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("trips")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error || !data) {
    console.warn("Could not fetch user trips from Supabase:", error?.message);
    return [];
  }

  return data.map((row: any) => ({
    _id: row.id,
    _type: "commuteTrip",
    _createdAt: row.created_at,
    studentId: row.user_id,
    routeId: row.route_id,
    boardStopName: row.board_stop_name,
    alightStopName: row.alight_stop_name,
    busDistanceKm: Number(row.bus_distance_km) || 0,
    walkDistanceKm: Number(row.walk_distance_km) || 0,
    durationMinutes: Number(row.duration_minutes) || 1,
    farePkr: Number(row.fare_paid) || 80,
    rideHailEstimatePkr: 0,
    savingsPkr: 0,
    co2SavedKg: 0,
    coinsEarned: 0,
    boardedAt: row.boarded_at,
    exitedAt: row.alighted_at,
  }));
}

export async function insertUserTrip(
  userId: string,
  payload: CompletedTripPayload
): Promise<boolean> {
  const supabase = createClient();
  const { error } = await supabase.from("trips").insert({
    user_id: userId,
    route_id: payload.route_id,
    board_stop_name: payload.board_stop_name,
    alight_stop_name: payload.alight_stop_name,
    boarded_at: payload.boarded_at,
    alighted_at: payload.alighted_at,
    bus_distance_km: payload.bus_distance_km,
    walk_distance_km: payload.walk_distance_km,
    duration_minutes: payload.duration_minutes,
    fare_paid: payload.fare_paid,
    detection_confidence: payload.detection_confidence,
    alight_confirmed_by: payload.alight_confirmed_by,
  });

  if (error) {
    console.error("Error inserting trip into Supabase:", error.message);
    return false;
  }
  return true;
}
