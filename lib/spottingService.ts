import { createClient } from "@/utils/supabase/client";
import type { CrowdLevel, LiveBusSpotting, CoinTransaction } from "./commuteTypes";

export interface CreateSpottingPayload {
  userId: string;
  reporterName: string;
  routeId: string;
  stopName: string;
  lat: number;
  lng: number;
  crowdLevel: CrowdLevel;
  photoBlob: Blob;
}

export interface SpottingSubmissionResult {
  success: boolean;
  spotting?: LiveBusSpotting;
  error?: string;
  coinsAwarded?: number;
  reasoning?: string;
  stage?: string;
}

/**
 * Uploads a WebRTC-captured live JPEG Blob directly to the Supabase Storage bucket 'spotting_photos'.
 * Uses a unique filename per user and timestamp to prevent collisions.
 */
export async function uploadSpottingPhoto(blob: Blob, userId: string): Promise<string | null> {
  const supabase = createClient();
  const fileExt = "jpg";
  const fileName = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${fileExt}`;

  try {
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from("spotting_photos")
      .upload(fileName, blob, {
        contentType: "image/jpeg",
        upsert: false,
      });

    if (uploadError) {
      console.warn("Storage upload error (will attempt public URL generation or fallback):", uploadError.message);
      // Fallback: If bucket is not public or upload fails, create data URL as fallback so user flow does not crash
      return new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
      });
    }

    const { data: publicUrlData } = supabase.storage
      .from("spotting_photos")
      .getPublicUrl(uploadData.path);

    return publicUrlData.publicUrl;
  } catch (err: any) {
    console.error("Failed to upload live spotting photo:", err);
    return null;
  }
}

/**
 * Submits a live bus report through the multi-stage Anti-Cheat Verification Pipeline.
 * 1. Checks Daily Limit Constraint (max 1 spot per bus route per user per day).
 * 2. Checks Location & Corridor Proximity.
 * 3. Inspects Image with Gemini 2.5/2.0 Flash Vision Model.
 * 4. Micro-Model architectural hook.
 * 5. ONLY upon passing all stages are coins credited and the spotting activated.
 */
export async function submitLiveBusSpotting(
  payload: CreateSpottingPayload
): Promise<SpottingSubmissionResult> {
  try {
    // 1. Convert photo blob to base64 for secure pipeline inspection
    const base64Photo = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(payload.photoBlob);
    });

    // 2. Call the server-side verification endpoint
    const response = await fetch("/api/verify-spotting", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: payload.userId,
        routeId: payload.routeId,
        stopName: payload.stopName,
        lat: payload.lat,
        lng: payload.lng,
        crowdLevel: payload.crowdLevel,
        reporterName: payload.reporterName,
        photoBase64: base64Photo,
      }),
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      return {
        success: false,
        error: data.error || "Bus report verification failed.",
        stage: data.stage,
      };
    }

    return {
      success: true,
      spotting: data.spotting,
      coinsAwarded: data.coinsAwarded || 8,
      reasoning: data.reasoning,
    };
  } catch (err: any) {
    console.error("Error submitting bus spotting to verification pipeline:", err);
    return {
      success: false,
      error: err.message || "Failed to submit live spotting for verification.",
    };
  }
}

/**
 * Fetches all unexpired, active bus spottings across Karachi.
 */
export async function fetchActiveSpottings(): Promise<LiveBusSpotting[]> {
  const supabase = createClient();
  const nowIso = new Date().toISOString();

  try {
    const { data, error } = await supabase
      .from("bus_spottings")
      .select("*")
      .eq("status", "active")
      .gt("expires_at", nowIso)
      .order("created_at", { ascending: false });

    if (error) {
      console.warn("Could not fetch active spottings from Supabase:", error.message);
      return [];
    }

    return (data || []).map((row: any) => ({
      _id: row.id,
      _type: "liveBusSpotting",
      _createdAt: row.created_at,
      routeId: row.route_id,
      stopName: row.stop_name,
      lat: Number(row.lat),
      lng: Number(row.lng),
      crowdLevel: row.crowd_level as CrowdLevel,
      reportedBy: row.reporter_name || "Passenger",
      verifiedStudent: true,
      spottedAt: row.created_at,
      expiresAt: row.expires_at,
      status: "active",
      photoUrl: row.photo_url,
    }));
  } catch (err) {
    console.warn("Exception fetching bus spottings:", err);
    return [];
  }
}

/**
 * Fetches the user's real coin transaction ledger from public.coin_transactions.
 */
export async function fetchUserTransactions(userId: string): Promise<CoinTransaction[]> {
  const supabase = createClient();

  try {
    const { data, error } = await supabase
      .from("coin_transactions")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) {
      console.warn("Could not fetch coin transactions:", error.message);
      return [];
    }

    return (data || []).map((row: any) => ({
      _id: row.id,
      _type: "coinTransaction",
      _createdAt: row.created_at,
      studentId: row.user_id,
      kind: row.kind,
      coinsDelta: Number(row.coins_delta) || 0,
      description: row.description,
      createdAt: row.created_at,
    }));
  } catch (err) {
    console.warn("Exception fetching coin transactions:", err);
    return [];
  }
}
