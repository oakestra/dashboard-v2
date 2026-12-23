import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { Button, SectionCard, Step, StepList, type StepStatus } from '../../src';

const meta: Meta = {
  title: 'Data display/StepList',
  component: StepList,
  subcomponents: { Step },
  decorators: [
    (Story) => (
      <div className="w-[40rem] max-w-[calc(100vw-2rem)]">
        <Story />
      </div>
    ),
  ],
};

export default meta;

export const Default: StoryObj = {
  render: () => (
    <SectionCard title="Setup" description="Finish these steps to run jobs on Oakestra.">
      <StepList label="Setup steps">
        <Step status="done" title="Connect a cluster" description="edge-munich is connected." />
        <Step
          status="failed"
          title="Sign in to the registry"
          description="The registry refused the token."
          action={
            <Button size="sm" variant="outline">
              Change the token
            </Button>
          }
        />
        <Step
          status="todo"
          title="Create a pool"
          description="A pool says how many jobs run at the same time."
          action={<Button size="sm">Create a pool</Button>}
        />
      </StepList>
    </SectionCard>
  ),
};

const STEPS: { id: string; status: StepStatus; title: string; text: string; optional?: true }[] = [
  { id: 'cluster', status: 'done', title: 'Connect a cluster', text: 'edge-munich is connected.' },
  { id: 'engine', status: 'active', title: 'Start an engine', text: 'Downloading the model.' },
  { id: 'key', status: 'todo', title: 'Create an API key', text: 'Each client needs its own.' },
  { id: 'people', status: 'todo', title: 'Invite people', text: 'Or do it later.', optional: true },
];

/** The first open step is picked by the page, the component only draws. */
export const Collapsible: StoryObj = {
  render: function Render() {
    const first = STEPS.find((step) => step.status !== 'done')?.id;
    const [toggled, setToggled] = useState<Record<string, boolean>>({});
    return (
      <SectionCard title="Get started">
        <StepList label="Setup steps" done={1} total={3}>
          {STEPS.map(({ id, text, ...step }) => (
            <Step
              key={id}
              {...step}
              description={text}
              action={step.status === 'todo' ? <Button size="sm">{step.title}</Button> : undefined}
              open={toggled[id] ?? id === first}
              onOpenChange={(open) => setToggled((all) => ({ ...all, [id]: open }))}
            />
          ))}
          <Step status="blocked" title="Send a request" description="Needs a running engine." />
        </StepList>
      </SectionCard>
    );
  },
};
