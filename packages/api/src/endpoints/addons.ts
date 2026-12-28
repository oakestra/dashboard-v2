import type { z } from 'zod';

import { ApiError } from '../errors.ts';
import type { JsonClient } from '../json-client.ts';
import {
  installedAddonSchema,
  marketplaceAddonSchema,
  registerAddonInputSchema,
  type AddonStatus,
  type InstalledAddon,
  type MarketplaceAddon,
  type RegisterAddonInput,
} from '../models/addon.ts';
import { lenientArray } from '../models/common.ts';
import type { RequestOptions } from './request.ts';

const installedList = lenientArray(installedAddonSchema, 'installed addons');
const marketplaceList = lenientArray(marketplaceAddonSchema, 'marketplace addons');

/**
 * Outcome of `remove`. The backend answers `DELETE` by state: an addon that is not `disabled` yet
 * only moves to `disabling` (200 with the addon); a `disabled` one is deleted (204, no body).
 * Removing an addon completely therefore takes two calls with a wait in between.
 */
export type RemoveAddonResult = { kind: 'disabling'; addon: InstalledAddon } | { kind: 'removed' };

export interface AddonsManagerEndpoints {
  /** Installed addons, optionally only those in one status. */
  list(options?: RequestOptions & { status?: AddonStatus }): Promise<InstalledAddon[]>;
  get(id: string, options?: RequestOptions): Promise<InstalledAddon>;
  /** Installs a marketplace definition. Resolves with the addon in `installing`; 400 if installed. */
  install(marketplaceId: string, options?: RequestOptions): Promise<InstalledAddon>;
  /** Raw status change. Prefer `remove` to disable. */
  setStatus(id: string, status: AddonStatus, options?: RequestOptions): Promise<InstalledAddon>;
  remove(id: string, options?: RequestOptions): Promise<RemoveAddonResult>;
}

export interface MarketplaceEndpoints {
  /** Approved definitions, optionally filtered by exact name. */
  list(options?: RequestOptions & { name?: string }): Promise<MarketplaceAddon[]>;
  get(id: string, options?: RequestOptions): Promise<MarketplaceAddon>;
  /** Validates the input with `registerAddonInputSchema` first; a failure is an ApiError (422). */
  register(input: RegisterAddonInput, options?: RequestOptions): Promise<MarketplaceAddon>;
  remove(id: string, options?: RequestOptions): Promise<void>;
}

const segment = (id: string) => encodeURIComponent(id);

/** Endpoints of the addons-manager (`/api/v1/addons`, proxied as `addonsManagerUrl`). */
export function createAddonsManagerApi(client: JsonClient): AddonsManagerEndpoints {
  const schema = installedAddonSchema;
  return {
    list({ status, signal } = {}) {
      return client.get('/', { schema: installedList, query: { status }, signal });
    },
    get(id, { signal } = {}) {
      return client.get(`/${segment(id)}`, { schema, signal });
    },
    install(marketplaceId, { signal } = {}) {
      return client.post('/', { schema, body: { marketplace_id: marketplaceId }, signal });
    },
    setStatus(id, status, { signal } = {}) {
      return client.patch(`/${segment(id)}`, { schema, body: { status }, signal });
    },
    async remove(id, { signal } = {}) {
      const { status, body } = await client.send('DELETE', `/${segment(id)}`, { schema, signal });
      return status === 204 ? { kind: 'removed' } : { kind: 'disabling', addon: body };
    },
  };
}

function fieldErrorsFromIssues(issues: readonly z.core.$ZodIssue[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of issues) (out[issue.path.join('.')] ??= []).push(issue.message);
  return out;
}

/** Endpoints of the marketplace-manager (`/api/v1/marketplace/addons`, `marketplaceUrl`). */
export function createMarketplaceApi(client: JsonClient): MarketplaceEndpoints {
  const schema = marketplaceAddonSchema;
  return {
    list({ name, signal } = {}) {
      return client.get('/', { schema: marketplaceList, query: { name }, signal });
    },
    get(id, { signal } = {}) {
      return client.get(`/${segment(id)}`, { schema, signal });
    },
    async register(input, { signal } = {}) {
      const checked = registerAddonInputSchema.safeParse(input);
      if (!checked.success) {
        const { issues } = checked.error;
        throw new ApiError(issues[0]?.message ?? 'The addon definition is invalid.', {
          kind: 'http',
          status: 422,
          method: 'POST',
          path: '/',
          body: issues,
          service: client.service,
          fieldErrors: fieldErrorsFromIssues(issues),
          cause: checked.error,
        });
      }
      return client.post('/', { schema, body: checked.data, signal });
    },
    async remove(id, { signal } = {}) {
      await client.delete(`/${segment(id)}`, { signal });
    },
  };
}
