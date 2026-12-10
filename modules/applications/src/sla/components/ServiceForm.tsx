import type { Application, ServiceCreateResult, SlaMicroservice } from '@oakestra/api';
import { useAddonPath, useNotify } from '@oakestra/dashboard-sdk';
import {
  Button,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormAlert,
  FormLayout,
  downloadJson,
} from '@oakestra/ui';
import { Form, FormSaveBar, FormServerAlert, useSchemaForm } from '@oakestra/ui/form';
import { useState } from 'react';
import { useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';

import { useDeleteService } from '../../services/mutations';
import { useCreateServices } from '../mutations';
import { buildSla, importSla, type SlaContext } from '../model/document';
import { formFieldOfSlaPath, fromSlaMicroservice, toSlaMicroservice } from '../model/convert';
import { serviceFormSchema, type ServiceFormValues } from '../model/schema';
import { AddressesSection } from './AddressesSection';
import { AdvancedSection } from './AdvancedSection';
import { BasicsSection } from './BasicsSection';
import { CommandSection } from './CommandSection';
import { ConnectivitySection } from './ConnectivitySection';
import { ConstraintsSection } from './ConstraintsSection';
import { ImportPanel } from './ImportPanel';
import { ResourcesSection } from './ResourcesSection';

/** The save bar's status: where the service will go and what it is called. */
function DraftName({ applicationName }: { applicationName: string }) {
  const [name, namespace] = useWatch<ServiceFormValues, ['name', 'namespace']>({
    name: ['name', 'namespace'],
  });
  return (
    <>
      {applicationName} /{' '}
      <span className="font-medium text-foreground">
        {name ? `${name}.${namespace}` : 'New service'}
      </span>
    </>
  );
}

export function ServiceForm({
  application,
  customerId,
  initialValues,
  source,
}: {
  application: Application;
  customerId: string;
  initialValues: ServiceFormValues;
  /** The service this form copies; offers to delete it once the copy exists. */
  source?: { id: string; name: string };
}) {
  const navigate = useNavigate();
  const notify = useNotify();
  const create = useCreateServices(application._id);
  const context: SlaContext = { customerId, application };

  const addonPath = useAddonPath();
  const appPath = addonPath(application._id);
  const removeSource = useDeleteService();
  const [landing, setLanding] = useState<string | null>(null);

  function finish(result: ServiceCreateResult) {
    // `job_id` is the last inserted service, which after a partial failure may be one that was
    // rolled back, and with several services there is no single page to land on.
    const single = result.deployed_services.length === 1 && result.failed_services.length === 0;
    const id = single ? result.job_id : undefined;
    const target =
      typeof id === 'string' && id ? addonPath(application._id, 'services', id) : appPath;
    if (source) setLanding(target);
    else void navigate(target);
  }

  const form = useSchemaForm({
    schema: serviceFormSchema,
    defaultValues: initialValues,
    // A 200 that refused the only service rejects in the mutation, so the form keeps the draft
    // and shows the backend's reason instead of navigating away.
    onSubmit: (values) => create.mutateAsync(buildSla(context, [toSlaMicroservice(values)])),
    onSaved: (_values, result) => finish(result),
    mapServerField: formFieldOfSlaPath,
  });

  const [importError, setImportError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [pending, setPending] = useState<SlaMicroservice[] | null>(null);
  const [bulkError, setBulkError] = useState<unknown>(null);

  /**
   * Puts an imported service into the form. The starting values stay the baseline, so the
   * imported ones count as unsaved changes and leaving asks first.
   */
  function load(service: SlaMicroservice) {
    form.discard();
    form.reset(fromSlaMicroservice(service), { keepDefaultValues: true, keepDirtyValues: false });
  }

  function onImport(text: string) {
    const result = importSla(text, context);
    if (!result.ok) {
      setImportError(result.error);
      setWarnings([]);
      return;
    }
    setImportError(null);
    setBulkError(null);
    setWarnings(result.warnings);
    const [only, ...rest] = result.microservices;
    if (only && rest.length === 0) {
      load(only);
      notify.success('SLA imported', { description: 'Review the values and create the service.' });
    } else {
      setPending(result.microservices);
    }
  }

  async function onExport() {
    if (!(await form.trigger())) {
      notify.error('Fix the highlighted fields before exporting');
      return;
    }
    const values = form.getValues();
    const sla = buildSla(context, [toSlaMicroservice(values)]);
    downloadJson(`${values.name}.sla`, sla);
  }

  function createAll(services: SlaMicroservice[]) {
    setBulkError(null);
    create.mutate(buildSla(context, services), {
      onSuccess: (result) => {
        setPending(null);
        finish(result);
      },
      onError: (error) => {
        setPending(null);
        setBulkError(error);
      },
    });
  }

  return (
    <>
      <Form form={form} className="flex min-w-0 flex-col gap-6">
        <ImportPanel onText={onImport} error={importError} warnings={warnings} />
        <FormServerAlert title="Could not create the service" />
        {bulkError ? <FormAlert title="Could not create the services" error={bulkError} /> : null}
        <FormLayout>
          <BasicsSection />
          <ResourcesSection />
          <CommandSection />
          <ConstraintsSection />
          <ConnectivitySection applicationId={application._id} />
          <AddressesSection />
          <AdvancedSection />
        </FormLayout>
        <FormSaveBar
          mode="create"
          submitLabel="Create service"
          pendingLabel="Creating..."
          cancel={{ onClick: () => void navigate(appPath) }}
          status={<DraftName applicationName={application.application_name} />}
          extraActions={
            <Button type="button" variant="outline" onClick={() => void onExport()}>
              Download SLA
            </Button>
          }
        />
      </Form>

      {source ? (
        <ConfirmDialog
          open={landing !== null}
          onOpenChange={(open) => {
            if (!open && landing) void navigate(landing);
          }}
          title={`Delete the original ${source.name}?`}
          description="The copy was created. Services cannot be edited yet, so the original is only needed if you want to keep both."
          confirmLabel="Delete original"
          cancelLabel="Keep original"
          destructive
          pending={removeSource.isPending}
          onConfirm={() =>
            removeSource.mutate(
              { id: source.id, name: source.name },
              {
                onSettled: () => {
                  if (landing) void navigate(landing);
                },
              },
            )
          }
        />
      ) : null}

      <Dialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>This file contains {pending?.length} services</DialogTitle>
            <DialogDescription>
              The form edits one service at a time. Load one into the form to review it, or create
              all of them as they are.
            </DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-2">
            {pending?.map((service, index) => (
              <li
                key={`${service.microservice_name}-${index}`}
                className="flex items-center justify-between gap-3 rounded-md border py-2 pr-2 pl-3"
              >
                <span className="min-w-0 truncate font-mono text-sm">
                  {service.microservice_name}.{service.microservice_namespace}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`Load ${service.microservice_name} into the form`}
                  onClick={() => {
                    load(service);
                    setPending(null);
                  }}
                >
                  Load into form
                </Button>
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              loading={create.isPending}
              onClick={() => {
                if (pending) createAll(pending);
              }}
            >
              {create.isPending ? 'Creating...' : `Create all ${pending?.length} services`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
