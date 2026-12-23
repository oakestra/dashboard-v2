import type { Meta, StoryObj } from '@storybook/react-vite';
import { BoxIcon, ServerIcon } from 'lucide-react';

import {
  Button,
  captionClassName,
  cn,
  focusRingClassName,
  focusRingInsetClassName,
  overlayTitleClassName,
  rowHoverClassName,
  sectionTitleClassName,
  StatusBadge,
  stretchedLinkClassName,
  textLinkClassName,
} from '../../src';

const CLUSTERS = [
  { name: 'munich-1', location: 'Munich, DE' },
  { name: 'berlin-2', location: 'Berlin, DE' },
  { name: 'paris-3', location: 'Paris, FR' },
];

const meta = {
  title: 'Foundations/Recipes',
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'Class strings exported from the root, for things you build yourself, so they look like the rest. Compose them with `cn()`. Components such as `Button`, `PageSection` and `Dialog` already apply them. In an addon they go in unprefixed, like any class of `@oakestra/ui`.',
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/** The keyboard focus ring of anything that is not a bordered input: buttons, links, tabs, rows, tiles. Press Tab to see it. */
export const FocusRing: Story = {
  render: () => (
    <div className="flex flex-wrap gap-4">
      {CLUSTERS.map((cluster) => (
        <a
          key={cluster.name}
          href={`#${cluster.name}`}
          className={cn(
            'flex w-44 items-center gap-3 rounded-lg border p-3 text-sm',
            focusRingClassName,
          )}
        >
          <ServerIcon aria-hidden className="size-4 text-muted-foreground" />
          {cluster.name}
        </a>
      ))}
    </div>
  ),
};

/** The same ring drawn inside the element, for rows and tiles in a container that clips. Press Tab to see it. */
export const FocusRingInset: Story = {
  render: () => (
    <ul className="max-w-sm divide-y overflow-hidden rounded-lg border">
      {CLUSTERS.map((cluster) => (
        <li key={cluster.name}>
          <a
            href={`#${cluster.name}`}
            className={cn('block px-4 py-3 text-sm', focusRingInsetClassName, rowHoverClassName)}
          >
            {cluster.name}
          </a>
        </li>
      ))}
    </ul>
  ),
};

/** The hover tint of a row or tile that can be clicked. One tint everywhere, so lists read alike. */
export const RowHover: Story = {
  render: () => (
    <ul className="max-w-sm divide-y rounded-lg border">
      {CLUSTERS.map((cluster) => (
        <li key={cluster.name}>
          <button
            type="button"
            className={cn(
              'flex w-full items-center justify-between px-4 py-3 text-left text-sm',
              rowHoverClassName,
              focusRingInsetClassName,
            )}
          >
            <span>{cluster.name}</span>
            <span className="text-muted-foreground">{cluster.location}</span>
          </button>
        </li>
      ))}
    </ul>
  ),
};

/** The title of a section, card or panel you draw yourself (16px semibold, what `PageSection` and `SectionCard` render). */
export const SectionTitle: Story = {
  render: () => (
    <div className="max-w-sm rounded-lg border p-5 shadow-xs">
      <h2 className={sectionTitleClassName}>Placement</h2>
      <p className="mt-1 text-sm text-muted-foreground">Where the services run.</p>
    </div>
  ),
};

/** The title of a dialog or sheet you lay out yourself. */
export const OverlayTitle: Story = {
  render: () => (
    <div className="max-w-md rounded-xl border bg-popover p-6 shadow-lg">
      <h2 className={overlayTitleClassName}>Add service</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        The service is deployed to the cluster the scheduler picks.
      </p>
    </div>
  ),
};

/** A link that stands on its own. One inside a sentence is underlined all the time. */
export const TextLink: Story = {
  render: () => (
    <a href="#cluster" className={cn('text-sm', textLinkClassName)}>
      edge-munich
    </a>
  ),
};

/** A short muted note under a section or figure. */
export const Caption: Story = {
  render: () => (
    <figure className="max-w-sm space-y-2">
      <div className="flex h-24 items-end gap-1 rounded-lg border p-3">
        {[40, 65, 30, 80, 55, 70].map((value, index) => (
          <div
            key={index}
            className="flex-1 rounded-sm bg-chart-1"
            style={{ height: `${value}%` }}
          />
        ))}
      </div>
      <figcaption className={captionClassName}>CPU usage of the last six hours.</figcaption>
    </figure>
  ),
};

/**
 * The main link of a row or card covers the whole item, so it opens on click with plain link
 * semantics. The item needs `relative`, other controls in it `relative z-10`.
 */
export const StretchedLink: Story = {
  render: () => (
    <ul className="max-w-md divide-y rounded-lg border">
      {['video-analytics', 'sensor-ingest'].map((name) => (
        <li
          key={name}
          className={cn('relative flex items-center gap-3 px-4 py-3', rowHoverClassName)}
        >
          <BoxIcon aria-hidden className="size-4 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <a href={`#${name}`} className={cn('text-sm font-medium', stretchedLinkClassName)}>
              {name}
            </a>
            <p className={captionClassName}>3 services</p>
          </div>
          <StatusBadge tone="success">Running</StatusBadge>
          <Button variant="outline" size="sm" className="relative z-10">
            Restart
          </Button>
        </li>
      ))}
    </ul>
  ),
};
