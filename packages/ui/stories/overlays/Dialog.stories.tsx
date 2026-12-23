import type { Meta, StoryObj } from '@storybook/react-vite';
import { useId } from 'react';

import {
  Button,
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
  Textarea,
} from '../../src';

const meta = {
  title: 'Overlays/Dialog',
  component: Dialog,
  render: function Render(args) {
    const id = useId();
    return (
      <Dialog {...args}>
        <DialogTrigger asChild>
          <Button>New application</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New application</DialogTitle>
            <DialogDescription>
              Services are added to the application after it was created.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
              <Input id={`${id}-name`} placeholder="video-analytics" />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-description`}>Description</FieldLabel>
              <Textarea id={`${id}-description`} />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  },
} satisfies Meta<typeof Dialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

// An open modal would cover the whole docs page, so this one only shows on its own canvas.
export const Open: Story = { tags: ['!autodocs'], args: { defaultOpen: true } };

/**
 * A tall form: `DialogBody` is the only part that scrolls, so the title and the buttons stay in
 * view. `size` picks the width (`sm`, `md`, `lg`, `xl`).
 */
export const LargeWithScrollingBody: Story = {
  tags: ['!autodocs'],
  args: { defaultOpen: true },
  render: function Render(args) {
    const id = useId();
    return (
      <Dialog {...args}>
        <DialogTrigger asChild>
          <Button>New pool</Button>
        </DialogTrigger>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>New pool</DialogTitle>
            <DialogDescription>Runners of a pool share one size and placement.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <FieldGroup>
              {Array.from({ length: 12 }, (_, index) => (
                <Field key={index}>
                  <FieldLabel htmlFor={`${id}-${index}`}>Option {index + 1}</FieldLabel>
                  <Input id={`${id}-${index}`} />
                </Field>
              ))}
            </FieldGroup>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button>Create pool</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  },
};

/** With `dismissible={false}` only the buttons close it, for content that would be lost. */
export const NotDismissible: Story = {
  tags: ['!autodocs'],
  args: { defaultOpen: true },
  render: (args) => (
    <Dialog {...args}>
      <DialogTrigger asChild>
        <Button>Create key</Button>
      </DialogTrigger>
      <DialogContent dismissible={false}>
        <DialogHeader>
          <DialogTitle>Key created</DialogTitle>
          <DialogDescription>It is shown only once.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button>Done</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
};
