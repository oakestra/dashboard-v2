import { describe, expectTypeOf, it } from 'vitest';

import { defineAddon } from './define-addon';
import type {
  CommandAction,
  CommandContext,
  DetailAction,
  DetailActionPointId,
  ExtensionPointId,
  RenderablePointId,
  SlotContext,
  TabPointId,
} from './extension-points';

describe('extension point types', () => {
  it('treats every point except nav items, commands and detail actions as renderable', () => {
    expectTypeOf<RenderablePointId>().toEqualTypeOf<
      Exclude<
        ExtensionPointId,
        'nav.items' | 'command.actions' | 'command.sources' | DetailActionPointId
      >
    >();
    expectTypeOf<TabPointId>().toEqualTypeOf<'application.detail.tabs' | 'service.detail.tabs'>();
  });

  it('derives the slot context from the point', () => {
    expectTypeOf<SlotContext<'service.detail.tabs'>>().toEqualTypeOf<{
      applicationId: string;
      serviceId: string;
    }>();
    expectTypeOf<SlotContext<'cluster.widgets'>>().toEqualTypeOf<{ clusterId: string }>();
  });

  it('type-checks contributed components against their point context', () => {
    defineAddon({
      contributions: {
        'cluster.widgets': [
          { id: 'ok', title: 'OK', component: ({ clusterId }: { clusterId: string }) => clusterId },
        ],
        'service.detail.tabs': [
          {
            id: 'wrong',
            label: 'Wrong',
            // @ts-expect-error a service tab does not receive a clusterId
            component: ({ clusterId }: { clusterId: string }) => clusterId,
          },
        ],
      },
    });
  });

  it('gives run and search the command context', () => {
    defineAddon({
      contributions: {
        'command.actions': [
          { id: 'open', label: 'Open', path: 'jobs' },
          {
            id: 'run',
            label: 'Run',
            run: (ctx) => {
              expectTypeOf(ctx).toEqualTypeOf<CommandContext>();
            },
          },
        ],
        'command.sources': [{ id: 'none', label: 'None', search: () => Promise.resolve([]) }],
      },
    });
  });

  it('accepts a path or run on a command, never both or neither', () => {
    const run = () => undefined;
    // @ts-expect-error an action opens a page or runs a function
    const both: CommandAction = { id: 'both', label: 'Both', path: 'jobs', run };
    // @ts-expect-error an action has to do something
    const neither: CommandAction = { id: 'neither', label: 'Neither' };
    void [both, neither];
  });

  it('gives a detail action the entity of its page', () => {
    defineAddon({
      contributions: {
        'service.detail.actions': [
          { id: 'open', label: 'Open', path: 'jobs' },
          {
            id: 'run',
            label: 'Run',
            destructive: true,
            visible: (context, user) => context.applicationId !== '' && user !== null,
            disabledReason: ({ serviceId }) => (serviceId ? undefined : 'Not deployed'),
            run: (ctx) => {
              expectTypeOf(ctx.serviceId).toEqualTypeOf<string>();
              expectTypeOf(ctx.navigate).toEqualTypeOf<CommandContext['navigate']>();
            },
          },
        ],
        'cluster.detail.actions': [
          {
            id: 'wrong',
            label: 'Wrong',
            run: (ctx) => {
              // @ts-expect-error a cluster action does not receive an applicationId
              void ctx.applicationId;
            },
          },
        ],
      },
    });
    const run = () => undefined;
    // @ts-expect-error an action opens a page or runs a function
    const both: DetailAction<object> = { id: 'both', label: 'Both', path: 'jobs', run };
    void both;
  });
});
