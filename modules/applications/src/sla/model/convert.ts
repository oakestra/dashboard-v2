import { SERVICE_RUNTIME_KEYS, type Service, type SlaMicroservice } from '@oakestra/api';

import {
  DEFAULT_CONVERGENCE_TIME,
  DEFAULT_RIGIDNESS,
  defaultServiceValues,
  serviceKey,
  type ConstraintValues,
  type ServiceFormValues,
  type ServiceIdentity,
} from './schema';

type Raw = Record<string, unknown>;

/** Keys the form edits itself; everything else in an imported service goes to `extra`. */
const KNOWN_KEYS = new Set([
  'microserviceID',
  'microservice_name',
  'microservice_namespace',
  'virtualization',
  'arch',
  'description',
  'code',
  'state',
  'memory',
  'vcpus',
  'vgpus',
  'vram',
  'vtpus',
  'bandwidth_in',
  'bandwidth_out',
  'storage',
  'port',
  'cmd',
  'args',
  'environment',
  'one_shot',
  'privileged',
  'sla_violation_strategy',
  'target_node',
  'added_files',
  'addresses',
  'constraints',
  'connectivity',
]);

const asString = (value: unknown): string =>
  typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
const asStrings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
const asRecord = (value: unknown): Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Raw) : {};

/** What is left of an object once the form has read the keys it edits. */
const without = (raw: Raw, keys: readonly string[]): Raw =>
  Object.fromEntries(Object.entries(raw).filter(([key]) => !keys.includes(key)));

/**
 * The runtime as the form names it. The backend stores a container as `docker`, and earlier
 * versions of this form wrote `vm`, which no node engine advertises. Unknown runtimes are kept.
 */
export function runtimeFromSla(virtualization: string): string {
  if (virtualization === 'docker') return 'container';
  return virtualization === 'vm' ? 'crosvm' : virtualization;
}

// Geo locations are "(longitude,latitude)" in the SLA documentation and the Angular dashboard.
const LOCATION = /^\(?\s*(-?\d+(?:\.\d+)?)\s*[,;]\s*(-?\d+(?:\.\d+)?)\s*\)?$/;
const PORT = /^(\d+)(?::(\d+))?(?:\/(tcp|udp))?$/i;

function parsePorts(value: unknown): { ports: ServiceFormValues['ports']; unparsed?: string } {
  const text = asString(value).trim();
  if (!text) return { ports: [] };
  const ports: ServiceFormValues['ports'] = [];
  for (const part of text.split(';')) {
    const match = PORT.exec(part.trim());
    if (!match) return { ports: [], unparsed: text };
    ports.push({
      host: match[1]!,
      container: match[2] ?? match[1]!,
      protocol: match[3]?.toLowerCase() === 'udp' ? 'udp' : 'tcp',
    });
  }
  return { ports };
}

function constraintFromSla(raw: Raw): ConstraintValues {
  const base = {
    threshold: asString(raw.threshold),
    rigidness: asString(raw.rigidness) || DEFAULT_RIGIDNESS,
    convergence_time: asString(raw.convergence_time) || DEFAULT_CONVERGENCE_TIME,
  };
  const measured = ['type', 'threshold', 'rigidness', 'convergence_time'];
  switch (raw.type) {
    case 'latency':
      return {
        extra: without(raw, [...measured, 'area']),
        kind: 'latency',
        area: asString(raw.area),
        ...base,
      };
    case 'geo': {
      const match = LOCATION.exec(asString(raw.location).trim());
      if (!match) break;
      return {
        extra: without(raw, [...measured, 'location']),
        kind: 'geo',
        longitude: match[1]!,
        latitude: match[2]!,
        ...base,
      };
    }
    case 'clusters':
      return {
        extra: without(raw, ['type', 'allowed']),
        kind: 'clusters',
        allowed: asStrings(raw.allowed),
      };
    case 'direct':
      return {
        extra: without(raw, ['type', 'cluster', 'node']),
        kind: 'direct',
        cluster: asString(raw.cluster),
        node: asString(raw.node),
      };
  }
  return { kind: 'other', raw };
}

