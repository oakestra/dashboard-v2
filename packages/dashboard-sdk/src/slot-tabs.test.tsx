import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { createContext, useContext, type ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  ContributionHostContext,
  HostContext,
  type ContributionEntry,
  type ContributionHost,
  type ContributionSnapshot,
  type HostContextValue,
} from './context';
import { useContributedActions } from './contributions';
import type { Contributions, ExtensionPointId } from './extension-points';
import { createMemoryPreferenceStore } from './preferences';
import { SlotTabs, type SlotTabsComponents } from './slot-tabs';
import type { SlotSource } from './slot';
import type { OakestraApi } from './types';

/** A registry stand-in: what the shell's host does, without boundaries or roles. */
function createFakeHost(initial: { contributions: Contributions; loading?: boolean }) {
  let state = { loading: false, ...initial };
  const listeners = new Set<() => void>();
  const source: SlotSource = {
    kind: 'addon',
    id: 'flops',
    label: 'flops',
    remote: true,
    displayName: 'Flops',
    version: '1.2.0',
  };
  let snapshot: ContributionSnapshot;
  const build = () => {
    const { contributions, loading } = state;
    snapshot = {
      loading,
      select: <P extends ExtensionPointId>(point: P) =>
        ((contributions[point] ?? []) as readonly { id: string }[]).map(
          (item) =>
            ({
              item,
              source,
              key: `addon:flops:${item.id}`,
              addon: { addonId: 'flops', version: '1.2.0', basePath: '/addons/flops' },
            }) as unknown as ContributionEntry<P>,
        ),
    };
  };
  build();
  const host: ContributionHost = {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    Contribution: ({ entry, context }) => {
      const { component: Component } = entry.item as { component: (props: object) => ReactNode };
      return <section aria-label="boundary">{Component(context)}</section>;
    },
  };
  const set = (next: Partial<typeof state>) => {
    state = { ...state, ...next };
    build();
    act(() => listeners.forEach((listener) => listener()));
  };
  return { host, set };
}

const TabsValue = createContext<{ value: string; onChange: (value: string) => void } | null>(null);

// Just enough of a tab component set to see what SlotTabs asks for.
const components: SlotTabsComponents = {
  Tabs: ({ value, onValueChange, children }) => (
    <TabsValue.Provider value={{ value, onChange: onValueChange }}>{children}</TabsValue.Provider>
  ),
  TabsList: ({ children }) => <div role="tablist">{children}</div>,
  TabsTrigger: function Trigger({ value, children }) {
    const tabs = useContext(TabsValue)!;
    return (
      <button role="tab" aria-selected={tabs.value === value} onClick={() => tabs.onChange(value)}>
        {children}
      </button>
    );
  },
  TabsContent: function Content({ value, children }) {
    return useContext(TabsValue)!.value === value ? <div role="tabpanel">{children}</div> : null;
  },
  SourceTag: ({ name, version }) => (
    <span data-testid="source-tag">
      {name} v{version}
    </span>
  ),
};

const OWN = [
  { id: 'overview', label: 'Overview', content: <p>overview panel</p> },
  { id: 'logs', label: 'Logs', content: <p>logs panel</p> },
];

const roundsTab = {
  'service.detail.tabs': [
    {
      id: 'rounds',
      label: 'Rounds',
      component: ({ serviceId }: { serviceId: string }) => <p>rounds of {serviceId}</p>,
    },
  ],
} satisfies Contributions;

function LocationProbe() {
  return <output data-testid="location">{useLocation().search}</output>;
}
const currentSearch = () => screen.getByTestId('location').textContent ?? '';

function renderTabs(
  entry: string,
  host: ContributionHost | null,
  tabs: typeof OWN = OWN,
  extra: { tabParams?: string[] } = {},
) {
  const ui = (
    <SlotTabs
      point="service.detail.tabs"
      context={CONTEXT}
      tabs={tabs}
      components={components}
      {...extra}
    />
  );
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <ContributionHostContext.Provider value={host}>{ui}</ContributionHostContext.Provider>
      <LocationProbe />
    </MemoryRouter>,
  );
}
const CONTEXT = { applicationId: 'a1', serviceId: 's1' };

const tabParam = () => new URLSearchParams(currentSearch()).get('tab');
const selected = () => screen.getByRole('tab', { selected: true }).textContent;

