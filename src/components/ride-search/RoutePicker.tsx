import { useEffect, useRef, useState } from "react";
import type { LeafletMouseEvent, Map as LeafletMap, Marker, Polyline } from "leaflet";
import { Button } from "@/components/ui/button";
import { fieldLabelClass } from "@/components/ui/field-styles";
import { compassPoint } from "@/lib/recommendation/compass";
import { distanceKm, initialBearingDeg, type RoutePoint } from "@/lib/route/geometry";
import { cn } from "@/lib/utils";

export interface RoutePickerValue {
  start: RoutePoint | null;
  turnaround: RoutePoint | null;
}

interface RoutePickerProps {
  value: RoutePickerValue;
  onChange: (value: RoutePickerValue) => void;
  error?: string;
  /** Changes when a saved route should be framed. The same value does not move the map. */
  fitRequest?: number;
}

type LeafletLib = typeof import("leaflet");

interface Overlays {
  start: Marker | null;
  turnaround: Marker | null;
  line: Polyline | null;
}

/** Country-scale view of Poland. Frames the map only; never shown or sent as a route point. */
const POLAND_CENTER: [number, number] = [52.07, 19.48];
const POLAND_ZOOM = 6;
/** Closer zoom after "Use my location" so the rider can place points. */
const LOCATE_ZOOM = 13;
/** Saved-route fit. The cap keeps a 1 km leg wider than a street corner. */
const FIT_PADDING: [number, number] = [32, 32];
const FIT_MAX_ZOOM = 14;

const OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/** Hard stop for the location lookup, covering browsers that never time out a pending prompt. */
const LOCATION_DEADLINE_MS = 30_000;
const LOCATION_TIMEOUT_MS = 10_000;

const LOCATION_UNAVAILABLE_MESSAGE =
  "We couldn't get your location. Allow location access in your browser, or place the points on the map.";

/**
 * Leaflet paints marker fills on light map tiles. Start uses --primary and the
 * turnaround uses --primary-foreground so they stay distinct. The route line
 * stroke is --secondary (see .route-line in global.css).
 */
const MARKER_FILL = {
  Start: "var(--primary)",
  Turnaround: "var(--primary-foreground)",
} as const;

function toRoutePoint(latLng: { lat: number; lng: number }): RoutePoint {
  return { latitude: latLng.lat, longitude: latLng.lng };
}

function markerHtml(fill: string): string {
  return `<span style="display:block;width:100%;height:100%;border-radius:9999px;background:${fill};border:2px solid var(--foreground);box-shadow:0 1px 3px color-mix(in srgb, var(--background) 45%, transparent)"></span>`;
}

function clearOverlays(overlays: Overlays) {
  overlays.line?.remove();
  overlays.start?.remove();
  overlays.turnaround?.remove();
  overlays.line = null;
  overlays.start = null;
  overlays.turnaround = null;
}

function isMarkerClick(event: LeafletMouseEvent): boolean {
  const target = event.originalEvent.target;
  return target instanceof Element && target.closest(".leaflet-marker-icon") !== null;
}

function fitRoute(leaflet: LeafletLib, map: LeafletMap, value: RoutePickerValue) {
  if (!value.start || !value.turnaround) return;
  const bounds = leaflet.latLngBounds(
    [value.start.latitude, value.start.longitude],
    [value.turnaround.latitude, value.turnaround.longitude],
  );
  map.fitBounds(bounds, { padding: FIT_PADDING, maxZoom: FIT_MAX_ZOOM });
}

function routeStatusText(value: RoutePickerValue): string {
  if (value.start && value.turnaround) {
    const kilometres = distanceKm(value.start, value.turnaround);
    const heading = compassPoint(initialBearingDeg(value.start, value.turnaround));
    return `${kilometres.toFixed(1)} km one way, outbound heading ${heading}`;
  }
  if (value.start) return "Tap the map to set the turnaround.";
  return "Tap the map to set the start, then the turnaround.";
}