/** Maps a (validated) SLA microservice onto form values. Unknown keys are kept in `extra`. */
export function fromSlaMicroservice(ms: SlaMicroservice | Raw): ServiceFormValues {
  const raw = ms as Raw;
  const defaults = defaultServiceValues();
  const addresses = asRecord(raw.addresses);
  const { ports, unparsed } = parsePorts(raw.port);
  const extra: Raw = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!KNOWN_KEYS.has(key)) extra[key] = value;
  }
  if (unparsed) extra.port = unparsed;

  const cmd = asStrings(raw.cmd);
  const args = asStrings(raw.args);
  return {
    ...defaults,
    name: asString(raw.microservice_name),
    namespace: asString(raw.microservice_namespace) || defaults.namespace,
    virtualization: runtimeFromSla(asString(raw.virtualization)) || defaults.virtualization,
    arch: asStrings(raw.arch),
    description: asString(raw.description),
    code: asString(raw.code),
    state: asString(raw.state),
    memory: asString(raw.memory),
    vcpus: asString(raw.vcpus),
    vgpus: asString(raw.vgpus),
    vram: asString(raw.vram),
    vtpus: asString(raw.vtpus),
    bandwidth_in: asString(raw.bandwidth_in),
    bandwidth_out: asString(raw.bandwidth_out),
    storage: asString(raw.storage),
    ports,
    cmd,
    args,
    imported_rows: { cmd: cmd.length, args: args.length },
    environment: asStrings(raw.environment).map((entry) => {
      const index = entry.indexOf('=');
      return index < 0
        ? { key: entry, value: '', bare: true }
        : { key: entry.slice(0, index), value: entry.slice(index + 1), bare: false };
    }),
    one_shot: raw.one_shot === true,
    privileged: raw.privileged === true,
    sla_violation_strategy: asString(raw.sla_violation_strategy),
    target_node: asString(raw.target_node),
    added_files: asStrings(raw.added_files),
    addresses: {
      rr_ip: asString(addresses.rr_ip),
      rr_ip_v6: asString(addresses.rr_ip_v6),
      closest_ip: asString(addresses.closest_ip),
      closest_ip_v6: asString(addresses.closest_ip_v6),
      instances: (Array.isArray(addresses.instances) ? addresses.instances : []).map((item) => {
        const instance = asRecord(item);
        return {
          from: asString(instance.from),
          to: asString(instance.to),
          start: asString(instance.start),
        };
      }),
    },
    constraints: (Array.isArray(raw.constraints) ? raw.constraints : []).map((item) =>
      constraintFromSla(asRecord(item)),
    ),
    connectivity: (Array.isArray(raw.connectivity) ? raw.connectivity : []).map((item) => {
      const link = asRecord(item);
      return {
        extra: without(link, ['target_microservice_id', 'con_constraints']),
        target: asString(link.target_microservice_id),
        constraints: (Array.isArray(link.con_constraints) ? link.con_constraints : []).map(
          (entry) => {
            const constraint = asRecord(entry);
            return {
              extra: without(constraint, ['type', 'threshold', 'rigidness', 'convergence_time']),
              type: asString(constraint.type),
              threshold: asString(constraint.threshold),
              rigidness: asString(constraint.rigidness),
              convergence_time: asString(constraint.convergence_time),
            };
          },
        ),
      };
    }),
    extra,
  };
}

const ROUND_ROBIN_KEYS = ['rr_ip', 'rr_ip_v6', 'RR_ip', 'RR_ip_v6'];

/** Drops the allocated round-robin addresses, keeping closest IPs and instance addresses. */
function withoutRoundRobinIps(addresses: Service['addresses']): Raw | undefined {
  if (!addresses) return undefined;
  return Object.fromEntries(
    Object.entries(addresses as Raw).filter(([key]) => !ROUND_ROBIN_KEYS.includes(key)),
  );
}

/**
 * The SLA microservice a stored service was created from: everything but its runtime state, which
 * the backend would reject or ignore. Unknown keys are copied too.
 */
