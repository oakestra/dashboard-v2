import semver from 'semver';
import { z } from 'zod';

import type { AddonFailureReason } from './addon-registry';

/** A load failure whose cause is known. Everything else that rejects a load is the addon's code. */
export class AddonLoadError extends Error {
  override name = 'AddonLoadError';
  readonly reason: AddonFailureReason;

  constructor(reason: AddonFailureReason, message: string, options?: ErrorOptions) {
    super(message, options);
    this.reason = reason;
  }
}

// The parts of a Module Federation manifest the shell or the federation runtime relies on.
const manifestSchema = z.object({
  metaData: z.object({
    remoteEntry: z.object({ name: z.string().min(1), path: z.string().default('') }),
  }),
  exposes: z.array(z.unknown()),
  shared: z.array(z.unknown()),
  // Written by oakestraAddon(). Builds from before it existed have none and still load.
  oakestra: z
    .object({
      contract: z.number().int(),
      sdk: z
        .string()
        .refine((range) => semver.validRange(range) !== null, 'not a valid semver range'),
    })
    .optional(),
});

export interface AddonManifest {
  /**
   * URL of the entry file the manifest names. The browser evaluates a module URL once per page
   * load, so an unchanged URL means the code cannot be loaded again. Only compared, never fetched.
   */
  codeUrl: string;
  /** What the build says about itself. Missing in builds made without `oakestraAddon()`. */
  build: { contract: number; sdk: string } | undefined;
}

export async function fetchAddonManifest(url: string, signal: AbortSignal): Promise<AddonManifest> {
  let response: Response;
  let text: string;
  try {
    // Revalidated: the manifest keeps its URL across builds, and a stale one names files that a
    // newer image no longer has.
    response = await fetch(url, { signal, cache: 'no-cache' });
    text = await response.text();
  } catch (error) {
    signal.throwIfAborted();
    throw new AddonLoadError('unreachable', `GET ${url} failed: ${String(error)}`, {
      cause: error,
    });
  }
  if (!response.ok) {
    throw new AddonLoadError('unreachable', `GET ${url} returned HTTP ${response.status}`);
  }
  return parseAddonManifest(text, url);
}

function parseAddonManifest(text: string, url: string): AddonManifest {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch (error) {
    throw new AddonLoadError('invalid', `${url} is not JSON`, { cause: error });
  }
  const result = manifestSchema.safeParse(body);
  if (!result.success) {
    throw new AddonLoadError(
      'invalid',
      `${url} is not a valid addon manifest: ${z.prettifyError(result.error)}`,
    );
  }
  const { path, name } = result.data.metaData.remoteEntry;
  return {
    codeUrl: new URL(path ? `${path.replace(/\/$/, '')}/${name}` : name, url).href,
    build: result.data.oakestra,
  };
}
