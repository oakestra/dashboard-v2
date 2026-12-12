import { LocationMap } from '@oakestra/ui/location-map';
import type { Cluster } from '@oakestra/api';
import { clustersQuery, useOakestraApi } from '@oakestra/dashboard-sdk';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  FormGrid,
  FormSection,
  JsonViewer,
  QueryErrorAlert,
} from '@oakestra/ui';
import { CheckboxGroupField, SelectField, TextField } from '@oakestra/ui/form';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';

import { defaultConstraint, type ServiceFormValues } from '../model/schema';
import { count, RemoveButton } from './rows';

type Prefix = `constraints.${number}`;

function RigidnessFields({ prefix }: { prefix: Prefix }) {
  return (
    <>
      <TextField
        name={`${prefix}.rigidness`}
        label="Rigidness"
        inputMode="decimal"
        description="0 to 1. 1 triggers on the first violation, 0.9 tolerates 10%."
      />
      <TextField
        name={`${prefix}.convergence_time`}
        label="Convergence time (s)"
        inputMode="numeric"
        description="Time the scheduler gets before the constraint is measured."
      />
    </>
  );
}

function GeoMap({ prefix }: { prefix: Prefix }) {
  const [latitude, longitude, threshold] = useWatch<ServiceFormValues>({
    name: [`${prefix}.latitude`, `${prefix}.longitude`, `${prefix}.threshold`] as never,
  }) as [string, string, string];
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (
    !latitude?.trim() ||
    !longitude?.trim() ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  ) {
    return null;
  }
  const radius = Number(threshold);
  return (
    <LocationMap
      ariaLabel="Preferred location"
      className="h-56 w-full"
      locations={[
        {
          lat,
          lng,
          ...(Number.isFinite(radius) && radius > 0 ? { radiusKm: radius } : {}),
          label: 'Preferred location',
        },
      ]}
    />
  );
}

/** Names already picked stay listed: an imported file may name clusters that are gone. */
function clusterOptions(clusters: Cluster[] | undefined, picked: readonly string[]) {
  return [...new Set([...(clusters?.map((cluster) => cluster.cluster_name) ?? []), ...picked])].map(
    (name) => ({ value: name, label: name }),
  );
}

function ClusterPicker({ prefix, clusters }: { prefix: Prefix; clusters: Cluster[] | undefined }) {
  const picked = useWatch<ServiceFormValues>({ name: `${prefix}.allowed` as never }) as
    string[] | undefined;
  const options = clusterOptions(clusters, picked ?? []);
  return (
    <CheckboxGroupField
      name={`${prefix}.allowed`}
      label="Allowed clusters"
      orientation="horizontal"
      options={options}
    />
  );
}

function DirectFields({ prefix, clusters }: { prefix: Prefix; clusters: Cluster[] | undefined }) {
  const current = useWatch<ServiceFormValues>({ name: `${prefix}.cluster` as never }) as
    string | undefined;
  const options = clusterOptions(clusters, current ? [current] : []);
  return (
    <FormGrid>
      <SelectField
        name={`${prefix}.cluster`}
        label="Cluster"
        placeholder="Select a cluster"
        options={options}
      />
      <TextField name={`${prefix}.node`} label="Node" description="Hostname of the worker node." />
    </FormGrid>
  );
}

const HINTS = {
  latency: 'Stay within N ms of an area',
  geo: 'Stay within N km of a point',
  clusters: 'Pick the clusters that may run it',
  direct: 'Pin it to one cluster and node',
} as const;

const TITLES = {
  latency: 'Latency',
  geo: 'Geo',
  clusters: 'Cluster list',
  direct: 'Specific node',
  other: 'Other',
} as const;

export function ConstraintsSection() {
  const api = useOakestraApi();
  const { control } = useFormContext<ServiceFormValues>();
  const { fields, append, remove } = useFieldArray({ control, name: 'constraints' });
  const clusters = useQuery(clustersQuery(api));

  return (
    <FormSection
      id="constraints"
      title="Constraints"
      description="Where the scheduler may place the service."
      layout="stack"
      collapsible
      defaultOpen={fields.length > 0}
      summary={count(fields.length, 'constraint')}
    >
      {clusters.isError ? (
        <QueryErrorAlert
          title="Could not load the clusters"
          error={clusters.error}
          onRetry={() => void clusters.refetch()}
        >
          {' Cluster constraints cannot be picked from a list.'}
        </QueryErrorAlert>
      ) : null}
      {fields.map((item, index) => {
        const prefix: Prefix = `constraints.${index}`;
        const title = TITLES[item.kind];
        return (
          <FormSection
            key={item.id}
            title={`${title} constraint`}
            layout="stack"
            className="border-b pb-5"
            actions={
              <RemoveButton
                label={`Remove ${title.toLowerCase()} constraint`}
                onClick={() => remove(index)}
              />
            }
          >
            {item.kind === 'latency' ? (
              <FormGrid>
                <TextField name={`${prefix}.area`} label="Area" placeholder="munich-1" />
                <TextField
                  name={`${prefix}.threshold`}
                  label="Maximum latency (ms)"
                  inputMode="decimal"
                />
                <RigidnessFields prefix={prefix} />
              </FormGrid>
            ) : null}
            {item.kind === 'geo' ? (
              <>
                <FormGrid>
                  <TextField name={`${prefix}.latitude`} label="Latitude" inputMode="decimal" />
                  <TextField name={`${prefix}.longitude`} label="Longitude" inputMode="decimal" />
                  <TextField
                    name={`${prefix}.threshold`}
                    label="Maximum distance (km)"
                    inputMode="decimal"
                  />
                  <RigidnessFields prefix={prefix} />
                </FormGrid>
                <GeoMap prefix={prefix} />
              </>
            ) : null}
            {item.kind === 'clusters' ? (
              <ClusterPicker prefix={prefix} clusters={clusters.data} />
            ) : null}
            {item.kind === 'direct' ? (
              <DirectFields prefix={prefix} clusters={clusters.data} />
            ) : null}
            {item.kind === 'other' ? <JsonViewer data={item.raw} title="Constraint" /> : null}
          </FormSection>
        );
      })}
      <div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" size="sm">
              <Plus aria-hidden /> Add constraint
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {(Object.keys(HINTS) as (keyof typeof HINTS)[]).map((kind) => (
              <DropdownMenuItem key={kind} onSelect={() => append(defaultConstraint(kind))}>
                <span>
                  {TITLES[kind]}
                  <span className="block text-xs text-muted-foreground">{HINTS[kind]}</span>
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </FormSection>
  );
}
