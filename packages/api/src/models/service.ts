import { z } from 'zod';

import {
  historySchema,
  lenientList,
  list,
  optionalNumber,
  optionalString,
  text,
  timestamp,
} from './common.ts';

export const instanceSchema = z.looseObject({
  instance_number: z.coerce.number().int(),
  status: optionalString,
  status_detail: optionalString,
  cluster_id: optionalString,
  /** `"lat,lng,radius"`, see parseClusterLocation(). */
  cluster_location: optionalString,
  worker_id: optionalString,
  publicip: optionalString,
  host_ip: optionalString,
  host_port: optionalNumber,
  cpu_percent: optionalNumber,
  /**
   * Despite the name, current backends report memory usage in bytes here, not a percentage.
   * Prefer memory_history for charts.
   */
  memory_percent: optionalNumber,
  disk: optionalNumber,
  /** CPU usage in percent over time. */
  cpu_history: historySchema,
  /** Memory usage in bytes over time. */
  memory_history: historySchema,
  logs: optionalString,
  last_modified_timestamp: timestamp.optional().catch(undefined),
});

export type Instance = z.infer<typeof instanceSchema>;

const addressesSchema = z.looseObject({
  rr_ip: optionalString,
  rr_ip_v6: optionalString,
  RR_ip: optionalString,
  closest_ip: optionalString,
  closest_ip_v6: optionalString,
  instances: lenientList(
    z.looseObject({ from: optionalString, to: optionalString, start: optionalString }),
    'instance addresses',
  ),
});

/** A CSI volume of a service; the scheduler only places it on clusters offering `csi_driver`. */
const volumeSchema = z.looseObject({
  volume_id: optionalString,
  csi_driver: optionalString,
  mount_path: optionalString,
});

export const serviceSchema = z.looseObject({
  _id: z.string(),
  microserviceID: optionalString,
  microservice_name: z.string(),
  microservice_namespace: z.string(),
  description: optionalString,
  applicationID: optionalString,
  app_name: optionalString,
  app_ns: optionalString,
  job_name: optionalString,
  virtualization: optionalString,
  code: optionalString,
  image: optionalString,
  state: optionalString,
  /** Like `"8081:80/tcp"`, occasionally a plain number. */
  port: optionalString,
  memory: optionalNumber,
  vcpus: optionalNumber,
  vgpus: optionalNumber,
  /** Free VRAM each requested GPU must have, in MiB. Without `vgpus` it asks for one GPU. */
  vram: optionalNumber,
  vtpus: optionalNumber,
  storage: optionalNumber,
  bandwidth_in: optionalNumber,
  bandwidth_out: optionalNumber,
  cmd: lenientList(text, 'command parts'),
  args: lenientList(text, 'arguments'),
  environment: lenientList(text, 'environment entries'),
  volumes: lenientList(volumeSchema, 'volumes'),
  added_files: lenientList(text, 'added files'),
  /** Only set once the scheduler has looked at the service, e.g. `RUNNING`. */
  status: optionalString,
  status_detail: optionalString,
  addresses: addressesSchema.optional().catch(undefined),
  RR_ip: optionalString,
  RR_ip_v6: optionalString,
  constraints: lenientList(z.looseObject({ type: z.string() }), 'constraints'),
  connectivity: lenientList(
    z.looseObject({ target_microservice_id: z.string() }),
    'connectivity links',
  ),
  instance_list: lenientList(instanceSchema, 'instances'),
  next_instance_progressive_number: optionalNumber,
});

export type Service = z.infer<typeof serviceSchema>;

/**
 * Keys of a stored service that are not part of the SLA it was created from: ids, names derived
 * from the application and the state the scheduler and net-manager write. Anything else is taken
 * for SLA content and goes into a copy or an export, so a new runtime field of the backend has to
 * be added here.
 */
export const SERVICE_RUNTIME_KEYS: ReadonlySet<string> = new Set([
  '_id',
  'microserviceID',
  'applicationID',
  'app_name',
  'app_ns',
  'service_name',
  'service_ns',
  'job_name',
  'image',
  'status',
  'status_detail',
  'instance_list',
  'next_instance_progressive_number',
  'RR_ip',
  'RR_ip_v6',
  'last_modified_timestamp',
]);

/** Response of `POST /service/`. */
export const serviceCreateResultSchema = z.looseObject({
  job_id: optionalString,
  /** One entry per created service; the ids are not part of the response, see `job_id`. */
  deployed_services: list(
    z.looseObject({ service_name: optionalString, status: z.number().optional() }),
  ),
  /** `message` is only present when the failure happened while informing net-manager. */
  failed_services: list(
    z.looseObject({
      service_name: optionalString,
      message: optionalString,
      status: z.number().optional(),
    }),
  ),
});

export type ServiceCreateResult = z.infer<typeof serviceCreateResultSchema>;
