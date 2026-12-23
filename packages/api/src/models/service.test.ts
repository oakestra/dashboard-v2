import { describe, expect, it, vi } from 'vitest';

import samples from '../__fixtures__/backend-samples.json' with { type: 'json' };
import { clusterSchema } from './cluster.ts';
import { SERVICE_RUNTIME_KEYS, serviceSchema } from './service.ts';
import { slaMicroserviceSchema } from './sla.ts';

describe('SERVICE_RUNTIME_KEYS', () => {
  it('covers a real stored service together with the SLA fields', () => {
    const known = new Set([...SERVICE_RUNTIME_KEYS, ...Object.keys(slaMicroserviceSchema.shape)]);
    for (const sample of [samples.service_with_instances, samples.service_without_instances]) {
      expect(Object.keys(sample).filter((key) => !known.has(key))).toEqual([]);
    }
  });

  it('has no SLA field except the id the backend assigns', () => {
    const shared = Object.keys(slaMicroserviceSchema.shape).filter((key) =>
      SERVICE_RUNTIME_KEYS.has(key),
    );
    expect(shared).toEqual(['microserviceID']);
  });
});

describe('malformed service fields', () => {
  it('drop the entry they are in and keep the service', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const service = serviceSchema.parse({
      ...samples.service_with_instances,
      cmd: ['serve', 8080],
      constraints: [{ type: 'direct', cluster: 'a' }, {}],
      instance_list: [{ instance_number: 0 }, { instance_number: 'x' }],
      environment: 'A=1',
    });
    expect(service).toMatchObject({
      cmd: ['serve', '8080'],
      constraints: [{ type: 'direct', cluster: 'a' }],
      environment: [],
    });
    expect(service.instance_list).toHaveLength(1);
  });
});

describe('GPU figures of a cluster', () => {
  it('are optional, null counts as not reported', () => {
    const parse = (extra: object) => clusterSchema.parse({ ...samples.cluster, ...extra });
    expect(parse({ vgpus: 2, gpu_vram_free: [24000, '8000.5'] })).toMatchObject({
      vgpus: 2,
      gpu_vram_free: [24000, 8000.5],
    });
    expect(parse({ gpu_vram_free: null }).gpu_vram_free).toBeUndefined();
  });
});
