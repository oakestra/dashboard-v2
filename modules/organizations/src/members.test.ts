import type { Organization } from '@oakestra/api';
import { describe, expect, it } from 'vitest';

import { applyMemberChange, deletionBlock, removalBlock } from './members';

const org = (name: string, members: Record<string, string[]>): Organization => ({
  _id: name,
  name,
  member: Object.entries(members).map(([user_id, roles]) => ({ user_id, roles })),
});

describe('member guards', () => {
  it('never lets someone remove themselves', () => {
    const edge = org('edge', { a: ['Admin'], b: ['Admin'] });
    expect(removalBlock(edge, edge.member[0]!, true)).toMatch(/yourself/);
    expect(removalBlock(edge, edge.member[0]!, false)).toBeNull();
  });

  it('keeps one Admin in the root organization', () => {
    const root = org('root', { a: ['Admin'], b: ['Application_Provider'] });
    expect(removalBlock(root, root.member[0]!, false)).toMatch(/at least one Admin/);
    expect(removalBlock(root, root.member[1]!, false)).toBeNull();
  });

  it('blocks deleting the organization of the session', () => {
    const edge = org('edge', {});
    expect(deletionBlock(edge, 'edge')).toMatch(/logged in to this organization/);
    expect(deletionBlock(edge, 'root')).toBeNull();
    expect(deletionBlock(edge, undefined)).toBeNull();
  });
});

describe('applyMemberChange', () => {
  const root = org('root', { a: ['Admin'], b: ['Application_Provider'] });

  it('changes only the member it names', () => {
    expect(applyMemberChange(root, { kind: 'add', userId: 'c', roles: ['Admin'] })).toEqual([
      ...root.member,
      { user_id: 'c', roles: ['Admin'] },
    ]);
    expect(applyMemberChange(root, { kind: 'set-roles', userId: 'b', roles: [] })).toEqual([
      root.member[0],
      { user_id: 'b', roles: [] },
    ]);
    expect(applyMemberChange(root, { kind: 'remove', userId: 'b' })).toEqual([root.member[0]]);
  });

  it('refuses what the current list no longer allows', () => {
    expect(() => applyMemberChange(root, { kind: 'add', userId: 'b', roles: [] })).toThrow(
      /already a member/,
    );
    expect(() => applyMemberChange(root, { kind: 'set-roles', userId: 'x', roles: [] })).toThrow(
      /no longer a member/,
    );
    expect(() => applyMemberChange(root, { kind: 'set-roles', userId: 'a', roles: [] })).toThrow(
      /at least one Admin/,
    );
    expect(() => applyMemberChange(root, { kind: 'remove', userId: 'a' })).toThrow(
      /at least one Admin/,
    );
  });
});
