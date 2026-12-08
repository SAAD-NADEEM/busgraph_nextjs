"use client";

import { useState } from "react";
import { createClient } from "@/utils/supabase/client";
import { Loader2, Bus, Shield } from "lucide-react";

interface DriverLoginGateProps {
  passengerEmail?: string | null;
  onLoginSuccess: () => void;
}

type RoleTab = "driver" | "admin";

export default function DriverLoginGate({
  passengerEmail,
  onLoginSuccess,
}: DriverLoginGateProps) {
  const [roleTab, setRoleTab] = useState<RoleTab>("driver");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (roleTab !== "driver") return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Enter both your driver email and password.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (authError) {
        setError(authError.message);
        return;
      }

      onLoginSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100dvh",
        background: "#0D1114",
        color: "#F2F5F7",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px 16px",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "400px",
          background: "#151B20",
          border: "1px solid #263038",
          borderRadius: "14px",
          padding: "28px 24px",
        }}
      >
        <div style={{ marginBottom: "22px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              marginBottom: "8px",
            }}
          >
            <div
              style={{
                width: "34px",
                height: "34px",
                borderRadius: "8px",
                background: "#C85A17",
                color: "#FFFFFF",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Bus size={18} />
            </div>
            <h1
              style={{
                fontFamily: "var(--font-heading)",
                fontSize: "20px",
                fontWeight: 700,
                letterSpacing: "-0.01em",
                margin: 0,
                color: "#F2F5F7",
              }}
            >
              BusGraph Driver
            </h1>
          </div>
          <p style={{ fontSize: "13px", color: "#9AA7B2", margin: 0, lineHeight: 1.5 }}>
            Sign in with your assigned fleet account to broadcast live bus location.
          </p>
        </div>

        {/* Role Selector: Driver vs Static Admin Button */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "6px",
            padding: "4px",
            background: "#0D1114",
            border: "1px solid #263038",
            borderRadius: "10px",
            marginBottom: "20px",
          }}
        >
          <button
            type="button"
            onClick={() => {
              setRoleTab("driver");
              setError(null);
            }}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
              padding: "9px 12px",
              borderRadius: "7px",
              border: "none",
              background: roleTab === "driver" ? "#1E272E" : "transparent",
              color: roleTab === "driver" ? "#F2F5F7" : "#7D8B97",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <Bus size={15} />
            <span>Driver</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setRoleTab("admin");
              setError(null);
            }}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
              padding: "9px 12px",
              borderRadius: "7px",
              border: "none",
              background: roleTab === "admin" ? "#1E272E" : "transparent",
              color: roleTab === "admin" ? "#F2F5F7" : "#7D8B97",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <Shield size={15} />
            <span>Admin</span>
          </button>
        </div>

        {roleTab === "admin" ? (
          <div
            style={{
              padding: "16px",
              borderRadius: "10px",
              background: "#0D1114",
              border: "1px solid #263038",
              fontSize: "13px",
              color: "#9AA7B2",
              lineHeight: 1.55,
            }}
          >
            Admin controls are not enabled in this phase. Switch to{" "}
            <strong style={{ color: "#F2F5F7" }}>Driver</strong> to sign in with an account
            provisioned in Supabase.
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            {passengerEmail && (
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: "8px",
                  background: "#0D1114",
                  border: "1px solid #263038",
                  color: "#9AA7B2",
                  fontSize: "12px",
                  lineHeight: 1.45,
                }}
              >
                Currently signed in as passenger ({passengerEmail}). Sign in with a driver
                account to continue.
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label
                htmlFor="driver-email"
                style={{ fontSize: "13px", fontWeight: 500, color: "#CBD5DF" }}
              >
                Driver ID (Email)
              </label>
              <input
                id="driver-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="driver@busgraph.app"
                style={{
                  width: "100%",
                  padding: "11px 12px",
                  borderRadius: "8px",
                  border: "1px solid #263038",
                  background: "#0D1114",
                  color: "#F2F5F7",
                  fontSize: "14px",
                  outline: "none",
                }}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label
                htmlFor="driver-password"
                style={{ fontSize: "13px", fontWeight: 500, color: "#CBD5DF" }}
              >
                Password
              </label>
              <input
                id="driver-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                style={{
                  width: "100%",
                  padding: "11px 12px",
                  borderRadius: "8px",
                  border: "1px solid #263038",
                  background: "#0D1114",
                  color: "#F2F5F7",
                  fontSize: "14px",
                  outline: "none",
                }}
              />
            </div>

            {error && (
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: "8px",
                  background: "rgba(201, 59, 59, 0.14)",
                  border: "1px solid rgba(201, 59, 59, 0.45)",
                  color: "#FCA5A5",
                  fontSize: "13px",
                  lineHeight: 1.4,
                }}
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              style={{
                marginTop: "4px",
                width: "100%",
                padding: "12px 16px",
                borderRadius: "8px",
                border: "none",
                background: "#C85A17",
                color: "#FFFFFF",
                fontSize: "14px",
                fontWeight: 600,
                cursor: submitting ? "not-allowed" : "pointer",
                opacity: submitting ? 0.75 : 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
              }}
            >
              {submitting && <Loader2 size={16} className="animate-spin" />}
              <span>{submitting ? "Signing in..." : "Sign in"}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
