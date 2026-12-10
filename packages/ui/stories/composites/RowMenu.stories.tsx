import type { Meta, StoryObj } from '@storybook/react-vite';

import { DropdownMenuItem, RowMenu, RowMenuItem } from '../../src';

const meta = {
  title: 'Composites/RowMenu',
  component: RowMenu,
  args: {
    label: 'Actions for shop',
    children: (
      <>
        <DropdownMenuItem>Edit</DropdownMenuItem>
        <DropdownMenuItem variant="destructive">Delete</DropdownMenuItem>
      </>
    ),
  },
} satisfies Meta<typeof RowMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const PageHeaderSize: Story = { args: { size: 'icon', label: 'More actions' } };

export const DisabledWithReason: Story = {
  args: {
    children: (
      <>
        <DropdownMenuItem>Edit</DropdownMenuItem>
        <RowMenuItem variant="destructive" disabled disabledReason="Undeploy its services first">
          Delete
        </RowMenuItem>
      </>
    ),
  },
};
