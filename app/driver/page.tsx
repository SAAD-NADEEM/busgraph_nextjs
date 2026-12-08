"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { fetchDriverProfile, type DriverProfile } from "@/lib/driverService";
import DriverLoginGate from "@/components/driver/DriverLoginGate";
import DriverSetupCard from "@/components/driver/DriverSetupCard";
import DriverConsole from "@/components/driver/DriverConsole";

export default function DriverPage() {
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string>("");
  const [passengerEmail, setPassengerEmail] = useState<string | null>(null);
  const [driverProfile, setDriverProfile] = useState<DriverProfile | null>(null);

  const loadSessionAndDriver = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setUserId(null);
        setUserEmail("");
        setPassengerEmail(null);
        setDriverProfile(null);
        return;
      }

      const isDriverAuth = user.app_metadata?.provider === "email";
      if (!isDriverAuth) {
        setUserId(null);
        setUserEmail("");
        setPassengerEmail(user.email ?? "passenger account");
        setDriverProfile(null);
        return;
      }

      setPassengerEmail(null);
      setUserId(user.id);
      setUserEmail(user.email ?? "");
      const profile = await fetchDriverProfile(user.id);
      setDriverProfile(profile);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSessionAndDriver();
  }, [loadSessionAndDriver]);

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    setUserId(null);
    setUserEmail("");
    setDriverProfile(null);
  };

  if (loading) {
    return (
      <div
        style={{
          minHeight: "100dvh",
          background: "#0D1114",
          color: "#9AA7B2",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "10px",
          fontSize: "14px",
        }}
      >
        <Loader2 size={18} className="animate-spin" />
        <span>Loading driver portal...</span>
      </div>
    );
  }

  if (!userId) {
    return (
      <DriverLoginGate
        passengerEmail={passengerEmail}
        onLoginSuccess={loadSessionAndDriver}
      />
    );
  }

  if (!driverProfile) {
    return (
      <DriverSetupCard
        userId={userId}
        userEmail={userEmail}
        onSetupComplete={(profile) => setDriverProfile(profile)}
        onSignOut={handleSignOut}
      />
    );
  }

  return <DriverConsole driver={driverProfile} onSignOut={handleSignOut} />;
}
