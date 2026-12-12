import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { Button } from './button';
import { DisabledReason } from './disabled-reason';
import { DropdownMenuItem } from './dropdown-menu';
import { RowMenu, RowMenuItem } from './row-menu';
import { TooltipProvider } from './tooltip';

describe('DisabledReason', () => {
  it('leaves the child alone without a reason', () => {
    const { container } = render(
      <DisabledReason>
        <Button>Deploy all</Button>
      </DisabledReason>,
    );
    expect(container.querySelector('[data-slot="disabled-reason"]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Deploy all' })).toBeEnabled();
  });

  it('makes the reason reachable by keyboard and screen readers', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <TooltipProvider>
        <DisabledReason reason="Every service already has an instance">
          <Button disabled>Deploy all</Button>
        </DisabledReason>
      </TooltipProvider>,
    );
    const wrapper = container.querySelector<HTMLElement>('[data-slot="disabled-reason"]')!;
    expect(wrapper).toHaveAttribute('tabindex', '0');
    expect(wrapper).toHaveAccessibleDescription('Every service already has an instance');

    await user.tab();
    expect(wrapper).toHaveFocus();
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Every service already has an instance',
    );
  });
});

describe('RowMenuItem', () => {
  it('shows why a disabled item cannot be chosen', async () => {
    const user = userEvent.setup();
    render(
      <RowMenu label="More actions">
        <RowMenuItem disabled disabledReason="Undeploy its services first">
          Delete
        </RowMenuItem>
        <DropdownMenuItem>Edit</DropdownMenuItem>
        <RowMenuItem disabledReason="Not shown while enabled">Rename</RowMenuItem>
      </RowMenu>,
    );
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    const item = await screen.findByRole('menuitem', { name: /Delete/ });
    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(item).toHaveTextContent('Undeploy its services first');
    expect(screen.getByRole('menuitem', { name: 'Rename' })).not.toHaveAttribute('aria-disabled');
    expect(screen.queryByText('Not shown while enabled')).not.toBeInTheDocument();
  });
});
