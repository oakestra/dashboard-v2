import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { SectionCard } from './section-card';
import { Step, StepList } from './step-list';

describe('StepList', () => {
  it('is a named list that says the status of each step', () => {
    render(
      <SectionCard title="Setup">
        <StepList label="Setup steps">
          <Step status="done" title="Connect a cluster" />
          <Step status="failed" title="Create a pool" description="No access." />
          <Step status="todo" title="Invite people" optional action={<button>Invite</button>} />
        </StepList>
      </SectionCard>,
    );
    const steps = within(screen.getByRole('list', { name: 'Setup steps' })).getAllByRole(
      'listitem',
    );
    expect(steps).toHaveLength(3);
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([
      'Connect a cluster, done',
      'Create a pool, failed',
      'Invite people (optional), to do',
    ]);
    expect(steps[1]).toHaveTextContent('No access.');
    expect(within(steps[2]!).getByRole('button', { name: 'Invite' })).toBeVisible();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('shows how many steps are done', () => {
    render(
      <StepList label="Setup steps" done={1} total={4}>
        <Step status="done" title="Connect a cluster" />
      </StepList>,
    );
    const bar = screen.getByRole('progressbar', { name: 'Setup steps' });
    expect(bar).toHaveAttribute('aria-valuetext', '1 of 4 done');
    expect(screen.getByText('1/4 done')).toBeVisible();
  });
});

describe('Step', () => {
  function Collapsible() {
    const [open, setOpen] = useState(false);
    return (
      <StepList label="Setup steps">
        <Step
          status="todo"
          title="Create a key"
          description="Each client needs one."
          action={<button>Create</button>}
          open={open}
          onOpenChange={setOpen}
        >
          <p>One key per client.</p>
        </Step>
      </StepList>
    );
  }

  it('is collapsible with open and onOpenChange', async () => {
    const user = userEvent.setup();
    render(<Collapsible />);
    const toggle = screen.getByRole('button', { name: 'Create a key, to do' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Each client needs one.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create' })).not.toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const body = document.getElementById(toggle.getAttribute('aria-controls')!)!;
    expect(body).toHaveTextContent('Each client needs one.One key per client.Create');
  });
});
