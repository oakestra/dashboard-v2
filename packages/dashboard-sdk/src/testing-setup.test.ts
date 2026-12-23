import { getConfig } from '@testing-library/react';
import { expect, it } from 'vitest';

import './testing-setup';

it('gives async queries more time than a loaded CI machine needs for a lazy page', () => {
  expect(getConfig().asyncUtilTimeout).toBe(10_000);
});