export function serviceToSlaMicroservice(service: Service): SlaMicroservice {
  // The model fills in missing lists, so an empty one was probably not in the original SLA.
  const isEmpty = (value: unknown) =>
    value === undefined || value === null || (Array.isArray(value) && value.length === 0);
  const microservice = Object.fromEntries(
    Object.entries(service as Raw).filter(
      ([key, value]) => !SERVICE_RUNTIME_KEYS.has(key) && !isEmpty(value),
    ),
  );
  // The round-robin address belongs to the original: net-manager refuses a second service with
  // the same one, so a copy or an import elsewhere has to ask for a fresh address (or none). The
  // backend stores it as RR_ip as well as rr_ip, which is why neither spelling may survive.
  if (microservice.addresses) microservice.addresses = withoutRoundRobinIps(service.addresses);
  return microservice as SlaMicroservice;
}

const MAX_NAME_LENGTH = 32;

/**
 * The first free name for a copy: nginxcopy, nginxcopy2, and so on, also when the original is a
 * copy itself. Names only allow letters and digits, so a "-copy" suffix would fail validation.
 */
function copyName(service: ServiceIdentity, existing: readonly ServiceIdentity[]): string {
  const taken = new Set(existing.map(serviceKey));
  const base = service.microservice_name.replace(/copy\d*$/, '') || service.microservice_name;
  for (let n = 1; ; n += 1) {
    const suffix = n === 1 ? 'copy' : `copy${n}`;
    const microservice_name = `${base.slice(0, MAX_NAME_LENGTH - suffix.length)}${suffix}`;
    if (!taken.has(serviceKey({ ...service, microservice_name }))) return microservice_name;
  }
}

/** Prefills the form from an existing service, under a name none of `existing` has. */
export function fromService(
  service: Service,
  existing: readonly ServiceIdentity[],
): ServiceFormValues {
  return {
    ...fromSlaMicroservice({
      ...serviceToSlaMicroservice(service),
      code: service.code ?? service.image,
    }),
    name: copyName(service, existing),
  };
}

/** A limit from a link: a whole number of at least 1, anything else is treated as absent. */
export function parseLimitParam(value: string | null): string | undefined {
  if (value === null || !/^\d+$/.test(value)) return undefined;
  const limit = Number(value);
  return Number.isSafeInteger(limit) && limit >= 1 ? String(limit) : undefined;
}

function constraintToSla(constraint: ConstraintValues): Raw {
  switch (constraint.kind) {
    case 'latency':
      return {
        ...constraint.extra,
        type: 'latency',
        area: constraint.area,
        threshold: Number(constraint.threshold),
        rigidness: Number(constraint.rigidness),
        convergence_time: Number(constraint.convergence_time),
      };
    case 'geo':
      return {
        ...constraint.extra,
        type: 'geo',
        location: `(${constraint.longitude},${constraint.latitude})`,
        threshold: Number(constraint.threshold),
        rigidness: Number(constraint.rigidness),
        convergence_time: Number(constraint.convergence_time),
      };
    case 'clusters':
      return { ...constraint.extra, type: 'clusters', allowed: constraint.allowed };
    case 'direct':
      return {
        ...constraint.extra,
        type: 'direct',
        cluster: constraint.cluster,
        node: constraint.node,
      };
    case 'other':
      return constraint.raw;
  }
}

/**
 * Builds the microservice object of an SLA v2 body. Empty fields are left out entirely: the
 * backend validates present keys (an empty `port` or `0` for an optional resource is not "unset").
 * `microserviceID` is never sent, the backend requires it to be empty on create.
 */
