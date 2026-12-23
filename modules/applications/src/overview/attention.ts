import { plural } from '@oakestra/ui';
import type { Application, Service } from '@oakestra/api';

import {
  compareTones,
  describeStatus,
  serviceAttention,
  serviceState,
  type ServiceAttention,
  type StatusDescription,
} from '../services/status';

export interface AttentionItem {
  key: string;
  applicationId: string;
  applicationName: string;
  service: Service;
  /** What the badge shows: the state of the service or of its first failed instance. */
  state: StatusDescription;
  /** The raw status behind it (undefined = not deployed). */
  status: string | undefined;
  /** Short explanation next to the service name. */
  note: string;
}

function attentionNote(attention: ServiceAttention, service: Service): string {
  if (attention.kind === 'undeployed') return 'Deploy an instance to start it';
  if (attention.kind === 'instances') {
    return `${attention.failing} of ${plural(service.instance_list.length, 'instance')} failing`;
  }
  const own = serviceState(service);
  return own.hint || own.label;
}

/**
 * Services that need a person: the scheduler gave up on them, they or one of their instances
 * failed, or nobody deployed them yet. Ordered worst first, undeployed last. A service that is
 * merely being scheduled is not listed, it resolves on its own.
 */
export function attentionItems(
  entries: readonly { application: Application; services: readonly Service[] }[],
): AttentionItem[] {
  const items: AttentionItem[] = [];
  for (const { application, services } of entries) {
    for (const service of services) {
      const attention = serviceAttention(service);
      if (!attention) continue;
      items.push({
        key: service._id,
        applicationId: application._id,
        applicationName: application.application_name,
        service,
        state:
          attention.kind === 'instances'
            ? describeStatus(attention.status, attention.detail)
            : serviceState(service),
        status: attention.status,
        note: attentionNote(attention, service),
      });
    }
  }
  // Array.sort is stable, so the backend's order is kept within a severity.
  return items.sort((a, b) => compareTones(a.state.tone, b.state.tone));
}
