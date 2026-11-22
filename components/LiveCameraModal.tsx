"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import { Camera, RefreshCw, Check, X, AlertCircle } from "lucide-react";

interface LiveCameraModalProps {
  open: boolean;
  onClose: () => void;
  onPhotoCaptured: (photoBlob: Blob, previewUrl: string) => void;
}

export default function LiveCameraModal({
  open,
  onClose,
  onPhotoCaptured,
}: LiveCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    stopStream();
    setErrorMsg(null);
    setPreviewUrl(null);
    setCapturedBlob(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setErrorMsg("Camera access is not supported by this browser.");
      return;
    }

    try {
      // Prioritize environment (rear) camera on mobile phones
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
      setCameraActive(true);
    } catch (err: any) {
      console.error("Camera access error:", err);
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setErrorMsg("Camera permission was denied. Please allow camera access in your browser settings to verify your bus report.");
      } else {
        setErrorMsg(err.message || "Unable to start the camera.");
      }
    }
  }, [stopStream]);

  useEffect(() => {
    if (open) {
      startCamera();
    } else {
      stopStream();
      setPreviewUrl(null);
      setCapturedBlob(null);
    }
    return () => {
      stopStream();
    };
  }, [open, startCamera, stopStream]);

  const handleCapture = () => {
    if (!videoRef.current) return;

    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        setCapturedBlob(blob);
        setPreviewUrl(url);
        stopStream();
      },
      "image/jpeg",
      0.85
    );
  };

  const handleRetake = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    startCamera();
  };

  const handleConfirm = () => {
    if (capturedBlob && previewUrl) {
      onPhotoCaptured(capturedBlob, previewUrl);
      onClose();
    }
  };

  if (!open) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        background: "rgba(0, 0, 0, 0.85)",
        backdropFilter: "blur(6px)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "440px",
          background: "var(--card)",
          border: "1px solid var(--border)",
          borderRadius: "14px",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 20px 50px rgba(0,0,0,0.5)",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "12px 16px",
            borderBottom: "1px solid var(--border)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            background: "var(--card)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Camera size={18} color="var(--foreground)" />
            <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--foreground)" }}>
              Live Bus Camera Verification
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--muted-foreground)",
              cursor: "pointer",
              padding: "4px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: "6px",
            }}
            aria-label="Close camera"
          >
            <X size={18} />
          </button>
        </div>

        {/* Viewfinder Area */}
        <div
          style={{
            position: "relative",
            width: "100%",
            height: "300px",
            background: "#000",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          {errorMsg ? (
            <div
              style={{
                padding: "20px",
                textAlign: "center",
                color: "var(--destructive)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 8,
              }}
            >
              <AlertCircle size={28} />
              <span style={{ fontSize: "12px", lineHeight: 1.5 }}>{errorMsg}</span>
              <button
                type="button"
                onClick={startCamera}
                style={{
                  marginTop: 8,
                  padding: "6px 12px",
                  borderRadius: "6px",
                  background: "var(--secondary)",
                  color: "var(--foreground)",
                  border: "1px solid var(--border)",
                  fontSize: "11px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Retry Camera
              </button>
            </div>
          ) : previewUrl ? (
            // Frozen frame captured live
            <img
              src={previewUrl}
              alt="Live bus capture"
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
              }}
            />
          ) : (
            // Live camera stream
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                }}
              />
              <div
                style={{
                  position: "absolute",
                  top: 10,
                  left: 10,
                  background: "rgba(0,0,0,0.6)",
                  border: "1px solid rgba(255,255,255,0.2)",
                  padding: "2px 8px",
                  borderRadius: "999px",
                  color: "white",
                  fontSize: "10px",
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    background: "#ef4444",
                    boxShadow: "0 0 6px #ef4444",
                  }}
                />
                LIVE VIEWFINDER
              </div>
            </>
          )}
        </div>

        {/* Footer Controls */}
        <div
          style={{
            padding: "14px 16px",
            background: "var(--card)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
          }}
        >
          {previewUrl ? (
            <>
              <button
                type="button"
                onClick={handleRetake}
                style={{
                  flex: 1,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  padding: "10px",
                  borderRadius: "8px",
                  background: "var(--secondary)",
                  color: "var(--foreground)",
                  border: "1px solid var(--border)",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <RefreshCw size={14} />
                <span>Retake</span>
              </button>

              <button
                type="button"
                onClick={handleConfirm}
                style={{
                  flex: 1,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  padding: "10px",
                  borderRadius: "8px",
                  background: "var(--foreground)",
                  color: "var(--background)",
                  border: "none",
                  fontSize: "12px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <Check size={14} />
                <span>Use Live Photo</span>
              </button>
            </>
          ) : (
            <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
              <button
                type="button"
                onClick={handleCapture}
                disabled={!cameraActive}
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: "50%",
                  border: "4px solid var(--foreground)",
                  background: cameraActive ? "var(--foreground)" : "var(--muted)",
                  color: "var(--background)",
                  cursor: cameraActive ? "pointer" : "not-allowed",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  transition: "transform 0.1s ease",
                }}
                aria-label="Capture live photo"
              >
                <Camera size={22} color="var(--background)" />
              </button>
              <span style={{ fontSize: "11px", color: "var(--muted-foreground)" }}>
                Tap to snap photo inside or outside the bus
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