export function toSlaMicroservice(values: ServiceFormValues): SlaMicroservice {
  const out: Raw = { ...values.extra };
  const set = (key: string, value: unknown) => {
    if (value === '' || value === undefined) return;
    if (Array.isArray(value) && value.length === 0) return;
    out[key] = value;
  };
  const num = (value: string) => (value.trim() === '' ? undefined : Number(value));
  const list = (items: string[]) =>
    items.map((item) => item.trim()).filter((value) => value !== '');
  // Blanks and spaces mean something in a command (`sh -c ''`). Only rows the user added at the end
  // and left empty are dropped.
  const command = (items: string[], imported: number) => {
    let length = items.length;
    while (length > imported && items[length - 1]?.trim() === '') length -= 1;
    return items.slice(0, length);
  };

  set('microservice_name', values.name);
  set('microservice_namespace', values.namespace);
  set('virtualization', values.virtualization);
  // Other runtimes never read it, so a stale value from an import must not leak through.
  if (values.virtualization === 'unikernel') set('arch', values.arch);
  set('description', values.description.trim());
  set('code', values.code);
  set('state', values.state);
  set('memory', num(values.memory));
  set('vcpus', num(values.vcpus));
  set('vgpus', num(values.vgpus));
  set('vram', num(values.vram));
  set('vtpus', num(values.vtpus));
  set('bandwidth_in', num(values.bandwidth_in));
  set('bandwidth_out', num(values.bandwidth_out));
  set('storage', num(values.storage));
  set('port', values.ports.map((p) => `${p.host}:${p.container}/${p.protocol}`).join(';'));
  set('cmd', command(values.cmd, values.imported_rows.cmd));
  set('args', command(values.args, values.imported_rows.args));
  set(
    'environment',
    values.environment.map(({ key, value, bare }) =>
      bare && value === '' ? key.trim() : `${key.trim()}=${value}`,
    ),
  );
  if (values.one_shot) out.one_shot = true;
  if (values.privileged) out.privileged = true;
  set('sla_violation_strategy', values.sla_violation_strategy);
  set('target_node', values.target_node);
  set('added_files', list(values.added_files));

  const { instances, ...ips } = values.addresses;
  const addresses: Raw = {};
  for (const [key, value] of Object.entries(ips)) if (value.trim()) addresses[key] = value.trim();
  if (instances.length > 0) addresses.instances = instances;
  if (Object.keys(addresses).length > 0) out.addresses = addresses;

  set('constraints', values.constraints.map(constraintToSla));
  set(
    'connectivity',
    values.connectivity.map((link) => ({
      ...link.extra,
      target_microservice_id: link.target,
      con_constraints: link.constraints.map((c) => ({
        ...c.extra,
        type: c.type,
        threshold: Number(c.threshold),
        rigidness: Number(c.rigidness),
        convergence_time: Number(c.convergence_time),
      })),
    })),
  );

  return out as SlaMicroservice;
}

/** SLA keys whose value the form edits in one control under another name. */
const RENAMED_FIELDS: Record<string, string> = {
  microservice_name: 'name',
  microservice_namespace: 'namespace',
};
/** SLA keys the form edits in one control of the same name. */
const SAME_NAME_FIELDS = new Set([
  'virtualization',
  'arch',
  'description',
  'code',
  'state',
  'memory',
  'vcpus',
  'vgpus',
  'vram',
  'vtpus',
  'bandwidth_in',
  'bandwidth_out',
  'storage',
  'cmd',
  'args',
  'added_files',
  'one_shot',
  'privileged',
  'sla_violation_strategy',
  'target_node',
]);
const LIST_ENTRY = /^(cmd|args|added_files)\.\d+$/;
const ADDRESS_FIELD = /^addresses\.(rr_ip|rr_ip_v6|closest_ip|closest_ip_v6)$/;
const CONSTRAINT_FIELD =
  /^constraints\.\d+\.(area|threshold|rigidness|convergence_time|allowed|cluster|node)$/;

/**
 * The form field a validation error of `POST /service/` belongs to, for an SLA built from this
 * form (one application, one microservice). Paths without a control of their own (`port` is one
 * string for all mappings, a geo `location` two fields) give `undefined`, so the message is shown
 * above the form.
 *
 * `addedFiles` are the rows in the form: empty ones are not sent, so the backend counts without
 * them.
 */
export function formFieldOfSlaPath(
  path: string,
  addedFiles: readonly string[] = [],
): string | undefined {
  const match = /^applications\.0\.microservices\.0\.(.+)$/.exec(path);
  if (!match) return undefined;
  const rest = match[1]!;
  const [key = '', index] = rest.split('.');
  if (key in RENAMED_FIELDS) return index === undefined ? RENAMED_FIELDS[key] : undefined;
  // ListField shows the message at the entry it is about.
  if (LIST_ENTRY.test(rest)) {
    if (key !== 'added_files') return rest;
    const sent = [...addedFiles.keys()].filter((row) => addedFiles[row]?.trim());
    return `added_files.${sent[Number(index)] ?? index}`;
  }
  if (SAME_NAME_FIELDS.has(key)) return key;
  if (ADDRESS_FIELD.test(rest) || CONSTRAINT_FIELD.test(rest)) return rest;
  return undefined;
}
