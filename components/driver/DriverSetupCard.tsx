"use client";

import { useEffect, useState } from "react";
import { Loader2, LogOut } from "lucide-react";
import { completeDriverSetup, type DriverProfile } from "@/lib/driverService";
import type { RouteData } from "@/components/AllRoutesLayer";

interface DriverSetupCardProps {
  userId: string;
  userEmail: string;
  onSetupComplete: (profile: DriverProfile) => void;
  onSignOut: () => void;
}

interface RouteOption {
  baseId: string;
  label: string;
}

export default function DriverSetupCard({
  userId,
  userEmail,
  onSetupComplete,
  onSignOut,
}: DriverSetupCardProps) {
  const [fullName, setFullName] = useState("");
  const [routeId, setRouteId] = useState("R11");
  const [routeOptions, setRouteOptions] = useState<RouteOption[]>([]);
  const [loadingRoutes, setLoadingRoutes] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/all-routes")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: RouteData[]) => {
        const seen = new Set<string>();
        const opts: RouteOption[] = [];
        for (const r of data) {
          const base = r.routeId.split("_")[0].toUpperCase();
          if (seen.has(base)) continue;
          seen.add(base);
          const cleanName = r.name
            .replace(new RegExp(`^${base}\\s*`, "i"), "")
            .replace(/^\((.*)\)$/, "$1")
            .trim();
          opts.push({
            baseId: base,
            label: cleanName ? `${base} (${cleanName})` : base,
          });
        }
        opts.sort((a, b) => a.baseId.localeCompare(b.baseId, undefined, { numeric: true }));
        if (opts.length > 0) {
          setRouteOptions(opts);
          setRouteId(opts.some((o) => o.baseId === "R11") ? "R11" : opts[0].baseId);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingRoutes(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setError("Enter the driver's name.");
      return;
    }

    setSubmitting(true);
    setError(null);
    const result = await completeDriverSetup(userId, fullName, routeId);
    setSubmitting(false);

    if (result.error || !result.data) {
      setError(result.error || "Failed to save driver setup.");
      return;
    }

    onSetupComplete(result.data);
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
          maxWidth: "420px",
          background: "#151B20",
          border: "1px solid #263038",
          borderRadius: "14px",
          padding: "28px 24px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: "12px",
            marginBottom: "18px",
          }}
        >
          <div>
            <h1
              style={{
                fontFamily: "var(--font-heading)",
                fontSize: "20px",
                fontWeight: 700,
                margin: "0 0 6px 0",
                color: "#F2F5F7",
              }}
            >
              Complete driver setup
            </h1>
            <p style={{ fontSize: "13px", color: "#9AA7B2", margin: 0, lineHeight: 1.45 }}>
              Assign the driver name and default bus route for{" "}
              <span style={{ color: "#F2F5F7", fontWeight: 500 }}>{userEmail}</span>.
            </p>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            style={{
              background: "transparent",
              border: "1px solid #263038",
              borderRadius: "7px",
              color: "#9AA7B2",
              padding: "6px 8px",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "4px",
              fontSize: "12px",
              flexShrink: 0,
            }}
            title="Sign out"
          >
            <LogOut size={13} />
            <span>Sign out</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label
              htmlFor="setup-driver-name"
              style={{ fontSize: "13px", fontWeight: 500, color: "#CBD5DF" }}
            >
              Driver name
            </label>
            <input
              id="setup-driver-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Tariq Ahmed"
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
              htmlFor="setup-bus-route"
              style={{ fontSize: "13px", fontWeight: 500, color: "#CBD5DF" }}
            >
              Assigned bus route
            </label>
            <select
              id="setup-bus-route"
              value={routeId}
              onChange={(e) => setRouteId(e.target.value)}
              disabled={loadingRoutes}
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
            >
              {loadingRoutes ? (
                <option value="R11">Loading routes...</option>
              ) : (
                routeOptions.map((opt) => (
                  <option key={opt.baseId} value={opt.baseId}>
                    {opt.label}
                  </option>
                ))
              )}
            </select>
            <span style={{ fontSize: "12px", color: "#7D8B97" }}>
              This locks the account to the selected bus route for future logins.
            </span>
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
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || loadingRoutes}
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
              cursor: submitting || loadingRoutes ? "not-allowed" : "pointer",
              opacity: submitting || loadingRoutes ? 0.75 : 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
            }}
          >
            {submitting && <Loader2 size={16} className="animate-spin" />}
            <span>{submitting ? "Saving setup..." : "Complete setup"}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
