import type { Meta, StoryObj } from '@storybook/react-vite';
import { BoxIcon, ChevronRightIcon } from 'lucide-react';

import {
  Button,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemGroup,
  ItemHeader,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
  MetaList,
  StatusBadge,
} from '../../src';

const meta = {
  title: 'Data display/Item',
  component: Item,
  argTypes: {
    variant: { control: 'inline-radio', options: ['default', 'outline', 'muted'] },
    size: { control: 'inline-radio', options: ['default', 'sm'] },
  },
  decorators: [
    (Story) => (
      <div className="w-[32rem] max-w-[calc(100vw-2rem)]">
        <Story />
      </div>
    ),
  ],
  render: (args) => (
    <Item {...args}>
      <ItemMedia variant="icon">
        <BoxIcon />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>shop</ItemTitle>
        <ItemDescription>Storefront and checkout services</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button size="sm" variant="outline">
          Open
        </Button>
      </ItemActions>
    </Item>
  ),
} satisfies Meta<typeof Item>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { variant: 'outline' } };

export const Small: Story = { args: { variant: 'outline', size: 'sm' } };

export const AsLinksInAGroup: Story = {
  render: () => (
    <ItemGroup className="overflow-hidden rounded-lg border bg-card shadow-xs">
      {['shop', 'ingest', 'archive'].map((name, index) => (
        <div key={name}>
          {index > 0 ? <ItemSeparator /> : null}
          <Item asChild size="sm" className="rounded-none">
            <a href={`#${name}`}>
              <ItemContent>
                <ItemTitle>{name}</ItemTitle>
                <MetaList size="xs">
                  <span>{index + 2} services</span>
                  <span>Updated {index + 1} h ago</span>
                </MetaList>
              </ItemContent>
              <StatusBadge tone={index === 1 ? 'warning' : 'success'}>
                {index === 1 ? 'Degraded' : 'Running'}
              </StatusBadge>
              <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
            </a>
          </Item>
        </div>
      ))}
    </ItemGroup>
  ),
};

export const WithHeaderAndFooter: Story = {
  render: (args) => (
    <Item variant="outline" {...args}>
      <ItemHeader>
        <ItemTitle>ingest-pipeline</ItemTitle>
        <StatusBadge tone="warning">Degraded</StatusBadge>
      </ItemHeader>
      <ItemContent>
        <ItemDescription>Collects sensor readings and forwards them to storage.</ItemDescription>
      </ItemContent>
      <ItemFooter>
        <MetaList size="xs">
          <span>3 services</span>
          <span>Updated 2 h ago</span>
        </MetaList>
        <Button size="sm" variant="outline">
          Open
        </Button>
      </ItemFooter>
    </Item>
  ),
};
