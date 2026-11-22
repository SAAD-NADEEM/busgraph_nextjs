"use client";
import { useState, useEffect } from "react";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
  SheetClose,
} from "@/components/ui/sheet";
import {
  Map,
  LayoutDashboard,
  Radio,
  Coins,
  X,
  LogOut,
  User,
  Loader2,
} from "lucide-react";
import { RouteLegendView } from "./RouteLegendSheet";
import { StudentDashboardView } from "./StudentDashboardSheet";
import { LiveTrackerView } from "./LiveTrackerSheet";
import { RewardsWalletView } from "./RewardsWalletSheet";
import AuthPrompt, { GoogleLogo } from "./AuthPrompt";
import { useAuth } from "@/context/AuthContext";
import { fetchUserTransactions } from "@/lib/spottingService";
import type { RouteData } from "./AllRoutesLayer";
import type {
  TrackingState,
  MovementClass,
  TransitTrackingContext,
  DetectionStop,
} from "@/lib/transitDetector";

export interface ActiveTrackingSession {
  isTracking: boolean;
  isBannerVisible: boolean;
  trackingState: TrackingState;
  context: TransitTrackingContext | null;
  currentSpeedKmh: number;
  movementClass: MovementClass;
  elapsedSeconds: number;
  sustainedSeconds: number;
  detectedBoardStop: DetectionStop | null;
  detectedAlightStop: DetectionStop | null;
  gpsError: string | null;
  onShowOnMap: () => void;
  onCancelTracking: () => void;
  onConfirmAlight: () => void;
}
import type {
  ActiveBoardingSession,
  LiveBusSpotting,
  StudentProfile,
  CommuteTrip,
  CoinTransaction,
  FavoriteRoute,
} from "@/lib/commuteTypes";
import type { TransitOption } from "@/lib/routeMatcher";

export type MenuTab = "legend" | "dashboard" | "tracker" | "coins";

interface SideMenuSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeTab: MenuTab;
  onTabChange: (tab: MenuTab) => void;
  routes: RouteData[];
  loadingRoutes: boolean;
  visibleRouteIds: Set<string>;
  onToggleRoute: (routeId: string, checked: boolean) => void;
  profile: StudentProfile | null;
  trips: CommuteTrip[];
  activeBoarding: ActiveBoardingSession | null;
  spottings: LiveBusSpotting[];
  coinBalance: number;
  transactions: CoinTransaction[];
  selectedOption: TransitOption | null;
  onFocusLocation: (lat: number, lng: number) => void;
  activeTracker?: ActiveTrackingSession | null;
  onSpottingCreated?: (spotting: LiveBusSpotting) => void;
  onSelectFavoriteRoute?: (fav: FavoriteRoute) => void;
  dark?: boolean;
}

const TABS: { id: MenuTab; label: string; icon: typeof Map }[] = [
  { id: "legend", label: "Routes", icon: Map },
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "tracker", label: "Live Buses", icon: Radio },
  { id: "coins", label: "Coins", icon: Coins },
];

