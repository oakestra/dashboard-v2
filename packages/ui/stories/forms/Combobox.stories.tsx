import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Label,
  type Option,
} from '../../src';
import { Combobox, type ComboboxOption } from '../../src/combobox';

const teams = ['Edge', 'Cloud', 'Research', 'Operations'];
const users: Option[] = [
  'Alice Archer',
  'Bob Baker',
  'Carol Cook',
  'Dave Dyer',
  'Erin Eastwood',
  'Frank Fisher',
  'Grace Gardener',
  'Heidi Hunter',
  'Ivan Irving',
  'Judy Jones',
  'Kim Knight',
  'Liam Lawson',
].map((label, index) => ({
  value: `u${index}`,
  label,
  description: `${teams[index % teams.length]} team`,
  disabled: index === 2,
}));

const meta: Meta = {
  title: 'Forms/Combobox',
  component: Combobox,
  parameters: {
    docs: {
      description: {
        component:
          'Picks one of many with a search, from the `@oakestra/ui/combobox` subpath. In a form use `ComboboxField` from `@oakestra/ui/form`; for a handful of options use `OptionSelect`.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="w-72 max-w-[calc(100vw-2rem)]">
        <Story />
      </div>
    ),
  ],
};

export default meta;

function UserPicker({ initial = null, disabled }: { initial?: string | null; disabled?: boolean }) {
  const [value, setValue] = useState(initial);
  return (
    <Combobox
      label="User"
      placeholder="Select a user"
      emptyText="No such user"
      options={users}
      value={value}
      onValueChange={setValue}
      disabled={disabled}
    />
  );
}

export const Playground: StoryObj = { render: () => <UserPicker /> };

/** The user was deleted: the value is kept until somebody picks another one. */
export const UnknownValue: StoryObj = { render: () => <UserPicker initial="u99" /> };

export const Disabled: StoryObj = { render: () => <UserPicker initial="u1" disabled /> };

const repositories: ComboboxOption[] = [
  { value: 'empty', label: 'A new, empty repository', keywords: ['blank'] },
  { value: 'https://git.example.com/edge/robot.git', label: 'edge/robot', group: 'Edge team' },
  { value: 'https://git.example.com/edge/arm.git', label: 'edge/arm', group: 'Edge team' },
  { value: 'https://git.example.com/cloud/site.git', label: 'cloud/site', group: 'Cloud team' },
];

/** Options under headings, and any clone URL that is not in the list. */
export const GroupsAndCustom: StoryObj = {
  render: function Render() {
    const [value, setValue] = useState<string | null>(null);
    return (
      <Combobox
        label="Repository"
        placeholder="Select a repository"
        searchPlaceholder="Search or paste a clone URL"
        options={repositories}
        value={value}
        onValueChange={setValue}
        allowCustom={(text) =>
          text.startsWith('https://') ? undefined : 'Another repository needs an https:// URL.'
        }
      />
    );
  },
};

/** Each pause in typing asks the backend, and a new search aborts the one before it. */
export const LoadOptions: StoryObj = {
  render: function Render() {
    const [value, setValue] = useState<string | null>(null);
    return (
      <Combobox
        label="User"
        placeholder="Select a user"
        value={value}
        onValueChange={setValue}
        loadOptions={async (query) => {
          await new Promise((resolve) => setTimeout(resolve, 600));
          if (query === 'error') throw new Error('The backend did not answer (504).');
          return users.filter((user) => user.label.toLowerCase().includes(query.toLowerCase()));
        }}
      />
    );
  },
};

export const InDialog: StoryObj = {
  tags: ['!autodocs'],
  render: () => (
    <Dialog defaultOpen>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Add member</DialogTitle>
          <DialogDescription>The user can then see every application.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="grid gap-2">
            <Label>User</Label>
            <UserPicker />
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  ),
};
