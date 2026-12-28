import type { ServiceCreateResult, SlaMicroservice } from '@oakestra/api';
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  plural,
} from '@oakestra/ui';

import { serviceKey, type ServiceIdentity } from '../model/schema';

export interface ImportedService {
  service: SlaMicroservice;
  /** Why the service cannot be created, or was not. */
  problem?: string;
}

/** What the dialog offers: the services of a file, or those left over after creating the rest. */
export interface ImportedServices {
  services: readonly ImportedService[];
  /** Set once the others exist. */
  created?: { count: number; total: number };
}

/** Marks services whose name is taken, in the application or by an earlier one of the file. */
export function importedServices(
  services: readonly SlaMicroservice[],
  existing: readonly ServiceIdentity[],
): ImportedServices {
  const taken = new Set(existing.map(serviceKey));
  return {
    services: services.map((service) => {
      const key = serviceKey(service);
      if (taken.has(key)) return { service, problem: 'A service with this name already exists' };
      taken.add(key);
      return { service };
    }),
  };
}

/** What is left after `sent` were created in part, each service with the backend's reason. */
export function leftOver(
  sent: readonly SlaMicroservice[],
  result: ServiceCreateResult,
): ImportedServices {
  return {
    // The response names the services without their namespace, in the order they were sent.
    services: result.failed_services.flatMap(({ service_name, message }) => {
      const service = sent.find(({ microservice_name }) => microservice_name === service_name);
      return service ? [{ service, problem: message ?? 'The backend gave no reason' }] : [];
    }),
    created: { count: result.deployed_services.length, total: sent.length },
  };
}

export function ImportedServicesDialog({
  imported,
  pending,
  onClose,
  onLoad,
  onCreate,
  onOpenApplication,
}: {
  imported: ImportedServices | null;
  pending: boolean;
  onClose: () => void;
  onLoad: (service: SlaMicroservice) => void;
  onCreate: (services: SlaMicroservice[]) => void;
  onOpenApplication: () => void;
}) {
  const services = imported?.services ?? [];
  const created = imported?.created;
  const creatable = services.filter(({ problem }) => problem === undefined);
  return (
    <Dialog open={imported !== null} onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {created
              ? `${created.count} of ${plural(created.total, 'service')} created`
              : `This file contains ${plural(services.length, 'service')}`}
          </DialogTitle>
          <DialogDescription>
            {created
              ? 'The backend refused these. Load one into the form to change it and try again.'
              : 'The form edits one service at a time. Load one into the form to review it, or create all of them as they are.'}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <ul className="flex flex-col gap-2">
            {services.map(({ service, problem }, index) => (
              <li
                key={`${serviceKey(service)}-${index}`}
                className="flex items-center justify-between gap-3 rounded-md border py-2 pr-2 pl-3"
              >
                <span className="min-w-0">
                  <span className="block truncate font-mono text-sm">{serviceKey(service)}</span>
                  {problem ? (
                    <span className="block text-xs wrap-break-word text-warning">{problem}</span>
                  ) : null}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  disabled={pending}
                  aria-label={`Load ${service.microservice_name} into the form`}
                  onClick={() => onLoad(service)}
                >
                  Load into form
                </Button>
              </li>
            ))}
          </ul>
        </DialogBody>
        <DialogFooter>
          {created ? (
            <Button type="button" onClick={onOpenApplication}>
              Go to application
            </Button>
          ) : (
            <>
              <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="button"
                pending={pending}
                disabled={creatable.length === 0}
                onClick={() => onCreate(creatable.map(({ service }) => service))}
              >
                {pending
                  ? 'Creating...'
                  : creatable.length === services.length
                    ? `Create all ${services.length} services`
                    : `Create ${plural(creatable.length, 'service')}`}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
