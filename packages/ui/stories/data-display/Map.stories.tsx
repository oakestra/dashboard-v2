import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { Button, StatusDot } from '../../src';
import { useChartColors } from '../../src/chart';
import {
  Map,
  MapArc,
  MapClusterLayer,
  MapControls,
  MapGeoJSON,
  MapMarker,
  MapPopup,
  MapRoute,
  MarkerContent,
  MarkerLabel,
  MarkerPopup,
  MarkerTooltip,
  RouteMarker,
  RouteProgress,
  useMap,
} from '../../src/map';

const clusters = [
  { name: 'edge-munich', lng: 11.576, lat: 48.137, nodes: 4, active: true },
  { name: 'edge-berlin', lng: 13.405, lat: 52.52, nodes: 2, active: true },
  { name: 'edge-zurich', lng: 8.541, lat: 47.376, nodes: 3, active: true },
  { name: 'edge-vienna', lng: 16.373, lat: 48.208, nodes: 1, active: false },
];

const munich = clusters[0]!;
const berlin = clusters[1]!;
const zurich = clusters[2]!;
const vienna = clusters[3]!;

// Hand-placed waypoints Zurich - Munich - Vienna - Berlin; the route only needs coordinates.
const route: [number, number][] = [
  [8.541, 47.376],
  [9.17, 47.66],
  [10.3, 47.9],
  [11.576, 48.137],
  [13.05, 48.4],
  [14.3, 48.3],
  [16.373, 48.208],
  [15.4, 49.9],
  [14.4, 51.1],
  [13.405, 52.52],
];

// Rough boxes around three regions, enough to show fill, outline and hover.
const regions: GeoJSON.FeatureCollection<GeoJSON.Polygon, { name: string }> = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { name: 'Alpine region' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [7.5, 46.5],
            [13.5, 46.5],
            [13.5, 48.5],
            [7.5, 48.5],
            [7.5, 46.5],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Northern region' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [10, 51],
            [15.5, 51],
            [15.5, 54],
            [10, 54],
            [10, 51],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Danube region' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [14, 47],
            [19, 47],
            [19, 49.5],
            [14, 49.5],
            [14, 47],
          ],
        ],
      },
    },
  ],
};

// A deterministic grid with a little wobble, so the clusters merge and split the same way on
// every render (Math.random would reshuffle them on each remount).
const edgeNodes: GeoJSON.FeatureCollection<GeoJSON.Point, { name: string }> = {
  type: 'FeatureCollection',
  features: Array.from({ length: 240 }, (_, index) => {
    const column = index % 20;
    const row = Math.floor(index / 20);
    const wobble = Math.sin(index * 12.9898) * 0.15;
    return {
      type: 'Feature',
      properties: { name: `node-${index + 1}` },
      geometry: {
        type: 'Point',
        coordinates: [6 + column * 0.55 + wobble, 45.5 + row * 0.5 - wobble],
      },
    };
  }),
};

