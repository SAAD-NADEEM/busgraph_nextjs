import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { runTransitVerificationPipeline } from "@/lib/verification/transitVerificationPipeline";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, routeId, stopName, lat, lng, crowdLevel, photoBase64, reporterName } = body;

    if (!userId || !routeId || !stopName || lat === undefined || lng === undefined || !photoBase64) {
      return NextResponse.json(
        { success: false, error: "Missing required spotting fields." },
        { status: 400 }
      );
    }

    const supabase = await createClient();

    // 1. Run the Multi-Stage Transit Verification Pipeline
    const verification = await runTransitVerificationPipeline(supabase, {
      userId,
      routeId,
      stopName,
      lat: Number(lat),
      lng: Number(lng),
      photoBase64,
    });

    if (!verification.passed) {
      return NextResponse.json(
        {
          success: false,
          error: verification.reasoning,
          stage: verification.stage,
          confidence: verification.confidence,
        },
        { status: 400 }
      );
    }

    // 2. Upload Verified Photo to Supabase Storage 'spotting_photos'
    const fileName = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;

    // Extract base64 binary buffer
    let rawData = photoBase64;
    if (photoBase64.includes("base64,")) {
      rawData = photoBase64.split("base64,")[1];
    }
    const buffer = Buffer.from(rawData, "base64");

    const { data: uploadData, error: uploadError } = await supabase.storage
      .from("spotting_photos")
      .upload(fileName, buffer, {
        contentType: "image/jpeg",
        upsert: false,
      });

    let photoUrl = "";
    if (uploadError) {
      console.warn("Storage upload failed, using fallback:", uploadError.message);
      photoUrl = photoBase64; // Fallback data URL if storage bucket is not yet active
    } else {
      const { data: publicUrlData } = supabase.storage
        .from("spotting_photos")
        .getPublicUrl(uploadData.path);
      photoUrl = publicUrlData.publicUrl;
    }

    // 3. Insert Verified Spotting into public.bus_spottings
    // (Postgres trigger 'handle_new_bus_spotting' automatically awards +8 coins)
    const expiresAt = new Date(Date.now() + 25 * 60 * 1000).toISOString();

    const { data: spottingRow, error: insertError } = await supabase
      .from("bus_spottings")
      .insert({
        user_id: userId,
        route_id: routeId,
        stop_name: stopName,
        lat: Number(lat),
        lng: Number(lng),
        crowd_level: crowdLevel || "seats",
        reporter_name: reporterName || "Passenger",
        photo_url: photoUrl,
        status: "active",
        expires_at: expiresAt,
      })
      .select()
      .single();

    if (insertError) {
      console.error("Database insert error:", insertError.message);
      return NextResponse.json(
        { success: false, error: insertError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      spotting: {
        _id: spottingRow.id,
        _type: "liveBusSpotting",
        _createdAt: spottingRow.created_at,
        routeId: spottingRow.route_id,
        stopName: spottingRow.stop_name,
        lat: Number(spottingRow.lat),
        lng: Number(spottingRow.lng),
        crowdLevel: spottingRow.crowd_level,
        reportedBy: spottingRow.reporter_name,
        verifiedStudent: true,
        spottedAt: spottingRow.created_at,
        expiresAt: spottingRow.expires_at,
        status: "active",
        photoUrl: spottingRow.photo_url,
        isOwnSession: true,
      },
      coinsAwarded: 8,
      reasoning: verification.reasoning,
      stage: verification.stage,
      detectedCategory: verification.detectedCategory,
    });
  } catch (err: any) {
    console.error("Verification endpoint error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Internal verification error" },
      { status: 500 }
    );
  }
}
