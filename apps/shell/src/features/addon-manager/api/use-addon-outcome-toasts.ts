import type { InstalledAddonStatus, InstalledAddon } from '@oakestra/api';
import { toast } from '@oakestra/ui';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';

import { installedAddonLink } from '../paths';
import { lastStatus, useAddonOperationStore } from './operations';

export type AddonOutcome = 'active' | 'partially_active' | 'failed' | 'disabled';

/**
 * The outcome to announce for a status change, if any. A change from `active` can have one too,
 * because the addons monitor only notices a crashed container 30-90s after the install looked
 * successful.
 */
export function addonOutcome(
  before: InstalledAddonStatus | undefined,
  after: InstalledAddonStatus,
): AddonOutcome | null {
  if (before === 'disabling') return after === 'disabled' ? after : null;
  if (before !== 'installing' && before !== 'active') return null;
  if (after === 'failed' || after === 'partially_active') return after;
  return before === 'installing' && after === 'active' ? 'active' : null;
}

/**
 * Announces how an install or a disable ended. The first list seen is only remembered, so opening
 * the page never replays old outcomes; for an operation this user started, its own record says what
 * was last announced. `updatedAt` is when the list was read. It is a dependency because operations
 * also time out while the list stays the same.
 */
export function useAddonOutcomeToasts(
  installed: readonly InstalledAddon[] | undefined,
  updatedAt: number,
): void {
  const navigate = useNavigate();
  const operations = useAddonOperationStore();
  const previous = useRef<ReadonlyMap<string, InstalledAddonStatus>>(new Map());

  useEffect(() => {
    if (!installed) return;
    const before = new Map(previous.current);
    for (const operation of operations.snapshot()) {
      if (operation.kind !== 'review') before.set(operation.id, lastStatus(operation));
    }
    previous.current = new Map(installed.map((addon) => [addon._id, addon.status]));
    operations.observe(previous.current);

    for (const addon of installed) {
      const outcome = addonOutcome(before.get(addon._id), addon.status);
      if (!outcome) continue;
      const action = {
        label: 'View details',
        onClick: () => void navigate(installedAddonLink(addon._id)),
      };
      if (outcome === 'active') toast.success(`${addon.name} is active`, { action });
      else if (outcome === 'disabled') toast.success(`${addon.name} is disabled`, { action });
      else if (outcome === 'partially_active') {
        toast.warning(`${addon.name} is only partially active`, { action });
      } else toast.error(`${addon.name} failed`, { action });
    }
  }, [installed, updatedAt, operations, navigate]);
}