const meta = {
  title: 'Data display/Map',
  component: Map,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'mapcn on MapLibre GL, imported from the `@oakestra/ui/map` subpath. Needs WebGL2 and loads CARTO basemap tiles from the internet; the basemap follows the `.dark` class (toolbar theme switch). The host registers the worker URL once with `setMapWorkerUrl()`, as `.storybook/preview.tsx` does.',
      },
    },
  },
  args: { center: [12, 49.5], zoom: 4.3 },
  argTypes: { children: { control: false } },
  decorators: [
    (Story) => (
      <div className="h-96 w-full overflow-hidden rounded-xl border">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Map>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Basemap: Story = {
  render: (args) => (
    <Map {...args}>
      <MapControls showZoom showCompass />
    </Map>
  ),
};

export const ClusterLocations: Story = {
  render: (args) => (
    <Map {...args}>
      {clusters.map((cluster) => (
        <MapMarker key={cluster.name} longitude={cluster.lng} latitude={cluster.lat}>
          <MarkerContent>
            <div
              className={
                cluster.active
                  ? 'size-4 rounded-full border-2 border-white bg-primary shadow-md'
                  : 'size-4 rounded-full border-2 border-white bg-muted-foreground shadow-md'
              }
            />
            <MarkerLabel position="bottom">{cluster.name}</MarkerLabel>
          </MarkerContent>
          <MarkerTooltip>
            <div className="flex items-center gap-2 rounded-md border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-md">
              <StatusDot tone={cluster.active ? 'success' : 'neutral'} />
              {cluster.nodes} {cluster.nodes === 1 ? 'node' : 'nodes'}
            </div>
          </MarkerTooltip>
        </MapMarker>
      ))}
      <MapControls />
    </Map>
  ),
};

export const Loading: Story = {
  args: { loading: true },
  render: (args) => <Map {...args} />,
};

export const MarkerWithPopup: Story = {
  render: (args) => (
    <Map {...args}>
      {clusters.map((cluster) => (
        <MapMarker key={cluster.name} longitude={cluster.lng} latitude={cluster.lat}>
          <MarkerContent>
            <div className="size-4 rounded-full border-2 border-white bg-primary shadow-md" />
          </MarkerContent>
          <MarkerPopup closeButton>
            <p className="text-sm font-medium">{cluster.name}</p>
            <p className="text-xs text-muted-foreground">
              {cluster.nodes} {cluster.nodes === 1 ? 'node' : 'nodes'}
            </p>
          </MarkerPopup>
        </MapMarker>
      ))}
    </Map>
  ),
};

export const StandalonePopup: Story = {
  render: function Render(args) {
    const [open, setOpen] = useState(true);
    return (
      <Map {...args}>
        {open ? (
          <MapPopup
            longitude={munich.lng}
            latitude={munich.lat}
            closeButton
            onClose={() => setOpen(false)}
          >
            <p className="text-sm font-medium">{munich.name}</p>
            <p className="text-xs text-muted-foreground">{munich.nodes} nodes reporting</p>
          </MapPopup>
        ) : null}
        <MapControls />
      </Map>
    );
  },
};

export const Regions: Story = {
  render: function Render(args) {
    const [hovered, setHovered] = useState<string | null>(null);
    return (
      <div className="relative h-full">
        <Map {...args}>
          <MapGeoJSON
            data={regions}
            promoteId="name"
            interactive
            fillHoverPaint={{ 'fill-opacity': 0.6 }}
            onHover={(event) => setHovered(event ? String(event.feature.properties?.name) : null)}
          />
        </Map>
        <p className="pointer-events-none absolute top-2 left-2 rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground">
          {hovered ?? 'Hover a region'}
        </p>
      </div>
    );
  },
};

export const RouteWithProgress: Story = {
  render: function Render(args) {
    const colors = useChartColors();
    const color = colors[0];
    return (
      <Map {...args}>
        <MapRoute coordinates={route} color={color} width={3} opacity={0.5} progress={0.4}>
          <RouteProgress width={4} opacity={1} />
          <RouteMarker at="start">
            <MarkerContent>
              <div className="size-3 rounded-full border-2 border-white bg-muted-foreground" />
              <MarkerLabel position="bottom">Zurich</MarkerLabel>
            </MarkerContent>
          </RouteMarker>
          <RouteMarker at="progress">
            <MarkerContent>
              <div className="size-4 rounded-full border-2 border-white bg-primary shadow-md" />
            </MarkerContent>
          </RouteMarker>
          <RouteMarker at="end">
            <MarkerContent>
              <div className="size-3 rounded-full border-2 border-white bg-muted-foreground" />
              <MarkerLabel position="top">Berlin</MarkerLabel>
            </MarkerContent>
          </RouteMarker>
        </MapRoute>
      </Map>
    );
  },
};

export const Arcs: Story = {
  render: function Render(args) {
    const colors = useChartColors();
    const arcs = [
      { id: 'zurich-munich', from: zurich, to: munich },
      { id: 'munich-vienna', from: munich, to: vienna },
      { id: 'munich-berlin', from: munich, to: berlin },
      { id: 'berlin-vienna', from: berlin, to: vienna },
    ].map(({ id, from, to }) => ({
      id,
      from: [from.lng, from.lat] as [number, number],
      to: [to.lng, to.lat] as [number, number],
    }));
    return (
      <Map {...args}>
        <MapArc
          data={arcs}
          paint={{ 'line-color': colors[1], 'line-width': 2 }}
          hoverPaint={{ 'line-width': 4 }}
        />
        {clusters.map((cluster) => (
          <MapMarker key={cluster.name} longitude={cluster.lng} latitude={cluster.lat}>
            <MarkerContent>
              <div className="size-3 rounded-full border-2 border-white bg-primary shadow-md" />
            </MarkerContent>
          </MapMarker>
        ))}
      </Map>
    );
  },
};

export const ClusteredPoints: Story = {
  args: { center: [9, 48], zoom: 4.5 },
  render: function Render(args) {
    const colors = useChartColors();
    const [first = '', second = first, third = second] = colors;
    return (
      <Map {...args}>
        <MapClusterLayer
          data={edgeNodes}
          clusterRadius={60}
          clusterColors={[first, second, third]}
          clusterThresholds={[20, 60]}
          pointColor={first}
        />
        <MapControls showZoom />
      </Map>
    );
  },
};

function FlyToButtons() {
  const { map } = useMap();
  return (
    <div className="absolute top-2 left-2 z-10 flex flex-wrap gap-1.5">
      {clusters.map((cluster) => (
        <Button
          key={cluster.name}
          size="sm"
          variant="outline"
          disabled={!map}
          onClick={() =>
            map?.flyTo({ center: [cluster.lng, cluster.lat], zoom: 8, duration: 1200 })
          }
        >
          {cluster.name}
        </Button>
      ))}
    </div>
  );
}

export const FlyToWithUseMap: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Any component rendered inside `Map` can call `useMap()` for the MapLibre instance (`map`, null until created) and `isLoaded`.',
      },
    },
  },
  render: (args) => (
    <Map {...args}>
      <FlyToButtons />
    </Map>
  ),
};
