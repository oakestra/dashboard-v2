import type { Application, Service, ServiceCreateResult, SlaMicroservice } from '@oakestra/api';
import {
  servicesByApplicationQuery,
  useAddonPath,
  useNotify,
  useOakestraApi,
} from '@oakestra/dashboard-sdk';
import { Button, ConfirmDialog, FormAlert, FormLayout, downloadJson } from '@oakestra/ui';
import { Form, FormSaveBar, FormServerAlert, useSchemaForm } from '@oakestra/ui/form';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';

import { useDeleteService } from '../../services/mutations';
import { useCreateServices } from '../mutations';
import { buildSla, importSla, type SlaContext } from '../model/document';
import { formFieldOfSlaPath, fromSlaMicroservice, toSlaMicroservice } from '../model/convert';
import { uniqueServiceSchema, type ServiceFormValues } from '../model/schema';
import { AddressesSection } from './AddressesSection';
import { AdvancedSection } from './AdvancedSection';
import { BasicsSection } from './BasicsSection';
import { CommandSection } from './CommandSection';
import { ConnectivitySection } from './ConnectivitySection';
import { ConstraintsSection } from './ConstraintsSection';
import {
  ImportedServicesDialog,
  importedServices,
  leftOver,
  type ImportedServices,
} from './ImportedServicesDialog';
import { ImportPanel } from './ImportPanel';
import { ResourcesSection } from './ResourcesSection';

const NO_SERVICES: readonly Service[] = [];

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
  const api = useOakestraApi();
  const navigate = useNavigate();
  const notify = useNotify();
  const create = useCreateServices(application._id);
  const context: SlaContext = { customerId, application };

  const addonPath = useAddonPath();
  const appPath = addonPath(application._id);
  const removeSource = useDeleteService();
  // While the list is loading or failed, taken names are not detected.
  const existing = useQuery(servicesByApplicationQuery(api, application._id)).data ?? NO_SERVICES;
  const schema = useMemo(() => uniqueServiceSchema(existing), [existing]);
  const [landing, setLanding] = useState<string | null>(null);

  /** Replaces the form's history entry, so Back does not open an empty form. */
  function leaveTo(path: string) {
    void navigate(path, { replace: true });
  }

  function cancel() {
    // Not navigate(-1): after a login on the way here, the entry behind is this form again.
    leaveTo(source ? addonPath(application._id, 'services', source.id) : appPath);
  }

  function finish(result: ServiceCreateResult) {
    // With several services there is no single page to land on.
    const id = result.deployed_services.length === 1 ? result.job_id : undefined;
    const target =
      typeof id === 'string' && id ? addonPath(application._id, 'services', id) : appPath;
    if (source) setLanding(target);
    else leaveTo(target);
  }

  const form = useSchemaForm({
    schema,
    defaultValues: initialValues,
    // A 200 that refused the only service rejects in the mutation, so the form keeps the draft
    // and shows the backend's reason instead of navigating away.
    onSubmit: (values) => create.mutateAsync(buildSla(context, [toSlaMicroservice(values)])),
    onSaved: (_values, result) => finish(result),
    mapServerField: (path): string | undefined =>
      formFieldOfSlaPath(path, form.getValues('added_files')),
  });

  const [importError, setImportError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [imported, setImported] = useState<ImportedServices | null>(null);
  /** Imported service waiting for the user to confirm that it replaces the draft. */
  const [replacement, setReplacement] = useState<SlaMicroservice | null>(null);
  const { isDirty } = form.formState;
  const [bulkError, setBulkError] = useState<unknown>(null);

  /**
   * Puts an imported service into the form. The starting values stay the baseline, so the
   * imported ones count as unsaved changes and leaving asks first.
   */
  function load(service: SlaMicroservice) {
    form.discard();
    form.reset(fromSlaMicroservice(service), { keepDefaultValues: true, keepDirtyValues: false });
    setImported(null);
    setReplacement(null);
    notify.success('SLA imported', { description: 'Review the values and create the service.' });
  }

  function requestLoad(service: SlaMicroservice) {
    if (!isDirty) return load(service);
    setImported(null);
    setReplacement(service);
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
    if (only && rest.length === 0) requestLoad(only);
    else setImported(importedServices(result.microservices, existing));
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
        if (result.failed_services.length > 0) return setImported(leftOver(services, result));
        setImported(null);
        finish(result);
      },
      onError: (error) => {
        setImported(null);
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
          cancel={{ onClick: cancel }}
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
            if (!open && landing) leaveTo(landing);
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
                  if (landing) leaveTo(landing);
                },
              },
            )
          }
        />
      ) : null}

      <ConfirmDialog
        open={replacement !== null}
        onOpenChange={(open) => !open && setReplacement(null)}
        title="Replace the values in the form?"
        description={`The form has unsaved changes. Importing ${replacement?.microservice_name ?? 'the service'} overwrites all of them.`}
        confirmLabel="Replace with imported values"
        cancelLabel="Keep my values"
        onConfirm={() => replacement && load(replacement)}
      />

      <ImportedServicesDialog
        imported={imported}
        pending={create.isPending}
        onClose={() => setImported(null)}
        onLoad={requestLoad}
        onCreate={createAll}
        onOpenApplication={() => leaveTo(appPath)}
      />
    </>
  );
}
