import { createClient } from "@/utils/supabase/client";

export interface DriverProfile {
  userId: string;
  fullName: string;
  assignedRouteId: string;
  isActive: boolean;
  createdAt: string;
}

export interface LiveDriverBus {
  driverId: string;
  routeId: string;
  driverName: string;
  lat: number;
  lng: number;
  heading: number;
  speedKmh: number;
  isMoving: boolean;
  tripStartedAt: string | null;
  updatedAt: string;
}

function mapDriverRow(row: Record<string, unknown>): DriverProfile {
  return {
    userId: String(row.user_id),
    fullName: String(row.full_name ?? ""),
    assignedRouteId: String(row.assigned_route_id ?? ""),
    isActive: Boolean(row.is_active ?? true),
    createdAt: String(row.created_at ?? ""),
  };
}

function mapLiveBusRow(row: Record<string, unknown>): LiveDriverBus {
  return {
    driverId: String(row.driver_id),
    routeId: String(row.route_id ?? ""),
    driverName: String(row.driver_name ?? "Driver"),
    lat: Number(row.lat),
    lng: Number(row.lng),
    heading: Number(row.heading ?? 0),
    speedKmh: Number(row.speed_kmh ?? 0),
    isMoving: Boolean(row.is_moving),
    tripStartedAt: row.trip_started_at ? String(row.trip_started_at) : null,
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

export async function fetchDriverProfile(
  userId: string
): Promise<DriverProfile | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("drivers")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    console.warn("Failed to fetch driver profile:", error.message);
    return null;
  }
  return data ? mapDriverRow(data as Record<string, unknown>) : null;
}

export async function completeDriverSetup(
  userId: string,
  fullName: string,
  assignedRouteId: string
): Promise<{ data?: DriverProfile; error?: string }> {
  const trimmedName = fullName.trim();
  const cleanRoute = assignedRouteId.trim().toUpperCase();
  if (!trimmedName) return { error: "Enter the driver's full name." };
  if (!cleanRoute) return { error: "Select a bus route." };

  const supabase = createClient();
  const { data, error } = await supabase
    .from("drivers")
    .insert({
      user_id: userId,
      full_name: trimmedName,
      assigned_route_id: cleanRoute,
      is_active: true,
    })
    .select("*")
    .single();

  if (error) {
    return { error: error.message };
  }
  return { data: mapDriverRow(data as Record<string, unknown>) };
}

export async function fetchActiveLiveBuses(): Promise<LiveDriverBus[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("live_buses")
    .select("*")
    .eq("is_moving", true);

  if (error) {
    console.warn("Failed to fetch active live buses:", error.message);
    return [];
  }
  return (data ?? []).map((row) => mapLiveBusRow(row as Record<string, unknown>));
}

export async function fetchOwnLiveBus(
  driverId: string
): Promise<LiveDriverBus | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("live_buses")
    .select("*")
    .eq("driver_id", driverId)
    .maybeSingle();

  if (error) {
    console.warn("Failed to fetch own live bus:", error.message);
    return null;
  }
  return data ? mapLiveBusRow(data as Record<string, unknown>) : null;
}

export async function upsertDriverBusState(payload: {
  driverId: string;
  routeId: string;
  driverName: string;
  lat: number;
  lng: number;
  heading?: number;
  speedKmh?: number;
  isMoving: boolean;
  tripStartedAt?: string | null;
}): Promise<{ error?: string }> {
  const supabase = createClient();
  const { error } = await supabase.from("live_buses").upsert(
    {
      driver_id: payload.driverId,
      route_id: payload.routeId,
      driver_name: payload.driverName,
      lat: payload.lat,
      lng: payload.lng,
      heading: payload.heading ?? 0,
      speed_kmh: payload.speedKmh ?? 0,
      is_moving: payload.isMoving,
      trip_started_at: payload.tripStartedAt ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "driver_id" }
  );

  if (error) {
    return { error: error.message };
  }
  return {};
}