describe('SlotTabs', () => {
  afterEach(cleanup);

  it('renders only the page tabs outside a shell, and drops an unknown tab from the URL', () => {
    renderTabs('/x?tab=flops:rounds', null);
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Overview', 'Logs']);
    expect(selected()).toBe('Overview');
    expect(currentSearch()).toBe('');
  });

  it('adds contributed tabs after the page tabs, marked with their source', () => {
    const { host } = createFakeHost({ contributions: roundsTab });
    renderTabs('/x', host);
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Overview',
      'Logs',
      'RoundsFlops v1.2.0',
    ]);
    fireEvent.click(screen.getByRole('tab', { name: /Rounds/ }));
    expect(tabParam()).toBe('flops:rounds');
    expect(screen.getByRole('region', { name: 'boundary' }).textContent).toBe('rounds of s1');
  });

  it('keeps the first tab out of the URL and clears the tab params on a switch', () => {
    renderTabs('/x?tab=logs&node=n1&q=keep', null, OWN, { tabParams: ['node'] });
    expect(selected()).toBe('Logs');
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }));
    expect(currentSearch()).toBe('?q=keep');
  });

  it('leaves a link to an addon tab alone while addons load, and opens it when it arrives', () => {
    const { host, set } = createFakeHost({ contributions: {}, loading: true });
    renderTabs('/x?tab=flops:rounds', host);
    expect(selected()).toBe('Overview');
    expect(tabParam()).toBe('flops:rounds');

    set({ contributions: roundsTab, loading: false });
    expect(selected()).toMatch(/^Rounds/);
    expect(tabParam()).toBe('flops:rounds');
  });

  it('falls back to the first tab when the selected addon tab disappears', () => {
    const { host, set } = createFakeHost({ contributions: roundsTab });
    renderTabs('/x?tab=flops:rounds', host);
    expect(selected()).toMatch(/^Rounds/);

    set({ contributions: {}, loading: true });
    expect(selected()).toBe('Overview');
    // Still loading: the addon may come back, e.g. a new version replacing the old one.
    expect(tabParam()).toBe('flops:rounds');

    set({ loading: false });
    expect(currentSearch()).toBe('');
  });

  it('shows no tab list for a single tab', () => {
    renderTabs('/x', null, [OWN[0]!]);
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByText('overview panel')).toBeTruthy();
  });
});

describe('useContributedActions', () => {
  const run = vi.fn();
  const failing = vi.fn(() => Promise.reject(new Error('kaputt')));
  const notifyError = vi.fn();

  const hostValue = {
    sdkVersion: '0.0.0',
    user: { username: 'alice', roles: [], organization: null },
    api: {} as OakestraApi,
    addonBackendFetch: () => Promise.reject(new Error('unused')),
    notify: { success: vi.fn(), info: vi.fn(), warning: vi.fn(), error: notifyError },
    isFeatureEnabled: () => true,
    featurePath: () => undefined,
    links: {},
    preferences: createMemoryPreferenceStore(),
  } satisfies HostContextValue;

  function renderActions(contributions: Contributions) {
    const { host } = createFakeHost({ contributions });
    const queryClient = new QueryClient();
    return renderHook(
      () => ({
        actions: useContributedActions('application.detail.actions', { applicationId: 'a1' }),
        location: useLocation(),
      }),
      {
        wrapper: ({ children }) => (
          <MemoryRouter initialEntries={['/applications/a1']}>
            <QueryClientProvider client={queryClient}>
              <HostContext.Provider value={hostValue}>
                <ContributionHostContext.Provider value={host}>
                  {children}
                </ContributionHostContext.Provider>
              </HostContext.Provider>
            </QueryClientProvider>
          </MemoryRouter>
        ),
      },
    );
  }

  it('opens the page of a path action', () => {
    const { result } = renderActions({
      'application.detail.actions': [{ id: 'jobs', label: 'Jobs', path: '/addons/flops/jobs' }],
    });
    expect(result.current.actions[0]).toMatchObject({
      label: 'Jobs',
      href: '/addons/flops/jobs',
      destructive: false,
    });
    act(() => result.current.actions[0]!.select());
    expect(result.current.location.pathname).toBe('/addons/flops/jobs');
  });

  it('runs with the entity, the command context and the contributor', async () => {
    const { result } = renderActions({
      'application.detail.actions': [{ id: 'run', label: 'Run', destructive: true, run }],
    });
    expect(result.current.actions[0]?.destructive).toBe(true);
    await act(async () => {
      result.current.actions[0]!.select();
      await Promise.resolve();
    });
    const [ctx] = run.mock.calls[0] as [
      Record<string, unknown> & { addon: { path: (...a: string[]) => string } },
    ];
    expect(ctx).toMatchObject({ applicationId: 'a1', user: hostValue.user, api: hostValue.api });
    expect(ctx.addon.path('x')).toBe('/addons/flops/x');
  });

  it('passes on why an action is disabled, and leaves it usable when the check itself fails', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { result } = renderActions({
      'application.detail.actions': [
        {
          id: 'busy',
          label: 'Busy',
          run,
          disabledReason: ({ applicationId }) => `${applicationId} is being deployed`,
        },
        { id: 'free', label: 'Free', run, disabledReason: () => undefined },
        {
          id: 'broken',
          label: 'Broken',
          run,
          disabledReason: () => {
            throw new Error('kaputt');
          },
        },
      ],
    });
    expect(result.current.actions.map((action) => action.disabledReason)).toEqual([
      'a1 is being deployed',
      undefined,
      undefined,
    ]);
    expect(error).toHaveBeenCalledOnce();
  });

  it('reports a failing run as an error notification', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { result } = renderActions({
      'application.detail.actions': [{ id: 'fail', label: 'Export', run: failing }],
    });
    await act(async () => {
      result.current.actions[0]!.select();
      await Promise.resolve();
    });
    expect(notifyError).toHaveBeenCalledWith('Export failed', { description: 'kaputt' });
  });

  it('is empty outside a shell', () => {
    const { result } = renderHook(
      () => useContributedActions('cluster.detail.actions', { clusterId: 'c1' }),
      {
        wrapper: ({ children }) => (
          <MemoryRouter>
            <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
          </MemoryRouter>
        ),
      },
    );
    expect(result.current).toEqual([]);
  });
});