function drawRoute(
  leaflet: LeafletLib,
  map: LeafletMap,
  value: RoutePickerValue,
  overlays: Overlays,
  emit: (next: RoutePickerValue) => void,
) {
  clearOverlays(overlays);

  if (value.start && value.turnaround) {
    overlays.line = leaflet
      .polyline(
        [
          [value.start.latitude, value.start.longitude],
          [value.turnaround.latitude, value.turnaround.longitude],
        ],
        {
          className: "route-line",
          color: "var(--secondary)",
          weight: 4,
          opacity: 0.9,
          dashArray: "8 8",
          interactive: false,
        },
      )
      .addTo(map);
  }

  if (value.start) {
    overlays.start = addMarker(leaflet, map, value.start, "Start", overlays, value, emit);
  }
  if (value.turnaround) {
    overlays.turnaround = addMarker(leaflet, map, value.turnaround, "Turnaround", overlays, value, emit);
  }
}

function addMarker(
  leaflet: LeafletLib,
  map: LeafletMap,
  point: RoutePoint,
  label: "Start" | "Turnaround",
  overlays: Overlays,
  value: RoutePickerValue,
  emit: (next: RoutePickerValue) => void,
): Marker {
  const marker = leaflet
    .marker([point.latitude, point.longitude], {
      icon: leaflet.divIcon({
        className: "",
        html: markerHtml(MARKER_FILL[label]),
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      }),
      draggable: true,
      keyboard: true,
      title: label,
      alt: label,
      zIndexOffset: label === "Turnaround" ? 100 : 0,
    })
    .addTo(map);

  marker.getElement()?.setAttribute("aria-label", label);

  const moved = (next: RoutePoint): RoutePickerValue =>
    label === "Start" ? { start: next, turnaround: value.turnaround } : { start: value.start, turnaround: next };

  marker.on("drag", () => {
    const next = moved(toRoutePoint(marker.getLatLng()));
    if (next.start && next.turnaround && overlays.line) {
      overlays.line.setLatLngs([
        [next.start.latitude, next.start.longitude],
        [next.turnaround.latitude, next.turnaround.longitude],
      ]);
    }
  });
  marker.on("dragend", () => {
    emit(moved(toRoutePoint(marker.getLatLng())));
  });
  return marker;
}

/**
 * Start and turnaround picker. Leaflet and its CSS load only after mount, so the server
 * runtime never evaluates them. Markers use divIcon and need no image assets.
 */
