"use client";

import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { LogIn, Loader2, ShieldCheck } from "lucide-react";

interface AuthPromptProps {
  title?: string;
  description?: string;
  featureName?: string;
}

export function GoogleLogo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.16 0 9.97 0 12s.45 3.84 1.25 5.42l4.03-3.15z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
      />
    </svg>
  );
}

export default function AuthPrompt({
  title = "Sign in required",
  description = "Connect your Google account to unlock full transit features, rewards, and community updates.",
  featureName,
}: AuthPromptProps) {
  const { signInWithGoogle } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleSignIn = async () => {
    try {
      setSubmitting(true);
      setErrorMsg("");
      await signInWithGoogle();
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to initiate sign in. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: "32px 20px",
        margin: "auto 0",
        gap: "16px",
        background: "var(--card)",
        border: "1px solid var(--border)",
        borderRadius: "12px",
      }}
    >
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: "50%",
          background: "var(--secondary)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "var(--foreground)",
        }}
      >
        <ShieldCheck size={22} />
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        <h3
          style={{
            fontSize: "15px",
            fontWeight: 700,
            margin: 0,
            color: "var(--foreground)",
          }}
        >
          {featureName ? `Sign in to access ${featureName}` : title}
        </h3>
        <p
          style={{
            fontSize: "13px",
            lineHeight: 1.5,
            color: "var(--muted-foreground)",
            margin: 0,
            maxWidth: "320px",
          }}
        >
          {description}
        </p>
      </div>

      {errorMsg && (
        <div
          style={{
            fontSize: "12px",
            color: "var(--destructive)",
            background: "var(--secondary)",
            border: "1px solid var(--border)",
            padding: "8px 12px",
            borderRadius: "6px",
            maxWidth: "320px",
          }}
        >
          {errorMsg}
        </div>
      )}

      <button
        type="button"
        onClick={handleSignIn}
        disabled={submitting}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "10px",
          width: "100%",
          maxWidth: "280px",
          padding: "10px 16px",
          borderRadius: "8px",
          border: "1px solid var(--border)",
          background: "var(--foreground)",
          color: "var(--background)",
          fontSize: "13px",
          fontWeight: 600,
          cursor: submitting ? "not-allowed" : "pointer",
          opacity: submitting ? 0.7 : 1,
          transition: "opacity 0.15s ease",
        }}
      >
        {submitting ? (
          <>
            <Loader2 size={16} className="animate-spin" />
            <span>Connecting...</span>
          </>
        ) : (
          <>
            <GoogleLogo size={18} />
            <span>Continue with Google</span>
          </>
        )}
      </button>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "6px",
          fontSize: "11px",
          color: "var(--muted-foreground)",
        }}
      >
        <LogIn size={12} />
        <span>One-click Google sign in • No password required</span>
      </div>
    </div>
  );
}