export default function SideMenuSheet({
  open,
  onOpenChange,
  activeTab,
  onTabChange,
  routes,
  loadingRoutes,
  visibleRouteIds,
  onToggleRoute,
  profile,
  trips,
  activeBoarding,
  spottings,
  coinBalance,
  transactions,
  selectedOption,
  onFocusLocation,
  activeTracker,
  onSpottingCreated,
  onSelectFavoriteRoute,
  dark = true,
}: SideMenuSheetProps) {
  const {
    isAuthenticated,
    user,
    displayName,
    email,
    avatarUrl,
    profile: dbProfile,
    userTrips,
    signInWithGoogle,
    signOut,
    loading: authLoading,
  } = useAuth();
  const [signingIn, setSigningIn] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [userTransactions, setUserTransactions] = useState<CoinTransaction[]>([]);

  useEffect(() => {
    if (user?.id) {
      fetchUserTransactions(user.id).then((txns) => {
        setUserTransactions(txns);
      });
    } else {
      setUserTransactions([]);
    }
  }, [user?.id, dbProfile?.coin_balance]);

  const handleGoogleSignIn = async () => {
    try {
      setSigningIn(true);
      await signInWithGoogle();
    } catch (err) {
      console.error("Sign in failed:", err);
      setSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    try {
      setSigningOut(true);
      await signOut();
    } catch (err) {
      console.error("Sign out failed:", err);
    } finally {
      setSigningOut(false);
    }
  };

  const effectiveCoinBalance = isAuthenticated
    ? (dbProfile?.coin_balance ?? 0)
    : 0;

  const effectiveProfile: StudentProfile | null = isAuthenticated
    ? {
        _id: dbProfile?.id || "user",
        _type: "studentProfile",
        _createdAt: dbProfile?.created_at || new Date().toISOString(),
        studentId: "",
        displayName: dbProfile?.display_name || displayName,
        university: "",
        verifiedStudent: false,
        coinBalance: effectiveCoinBalance,
        lifetimeCoinsEarned: dbProfile?.lifetime_coins_earned ?? 0,
        easypaisaNumber: "",
        avatarUrl: (dbProfile?.avatar_url ?? avatarUrl) || undefined,
      }
    : null;

  const effectiveTrips = isAuthenticated ? userTrips : trips;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showCloseButton={false}
        showOverlay={false}
        className="!fixed !z-50 !inset-[10px] !h-auto !w-auto !max-w-none rounded-xl border border-border shadow-2xl flex flex-col bg-background text-foreground overflow-hidden sm:!inset-y-0 sm:!right-0 sm:!left-auto sm:!h-full sm:!w-1/4 sm:!min-w-[320px] sm:!max-w-none sm:!rounded-none sm:!border-0 sm:!border-l sm:!border-border"
      >
        <SheetTitle className="sr-only">BusGraph Menu</SheetTitle>
        <SheetDescription className="sr-only">
          Transit navigation, bus routes, student dashboard, tracker, and rewards
        </SheetDescription>

        {/* Top Header */}
        <div
          style={{
            padding: "14px 16px 10px",
            borderBottom: "1px solid var(--border)",
            display: "flex",
            flexDirection: "column",
            gap: 10,
            background: "var(--card)",
            flexShrink: 0,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <img
                src="/icons/icon-192x192.png"
                alt="BusGraph"
                width={20}
                height={20}
                style={{ borderRadius: "4px", objectFit: "contain" }}
              />
              <span style={{ fontWeight: 700, fontSize: "14px", color: "var(--foreground)" }}>
                BusGraph Menu
              </span>
            </div>

            <SheetClose asChild>
              <button
                type="button"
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
                aria-label="Close menu"
              >
                <X size={18} />
              </button>
            </SheetClose>
          </div>

          {/* Account Status Card */}
          {!isAuthenticated ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "8px 12px",
                borderRadius: "8px",
                background: "var(--secondary)",
                border: "1px solid var(--border)",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--foreground)" }}>
                  Sign in with Google
                </span>
                <span
                  style={{
                    fontSize: "11px",
                    color: "var(--muted-foreground)",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  Save rides &amp; unlock live features
                </span>
              </div>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={signingIn || authLoading}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "6px 12px",
                  borderRadius: "6px",
                  background: "var(--foreground)",
                  color: "var(--background)",
                  border: "none",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: signingIn || authLoading ? "not-allowed" : "pointer",
                  flexShrink: 0,
                }}
              >
                {signingIn ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <GoogleLogo size={13} />
                )}
                <span>Sign In</span>
              </button>
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "8px 12px",
                borderRadius: "8px",
                background: "var(--secondary)",
                border: "1px solid var(--border)",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    width={32}
                    height={32}
                    style={{
                      borderRadius: "50%",
                      objectFit: "cover",
                      border: "1px solid var(--border)",
                      flexShrink: 0,
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: "50%",
                      background: "var(--muted)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "var(--foreground)",
                      flexShrink: 0,
                    }}
                  >
                    <User size={16} />
                  </div>
                )}
                <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                  <span
                    style={{
                      fontSize: "12px",
                      fontWeight: 700,
                      color: "var(--foreground)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {displayName}
                  </span>
                  <span
                    style={{
                      fontSize: "10px",
                      color: "var(--muted-foreground)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {email || "Google Account"}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGoogleSignOut}
                disabled={signingOut}
                title="Sign out"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "5px 8px",
                  borderRadius: "6px",
                  background: "transparent",
                  color: "var(--muted-foreground)",
                  border: "1px solid var(--border)",
                  fontSize: "11px",
                  fontWeight: 500,
                  cursor: signingOut ? "not-allowed" : "pointer",
                  flexShrink: 0,
                }}
              >
                {signingOut ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <LogOut size={12} />
                )}
                <span>Sign Out</span>
              </button>
            </div>
          )}

          {/* Navigation Tabs Bar */}
          <div
            style={{
              display: "flex",
              gap: 4,
              overflowX: "auto",
              paddingBottom: 2,
              scrollbarWidth: "none",
            }}
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onTabChange(tab.id)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    padding: "6px 10px",
                    borderRadius: "8px",
                    border: isActive
                      ? "1px solid var(--border)"
                      : "1px solid transparent",
                    background: isActive
                      ? "var(--secondary)"
                      : "transparent",
                    color: isActive
                      ? "var(--foreground)"
                      : "var(--muted-foreground)",
                    fontSize: "12px",
                    fontWeight: isActive ? 700 : 500,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    transition: "all 0.15s ease",
                    flexShrink: 0,
                  }}
                >
                  <Icon size={14} />
                  <span>{tab.label}</span>

                  {tab.id === "dashboard" && activeTracker?.isTracking && (
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: "50%",
                        background: "var(--primary)",
                        boxShadow: "0 0 6px var(--primary)",
                      }}
                    />
                  )}

                  {tab.id === "tracker" && spottings.length > 0 && (
                    <span
                      style={{
                        background: "var(--muted)",
                        color: "var(--foreground)",
                        border: "1px solid var(--border)",
                        fontSize: "9px",
                        fontWeight: 800,
                        padding: "0 5px",
                        borderRadius: "999px",
                      }}
                    >
                      {spottings.length}
                    </span>
                  )}

                  {tab.id === "coins" && (
                    <span
                      style={{
                        background: "var(--muted)",
                        color: "var(--foreground)",
                        border: "1px solid var(--border)",
                        fontSize: "9px",
                        fontWeight: 800,
                        padding: "0 5px",
                        borderRadius: "999px",
                      }}
                    >
                      {effectiveCoinBalance}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab Body View */}
        <div style={{ flex: 1, overflow: "hidden", display: "flex", flexDirection: "column" }}>
          {activeTab === "legend" && (
            <RouteLegendView
              routes={routes}
              loading={loadingRoutes}
              visibleRouteIds={visibleRouteIds}
              onToggleRoute={onToggleRoute}
              dark={dark}
            />
          )}

          {activeTab === "dashboard" &&
            (!isAuthenticated ? (
              <div style={{ flex: 1, overflowY: "auto", padding: "16px", display: "flex", flexDirection: "column", justifyContent: "center" }}>
                <AuthPrompt
                  featureName="Passenger Dashboard"
                  description="Sign in with your Google account to view verified bus trips, commute spending analytics, and fare savings."
                />
              </div>
            ) : (
              <StudentDashboardView
                profile={effectiveProfile}
                trips={effectiveTrips}
                activeTracker={activeTracker}
                onOpenRewards={() => onTabChange("coins")}
                onSelectFavoriteRoute={(fav) => {
                  onOpenChange(false);
                  onSelectFavoriteRoute?.(fav);
                }}
                dark={dark}
              />
            ))}

          {activeTab === "tracker" && (
            <LiveTrackerView
              activeBoarding={activeBoarding}
              spottings={spottings}
              coinBalance={effectiveCoinBalance}
              selectedOption={selectedOption}
              onFocusLocation={onFocusLocation}
              onSpottingCreated={onSpottingCreated}
              dark={dark}
            />
          )}

          {activeTab === "coins" &&
            (!isAuthenticated ? (
              <div style={{ flex: 1, overflowY: "auto", padding: "16px", display: "flex", flexDirection: "column", justifyContent: "center" }}>
                <AuthPrompt
                  featureName="Coins & Rewards"
                  description="Sign in with Google to claim daily transit rewards, check your balance, and redeem vouchers."
                />
              </div>
            ) : (
              <RewardsWalletView
                profile={effectiveProfile}
                transactions={userTransactions.length > 0 ? userTransactions : transactions}
                dark={dark}
              />
            ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}

