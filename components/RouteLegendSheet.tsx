"use client";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import type { RouteData } from "@/components/AllRoutesLayer";
import { getRouteColor } from "@/lib/routeColors";

export interface RouteLegendViewProps {
  routes: RouteData[];
  loading: boolean;
  visibleRouteIds: Set<string>;
  onToggleRoute: (routeId: string, checked: boolean) => void;
  dark?: boolean;
}

export function RouteLegendView({
  routes,
  loading,
  visibleRouteIds,
  onToggleRoute,
}: RouteLegendViewProps) {
  const uniqueRoutes = Array.from(
    new Map(routes.map((r) => [r.routeId.split("_")[0], r])).values()
  );

  const allChecked =
    uniqueRoutes.length > 0 &&
    uniqueRoutes.every((r) => visibleRouteIds.has(r.routeId));

  const handleToggleAll = (checked: boolean) => {
    uniqueRoutes.forEach((r) => onToggleRoute(r.routeId, checked));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden", background: "var(--background)", color: "var(--foreground)" }}>
      {/* Select all */}
      {uniqueRoutes.length > 0 && (
        <div
          style={{
            padding: "12px 20px",
            borderBottom: "1px solid var(--border)",
            display: "flex",
            alignItems: "center",
            gap: 8,
            background: "var(--card)",
            flexShrink: 0,
          }}
        >
          <input
            id="legend-select-all"
            type="checkbox"
            checked={allChecked}
            onChange={(e) => handleToggleAll(e.target.checked)}
            style={{ width: 15, height: 15, cursor: "pointer", accentColor: "var(--foreground)" }}
          />
          <label
            htmlFor="legend-select-all"
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: "var(--foreground)",
              cursor: "pointer",
              userSelect: "none",
            }}
          >
            {allChecked ? "Hide all" : "Show all"} routes ({uniqueRoutes.length})
          </label>
        </div>
      )}

      {/* Route list */}
      <div style={{ overflowY: "auto", flex: 1, padding: "8px 0" }}>
        {loading && (
          <div
            style={{
              padding: "20px",
              textAlign: "center",
              color: "var(--muted-foreground)",
              fontSize: 13,
            }}
          >
            Loading routes…
          </div>
        )}

        {!loading && uniqueRoutes.length === 0 && (
          <div
            style={{
              padding: "20px",
              textAlign: "center",
              color: "var(--muted-foreground)",
              fontSize: 13,
            }}
          >
            No routes loaded yet.
          </div>
        )}

        {uniqueRoutes.map((route) => {
          const color = getRouteColor(route.routeId);
          const label = route.name.match(/\((.+)\)/)?.[1] || route.name;
          const baseId = route.routeId.split("_")[0];
          const checked = visibleRouteIds.has(route.routeId);
          const checkboxId = `legend-route-${route.routeId}`;

          return (
            <label
              key={route.routeId}
              htmlFor={checkboxId}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "9px 20px",
                cursor: "pointer",
                userSelect: "none",
                transition: "background 0.15s",
                background: checked ? "var(--secondary)" : "transparent",
                borderLeft: checked ? "3px solid var(--foreground)" : "3px solid transparent",
              }}
            >
              {/* Color swatch dot */}
              <span
                style={{
                  flexShrink: 0,
                  width: 10,
                  height: 10,
                  borderRadius: "50%",
                  background: color,
                }}
              />

              {/* Route label */}
              <span style={{ flex: 1, minWidth: 0 }}>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: "var(--foreground)",
                    marginRight: 6,
                  }}
                >
                  {baseId}
                </span>
                <span
                  style={{
                    fontSize: 12,
                    color: "var(--muted-foreground)",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    display: "inline-block",
                    maxWidth: "calc(100% - 36px)",
                    verticalAlign: "middle",
                  }}
                >
                  {label}
                </span>
              </span>

              {/* Checkbox — visually on right */}
              <input
                id={checkboxId}
                type="checkbox"
                checked={checked}
                onChange={(e) => onToggleRoute(route.routeId, e.target.checked)}
                style={{
                  flexShrink: 0,
                  width: 15,
                  height: 15,
                  cursor: "pointer",
                  accentColor: "var(--foreground)",
                }}
              />
            </label>
          );
        })}
      </div>
    </div>
  );
}

interface RouteLegendSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  routes: RouteData[];
  loading: boolean;
  visibleRouteIds: Set<string>;
  onToggleRoute: (routeId: string, checked: boolean) => void;
  dark?: boolean;
}

export default function RouteLegendSheet({
  open,
  onOpenChange,
  routes,
  loading,
  visibleRouteIds,
  onToggleRoute,
}: RouteLegendSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showOverlay={false}
        className="!fixed !z-50 !inset-[10px] !h-auto !w-auto !max-w-none rounded-xl border border-border shadow-2xl flex flex-col bg-background text-foreground overflow-hidden sm:!inset-y-0 sm:!right-0 sm:!left-auto sm:!h-full sm:!w-1/4 sm:!min-w-[320px] sm:!max-w-none sm:!rounded-none sm:!border-0 sm:!border-l sm:!border-border"
      >
        <SheetHeader
          className="px-5 pt-5 pb-3 border-b border-border"
        >
          <SheetTitle
            className="text-base font-semibold flex items-center gap-2 text-foreground"
          >
            Map Legend
          </SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground">
            Toggle bus routes visible on the map
          </SheetDescription>
        </SheetHeader>

        <RouteLegendView
          routes={routes}
          loading={loading}
          visibleRouteIds={visibleRouteIds}
          onToggleRoute={onToggleRoute}
        />
      </SheetContent>
    </Sheet>
  );
}
