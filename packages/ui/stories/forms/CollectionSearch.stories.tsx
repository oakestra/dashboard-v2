import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { CollectionSearch, useDebouncedValue, useSearchText } from '../../src';

const meta = {
  title: 'Forms/CollectionSearch',
  component: CollectionSearch,
  args: {
    label: 'clusters',
    placeholder: 'Search clusters',
    value: '',
    onValueChange: () => {},
  },
} satisfies Meta<typeof CollectionSearch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return <CollectionSearch {...args} value={value} onValueChange={setValue} />;
  },
};

/**
 * With the text held in a search param, `useSearchText` keeps what was typed while the URL catches
 * up. The "URL" here answers 300 ms late, like a router applying a location change.
 */
export const BoundToUrl: Story = {
  render: function Render(args) {
    const [query, setQuery] = useState('');
    const [text, setText] = useSearchText(query, (next) => {
      setTimeout(() => setQuery(next), 300);
    });
    return (
      <div className="flex flex-col gap-2">
        <CollectionSearch {...args} value={text} onValueChange={setText} />
        <p className="text-xs text-muted-foreground">
          ?q=<span className="font-mono">{query}</span>
        </p>
      </div>
    );
  },
};

/** A search the backend answers waits with `useDebouncedValue` until the typing pauses. */
export const Debounced: Story = {
  render: function Render(args) {
    const [text, setText] = useState('');
    const query = useDebouncedValue(text, 300);
    return (
      <div className="flex flex-col gap-2">
        <CollectionSearch {...args} value={text} onValueChange={setText} />
        <p className="text-xs text-muted-foreground">
          Searched for: <span className="font-mono">{query}</span>
        </p>
      </div>
    );
  },
};
