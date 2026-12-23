import { describe, expect, it } from 'vitest';

import { adminCount, lastAdminBlock, type Organization } from './organization.ts';

const org = (name: string, members: Record<string, string[]>): Organization => ({
  _id: name,
  name,
  member: Object.entries(members).map(([user_id, roles]) => ({ user_id, roles })),
});

describe('lastAdminBlock', () => {
  it('keeps one Admin in the root organization', () => {
    const root = org('root', { a: ['Admin'], b: ['Application_Provider'] });
    expect(adminCount(root)).toBe(1);
    expect(lastAdminBlock(root, 'a', [])).toMatch(/at least one Admin/);
    expect(lastAdminBlock(root, 'a', ['Application_Provider'])).toMatch(/at least one Admin/);
    expect(lastAdminBlock(root, 'a', ['Admin', 'Application_Provider'])).toBeNull();
    expect(lastAdminBlock(root, 'b', [])).toBeNull();
  });

  it('allows it while another Admin is left', () => {
    const root = org('root', { a: ['Admin'], b: ['Admin'] });
    expect(lastAdminBlock(root, 'a', [])).toBeNull();
  });

  it('ignores users outside the organization and every other organization', () => {
    expect(lastAdminBlock(org('root', { a: ['Admin'] }), 'x', [])).toBeNull();
    expect(lastAdminBlock(org('edge', { a: ['Admin'] }), 'a', [])).toBeNull();
  });
});
