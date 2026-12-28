import type { SecretChange } from '@oakestra/ui';
import { z } from 'zod';

/** The value of a `SecretField` with `stored`, as a part of the form's schema. */
const secretChangeSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('keep') }),
  z.object({ action: z.literal('replace'), value: z.string().min(1, 'Enter a value.') }),
  z.object({ action: z.literal('clear') }),
]) satisfies z.ZodType<SecretChange>;

export { secretChangeSchema };
