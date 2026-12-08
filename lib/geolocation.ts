export interface GeoPoint {
  lat: number;
  lng: number;
  heading: number;
  speedKmh: number;
  accuracyM: number;
}

export function formatGeolocationError(err: GeolocationPositionError | { code?: number; message?: string }): string {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return "Location requires HTTPS or localhost. On mobile, open the HTTPS URL (e.g. Vercel) instead of a local HTTP IP.";
  }

  switch (err.code) {
    case 1:
      return "Location access was denied. Allow Location in your browser site settings (and Windows/Phone Location Services), then retry.";
    case 2:
      return "Location is unavailable. Make sure GPS or Windows/Phone Location Services are turned on.";
    case 3:
      return "GPS timed out while acquiring a fix. Try moving near a window or retrying.";
    default:
      return err.message || "Unable to access device location.";
  }
}

/**
 * Starts a resilient geolocation watcher that tries high-accuracy GPS first
 * and automatically falls back to standard (Wi-Fi/network) accuracy if GPS
 * times out or is unavailable (common on desktops/indoors).
 */
export function watchResilientPosition(
  onSuccess: (point: GeoPoint) => void,
  onError: (message: string, isFatalPermissionError: boolean) => void
): () => void {
  if (typeof window === "undefined" || !navigator.geolocation) {
    onError("Geolocation is not supported by this browser.", true);
    return () => {};
  }

  if (!window.isSecureContext) {
    onError(
      "Location requires HTTPS or localhost. On mobile, open the HTTPS URL instead of a local HTTP IP.",
      true
    );
    return () => {};
  }

  let activeWatchId: number | null = null;
  let cancelled = false;
  let usingFallback = false;

  const startWatch = (highAccuracy: boolean) => {
    if (cancelled) return;
    if (activeWatchId !== null) {
      navigator.geolocation.clearWatch(activeWatchId);
      activeWatchId = null;
    }

    activeWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (cancelled) return;
        onSuccess({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          heading: pos.coords.heading ?? 0,
          speedKmh:
            pos.coords.speed !== null && pos.coords.speed >= 0
              ? pos.coords.speed * 3.6
              : 0,
          accuracyM: pos.coords.accuracy ?? 0,
        });
      },
      (err) => {
        if (cancelled) return;
        // If high-accuracy GPS timed out or is unavailable (desktop/indoors), fall back once
        if (highAccuracy && !usingFallback && (err.code === 2 || err.code === 3)) {
          usingFallback = true;
          startWatch(false);
          return;
        }
        onError(formatGeolocationError(err), err.code === 1);
      },
      highAccuracy
        ? { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
        : { enableHighAccuracy: false, maximumAge: 30000, timeout: 15000 }
    );
  };

  startWatch(true);

  return () => {
    cancelled = true;
    if (activeWatchId !== null) {
      navigator.geolocation.clearWatch(activeWatchId);
      activeWatchId = null;
    }
  };
}