export function RoutePicker({ value, onChange, error, fitRequest }: RoutePickerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<LeafletLib | null>(null);
  const overlaysRef = useRef<Overlays>({ start: null, turnaround: null, line: null });
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const aliveRef = useRef(true);
  const locateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingCenterRef = useRef<[number, number] | null>(null);
  const pendingFitRef = useRef<number | null>(null);
  const appliedFitRef = useRef<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [locateMessage, setLocateMessage] = useState<string | null>(null);

  useEffect(() => {
    valueRef.current = value;
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    if (fitRequest === undefined || appliedFitRef.current === fitRequest) return;
    const current = valueRef.current;
    // An empty route is not a fit. Mark it consumed so a later point placement does not move the map.
    if (!current.start || !current.turnaround) {
      pendingFitRef.current = null;
      appliedFitRef.current = fitRequest;
      return;
    }
    const map = mapRef.current;
    const leaflet = leafletRef.current;
    if (!map || !leaflet) {
      pendingFitRef.current = fitRequest;
      return;
    }
    pendingFitRef.current = null;
    appliedFitRef.current = fitRequest;
    fitRoute(leaflet, map, current);
  }, [fitRequest]);

  useEffect(() => {
    const map = mapRef.current;
    const leaflet = leafletRef.current;
    if (!map || !leaflet) return;
    const overlays = overlaysRef.current;
    drawRoute(leaflet, map, value, overlays, (next) => {
      onChangeRef.current(next);
    });
    return () => {
      clearOverlays(overlays);
    };
  }, [value]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const lifetime = { cancelled: false };
    const overlays = overlaysRef.current;
    let map: LeafletMap | null = null;
    aliveRef.current = true;

    void (async () => {
      try {
        const [leaflet] = await Promise.all([import("leaflet"), import("leaflet/dist/leaflet.css")]);
        if (lifetime.cancelled) return;

        const created = leaflet.map(container).setView(POLAND_CENTER, POLAND_ZOOM);
        leaflet.tileLayer(OSM_TILES, { attribution: OSM_ATTRIBUTION, maxZoom: 19 }).addTo(created);
        created.on("click", (event) => {
          if (isMarkerClick(event)) return;
          const current = valueRef.current;
          const point = toRoutePoint(event.latlng);
          if (!current.start) {
            onChangeRef.current({ start: point, turnaround: current.turnaround });
            return;
          }
          if (!current.turnaround) {
            onChangeRef.current({ start: current.start, turnaround: point });
          }
        });

        map = created;
        mapRef.current = created;
        leafletRef.current = leaflet;
        const pendingCenter = pendingCenterRef.current;
        if (pendingCenter) {
          pendingCenterRef.current = null;
          created.setView(pendingCenter, LOCATE_ZOOM);
        }
        drawRoute(leaflet, created, valueRef.current, overlaysRef.current, (next) => {
          onChangeRef.current(next);
        });
        const pendingFit = pendingFitRef.current;
        if (pendingFit !== null && appliedFitRef.current !== pendingFit) {
          pendingFitRef.current = null;
          appliedFitRef.current = pendingFit;
          fitRoute(leaflet, created, valueRef.current);
        }
      } catch {
        // Leave the empty frame in place; the form stays usable without the map.
      }
    })();

    return () => {
      lifetime.cancelled = true;
      aliveRef.current = false;
      if (locateTimerRef.current !== null) {
        clearTimeout(locateTimerRef.current);
        locateTimerRef.current = null;
      }
      clearOverlays(overlays);
      map?.remove();
      mapRef.current = null;
      leafletRef.current = null;
    };
  }, []);

  function handleUseMyLocation() {
    setLocateMessage(null);
    if (!("geolocation" in navigator)) {
      setLocateMessage(LOCATION_UNAVAILABLE_MESSAGE);
      return;
    }

    setLocating(true);
    let settled = false;
    const finish = (message: string | null) => {
      if (settled) return;
      settled = true;
      if (locateTimerRef.current !== null) {
        clearTimeout(locateTimerRef.current);
        locateTimerRef.current = null;
      }
      if (!aliveRef.current) return;
      setLocating(false);
      setLocateMessage(message);
    };

    locateTimerRef.current = setTimeout(() => {
      finish(LOCATION_UNAVAILABLE_MESSAGE);
    }, LOCATION_DEADLINE_MS);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (settled) return;
        settled = true;
        if (locateTimerRef.current !== null) {
          clearTimeout(locateTimerRef.current);
          locateTimerRef.current = null;
        }
        if (!aliveRef.current) return;
        const center: [number, number] = [position.coords.latitude, position.coords.longitude];
        const map = mapRef.current;
        if (map) map.setView(center, Math.max(map.getZoom(), LOCATE_ZOOM));
        else pendingCenterRef.current = center;
        setLocating(false);
        setLocateMessage(null);
      },
      () => {
        finish(LOCATION_UNAVAILABLE_MESSAGE);
      },
      { enableHighAccuracy: false, timeout: LOCATION_TIMEOUT_MS, maximumAge: 0 },
    );
  }

  function handleClearRoute() {
    onChange({ start: null, turnaround: null });
  }

  const routeMissing = !value.start && !value.turnaround;

  return (
    <div className="min-w-0">
      <p id="route-label" className={fieldLabelClass}>
        Route
      </p>
      <div
        aria-labelledby="route-label"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "route-error" : undefined}
        className={cn(
          "bg-muted relative isolate h-72 w-full overflow-hidden rounded-lg border sm:h-96 lg:h-112 [&>div]:h-full [&>div]:w-full",
          error ? "border-destructive" : "border-input",
        )}
      >
        {/* Leaflet adds its own classes here. This node has no className so a re-render cannot strip them. */}
        <div ref={containerRef} />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={handleUseMyLocation}
          disabled={locating}
          aria-busy={locating || undefined}
          aria-describedby={locateMessage ? "route-locate-error" : undefined}
        >
          Use my location
        </Button>
        <Button type="button" variant="outline" onClick={handleClearRoute} disabled={routeMissing}>
          Clear route
        </Button>
      </div>
      <p aria-live="polite" className="text-muted-foreground mt-1 text-xs break-words">
        {routeStatusText(value)}
      </p>
      {locateMessage && (
        <p id="route-locate-error" role="alert" className="text-destructive mt-1 text-xs break-words">
          {locateMessage}
        </p>
      )}
      {error && (
        <p id="route-error" className="text-destructive mt-1 text-xs break-words">
          {error}
        </p>
      )}
    </div>
  );
}
