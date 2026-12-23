import { Component, useEffect, useMemo, useRef, type ReactNode } from 'react';

import { focusRingClassName } from '../lib/recipes';
import { cn } from '../lib/utils';
import {
  Map,
  MapControls,
  MapGeoJSON,
  MapMarker,
  MarkerContent,
  MarkerTooltip,
  useMap,
  type MapGeoJSONData,
} from '@oakestra/ui/map';
import type { MapLocation } from './location-map-types';
import type { StatusTone } from './status-badge';

// MapLibre takes [lng, lat], unlike the lat/lng order used everywhere else in the shell.
const WORLD_CENTER: [number, number] = [0, 20];
const WORLD_ZOOM = 1;
const SINGLE_POINT_ZOOM = 6;
const KM_PER_DEGREE = 111.32;
const CIRCLE_STEPS = 64;
// MapLibre paint properties do not understand CSS variables, so the circle colors are literals at
// a lightness that reads on both the light and dark basemap, close to the tokens of the markers.
// Without a tone it is the Oakestra slate-teal (chart-1).
const CIRCLE_COLOR = '#46839d';
const CIRCLE_COLORS: Record<StatusTone, string> = {
  success: '#3f8f5f',
  warning: '#c98a1b',
  info: '#3b78c4',
  destructive: '#c4473d',
  neutral: '#8a94a0',
};
const MARKER_CLASS = 'bg-primary ring-primary/25';
const MARKER_CLASSES: Record<StatusTone, string> = {
  success: 'bg-success ring-success/25',
  warning: 'bg-warning ring-warning/25',
  info: 'bg-info ring-info/25',
  destructive: 'bg-destructive ring-destructive/25',
  neutral: 'bg-muted-foreground ring-muted-foreground/25',
};

// Equirectangular offsets: off by a few percent for large radii far from the equator, which is
// fine for a "roughly here" circle and avoids pulling in a geodesy library.
function circleDeltas(lat: number, radiusKm: number) {
  const latDelta = radiusKm / KM_PER_DEGREE;
  // Meridians converge towards the poles; clamp to keep the division finite.
  const lngDelta = radiusKm / (KM_PER_DEGREE * Math.max(Math.cos((lat * Math.PI) / 180), 0.01));
  return { latDelta, lngDelta };
}

function circlePolygon(lat: number, lng: number, radiusKm: number): MapGeoJSONData {
  const { latDelta, lngDelta } = circleDeltas(lat, radiusKm);
  const ring: [number, number][] = [];
  for (let step = 0; step <= CIRCLE_STEPS; step++) {
    const angle = (step / CIRCLE_STEPS) * 2 * Math.PI;
    ring.push([lng + lngDelta * Math.cos(angle), lat + latDelta * Math.sin(angle)]);
  }
  return { type: 'Polygon', coordinates: [ring] };
}

/** [[west, south], [east, north]] covering every point and circle. */
function boundsOf(locations: readonly MapLocation[]): [[number, number], [number, number]] {
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { lat, lng, radiusKm } of locations) {
    const { latDelta, lngDelta } = radiusKm
      ? circleDeltas(lat, radiusKm)
      : { latDelta: 0, lngDelta: 0 };
    west = Math.min(west, lng - lngDelta);
    east = Math.max(east, lng + lngDelta);
    south = Math.min(south, lat - latDelta);
    north = Math.max(north, lat + latDelta);
  }
  return [
    [west, Math.max(south, -85)],
    [east, Math.min(north, 85)],
  ];
}

function FitBounds({ locations }: { locations: readonly MapLocation[] }) {
  // Depends on the map instance only: `isLoaded` flips during a theme switch, and refitting then
  // would throw away whatever the user panned to.
  const { map } = useMap();
  // Callers rebuild `locations` on every poll. Refitting on that would reset the user's pan every
  // 30 s, so only a change in geometry refits.
  const geometry = locations
    .map(({ lat, lng, radiusKm }) => `${lat},${lng},${radiusKm ?? ''}`)
    .join('|');
  const latest = useRef(locations);
  // Must stay above the fit effect: effects run in order, and that one reads the ref.
  useEffect(() => {
    latest.current = locations;
  });

  useEffect(() => {
    if (!map) return;
    const locations = latest.current;
    const [first] = locations;
    if (!first) {
      map.jumpTo({ center: WORLD_CENTER, zoom: WORLD_ZOOM });
    } else if (locations.length === 1 && !first.radiusKm) {
      map.jumpTo({ center: [first.lng, first.lat], zoom: SINGLE_POINT_ZOOM });
    } else {
      map.fitBounds(boundsOf(locations), { padding: 32, maxZoom: 10, duration: 0 });
    }
  }, [map, geometry]);

  return null;
}

