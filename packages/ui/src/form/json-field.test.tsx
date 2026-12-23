import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { SettingsForm } from './form';
import { JsonField } from './json-field';
import { parseJson } from './parse-json';
import { useSchemaForm } from './schema-form';

const schema = z.object({
  config: z.string().transform((text, ctx) => {
    const parsed = parseJson(text);
    if (parsed.ok) return parsed.value;
    ctx.addIssue(parsed.error.message);
    return z.NEVER;
  }),
});

function ConfigForm({
  onSubmit = () => {},
  readOnly,
}: {
  onSubmit?: (values: { config: unknown }) => unknown;
  readOnly?: boolean;
}) {
  const form = useSchemaForm({ schema, values: { config: '{ "port": 80 }' }, onSubmit });
  return (
    <SettingsForm form={form} readOnly={readOnly}>
      <JsonField name="config" label="Configuration" />
    </SettingsForm>
  );
}

describe('JsonField', () => {
  it('keeps the text as typed and hands the parsed value to the submit', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<ConfigForm onSubmit={onSubmit} />);
    const input = screen.getByLabelText('Configuration');

    await user.clear(input);
    await user.click(input);
    await user.paste('{\n  "port": 81,\n}');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('This is not valid JSON (line 3, column 1).')).toBeVisible();
    expect(input).toHaveValue('{\n  "port": 81,\n}');
    expect(input).toBeInvalid();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.clear(input);
    await user.click(input);
    await user.paste('{ "port": 81 }');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ config: { port: 81 } }));
  });

  it('shows the text in a read-only form', () => {
    render(<ConfigForm readOnly />);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByText('{ "port": 80 }')).toBeInTheDocument();
  });
});
