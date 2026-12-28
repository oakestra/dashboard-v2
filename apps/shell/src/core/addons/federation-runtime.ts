import { loadRemote, registerRemotes } from '@module-federation/runtime';

/** The two Module Federation calls the loader needs, behind an interface so tests can fake them. */
export interface AddonModuleRuntime {
  register(name: string, entry: string): void;
  load(name: string): Promise<unknown>;
}

export const federationRuntime: AddonModuleRuntime = {
  register(name, entry) {
    // Registered under the listed name, because the container name in the manifest may differ
    // (`local--flops` for a build of `flops`).
    //
    // `force` drops the manifest the runtime cached for this name, so a retry or another version
    // starts from the current one. It cannot drop code: the browser keeps every module it ran
    // under its URL, which is why the loader tracks the entry file (see AddonManifest.codeUrl).
    registerRemotes([{ name, entry }], { force: true });
  },
  async load(name) {
    const module = await loadRemote<unknown>(`${name}/addon`);
    if (module === null || module === undefined) {
      throw new Error(`loadRemote("${name}/addon") returned nothing`);
    }
    return module;
  },
};