function LocationCircle({
  lat,
  lng,
  radiusKm,
  tone,
}: {
  lat: number;
  lng: number;
  radiusKm: number;
  tone?: StatusTone;
}) {
  const data = useMemo(() => circlePolygon(lat, lng, radiusKm), [lat, lng, radiusKm]);
  const color = tone ? CIRCLE_COLORS[tone] : CIRCLE_COLOR;
  // MapGeoJSON reapplies paint properties whenever these objects change identity.
  const fillPaint = useMemo(() => ({ 'fill-color': color, 'fill-opacity': 0.15 }), [color]);
  const linePaint = useMemo(() => ({ 'line-color': color, 'line-width': 1.5 }), [color]);
  return <MapGeoJSON data={data} fillPaint={fillPaint} linePaint={linePaint} />;
}

export interface MarkerLinkProps {
  href: string;
  label: string;
  className: string;
}

function DefaultMarkerLink({ href, label, className }: MarkerLinkProps) {
  return <a href={href} aria-label={label} className={className} />;
}

// MapLibre throws while rendering without WebGL2; a boundary keeps that local to the map.
class MapErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render(): ReactNode {
    return this.state.failed ? (
      <div className="bg-muted text-muted-foreground flex size-full items-center justify-center rounded-[inherit] p-4 text-center text-sm">
        The map cannot be shown in this browser (WebGL is unavailable).
      </div>
    ) : (
      this.props.children
    );
  }
}

function LocationMarker({
  lat,
  lng,
  label,
  tone,
  href,
  renderLink,
}: MapLocation & { renderLink: (props: MarkerLinkProps) => ReactNode }) {
  const dot = cn(
    'block size-4 rounded-full border-2 border-white shadow-md ring-4 dark:border-background',
    tone ? MARKER_CLASSES[tone] : MARKER_CLASS,
  );
  return (
    <MapMarker longitude={lng} latitude={lat}>
      <MarkerContent>
        {href ? (
          renderLink({
            href,
            label,
            className: cn(dot, focusRingClassName),
          })
        ) : (
          <span role="img" aria-label={label} className={dot} />
        )}
      </MarkerContent>
      <MarkerTooltip>{label}</MarkerTooltip>
    </MapMarker>
  );
}

export interface LocationMapImplProps {
  locations: readonly MapLocation[];
  className?: string;
  label?: string;
  /**
   * Renders the link of a marker with an `href`. Defaults to a plain anchor; pass the host's
   * router link (`<Link to={href} ...>`) to navigate without a page load.
   */
  renderLink?: (props: MarkerLinkProps) => ReactNode;
}

export default function LocationMapImpl({
  locations,
  className,
  label: mapLabel = 'Map of locations',
  renderLink = (props) => <DefaultMarkerLink {...props} />,
}: LocationMapImplProps) {
  const locationKey = (location: MapLocation) =>
    `${location.label}:${location.lat}:${location.lng}`;

  return (
    <div
      role="region"
      aria-label={mapLabel}
      // MapLibre controls carry their own z-indexes; a new stacking context keeps them below the
      // app's dialogs and popovers.
      className={`isolate ${className ?? 'h-72 w-full overflow-hidden rounded-lg border'}`}
    >
      <MapErrorBoundary>
        <Map center={WORLD_CENTER} zoom={WORLD_ZOOM} scrollZoom={false} className="size-full">
          {locations.map((location) =>
            location.radiusKm ? (
              <LocationCircle
                key={`circle:${locationKey(location)}`}
                lat={location.lat}
                lng={location.lng}
                radiusKm={location.radiusKm}
                tone={location.tone}
              />
            ) : null,
          )}
          {locations.map((location) => (
            <LocationMarker key={locationKey(location)} {...location} renderLink={renderLink} />
          ))}
          <MapControls />
          <FitBounds locations={locations} />
        </Map>
      </MapErrorBoundary>
    </div>
  );
}
