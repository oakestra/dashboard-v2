import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ConfirmDialog } from './confirm-dialog';

const base = { open: true, onOpenChange: () => {}, onConfirm: () => {}, title: 'Delete pool?' };

describe('ConfirmDialog', () => {
  it('shows the pending label on the disabled confirm button', () => {
    render(<ConfirmDialog {...base} confirmLabel="Delete" pending pendingLabel="Deleting..." />);
    expect(screen.getByRole('button', { name: 'Deleting...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });

  it('renders the failure reason and keeps the action available', () => {
    render(<ConfirmDialog {...base} confirmLabel="Delete" error="The pool still has runners." />);
    expect(screen.getByRole('alert')).toHaveTextContent('The pool still has runners.');
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
  });
});
