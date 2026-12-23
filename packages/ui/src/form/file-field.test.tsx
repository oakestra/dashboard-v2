import { createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { FileField, type FileFieldProps } from './file-field';
import { Form, FormSaveBar } from './form';
import { useSchemaForm } from './schema-form';

const schema = z.object({
  key: z
    .file()
    .nullable()
    .transform((file, ctx) => {
      if (file) return file;
      ctx.addIssue('Choose the key file.');
      return z.NEVER;
    }),
});

function KeyForm({
  onSubmit = () => {},
  readOnly,
  ...props
}: Partial<FileFieldProps> & {
  onSubmit?: (values: { key: File }) => unknown;
  readOnly?: boolean;
}) {
  const form = useSchemaForm({ schema, defaultValues: { key: null }, onSubmit });
  return (
    <Form form={form} readOnly={readOnly}>
      <FileField name="key" label="Private key" {...props} />
      <FormSaveBar mode="create" submitLabel="Add" />
    </Form>
  );
}

const file = (name: string, content = 'secret', type = '') => new File([content], name, { type });
const box = () => document.querySelector<HTMLElement>('[data-slot="file-field"]')!;
const drop = (...files: File[]) =>
  fireEvent.drop(box(), { dataTransfer: { types: ['Files'], files } });

describe('FileField', () => {
  it('holds the chosen file, which is read on submit', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<KeyForm onSubmit={onSubmit} />);
    await user.upload(screen.getByLabelText('Private key'), file('id.pem'));

    expect(screen.getByText('id.pem')).toBeInTheDocument();
    expect(screen.getByLabelText('Private key')).toHaveAccessibleDescription('id.pem 6 B');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    const { key } = onSubmit.mock.calls[0]![0] as { key: File };
    expect(key).toBeInstanceOf(File);
    expect(key.name).toBe('id.pem');
  });

  it('removes the file and keeps the focus in the field', async () => {
    const user = userEvent.setup();
    render(<KeyForm />);
    await user.upload(screen.getByLabelText('Private key'), file('id.pem'));
    await user.click(screen.getByRole('button', { name: 'Remove id.pem' }));

    expect(screen.queryByText('id.pem')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Private key')).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose the key file.');
    expect(screen.getByLabelText('Private key')).toBeInvalid();
  });

  it('refuses an empty or too large file and keeps the one before', async () => {
    const user = userEvent.setup();
    render(<KeyForm maxBytes={1024} />);
    const input = screen.getByLabelText('Private key');
    expect(input).toHaveAccessibleDescription('At most 1 KB');

    await user.upload(input, file('empty.pem', ''));
    expect(await screen.findByRole('alert')).toHaveTextContent('empty.pem is empty.');

    await user.upload(input, file('id.pem', 'x'.repeat(1024)));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());

    await user.upload(input, file('dump.pem', 'x'.repeat(1025)));
    expect(await screen.findByRole('alert')).toHaveTextContent('dump.pem is larger than 1 KB.');
    expect(screen.getByText('id.pem')).toBeInTheDocument();
  });

  it('takes a dropped file and checks its type', async () => {
    render(<KeyForm accept=".pem, image/*" />);
    drop(file('notes.txt', 'x', 'text/plain'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'notes.txt has the wrong type. Choose .pem, image/*.',
    );
    drop(file('a.pem'), file('b.pem'));
    expect(await screen.findByText('Drop one file at a time.')).toBeInTheDocument();

    drop(file('ID.PEM'));
    expect(await screen.findByText('ID.PEM')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    drop(file('scan', 'x', 'image/png'));
    expect(await screen.findByText('scan')).toBeInTheDocument();
  });

  it('marks the drop target while a file is over it, and leaves dragged text alone', () => {
    render(<KeyForm />);
    fireEvent.dragOver(box(), { dataTransfer: { types: ['text/plain'] } });
    expect(box()).not.toHaveAttribute('data-dragging');
    fireEvent.dragOver(box(), { dataTransfer: { types: ['Files'] } });
    expect(box()).toHaveAttribute('data-dragging');
    fireEvent.dragLeave(box());
    expect(box()).not.toHaveAttribute('data-dragging');
  });

  it('takes nothing while disabled, but keeps the browser from opening the file', () => {
    render(<KeyForm disabled />);
    expect(screen.getByLabelText('Private key')).toBeDisabled();
    const over = createEvent.dragOver(box(), { dataTransfer: { types: ['Files'] } });
    fireEvent(box(), over);
    expect(over.defaultPrevented).toBe(true);
    drop(file('id.pem'));
    expect(screen.queryByText('id.pem')).not.toBeInTheDocument();
  });
});
