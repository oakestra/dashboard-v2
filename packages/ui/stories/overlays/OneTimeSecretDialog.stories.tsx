import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { Button, CodeBlock, OneTimeSecretDialog } from '../../src';

const meta: Meta = {
  title: 'Overlays/OneTimeSecretDialog',
  component: OneTimeSecretDialog,
};

export default meta;

/** Escape and a click beside the dialog do nothing: the key could not be shown again. */
export const Default: StoryObj = {
  render: function Render() {
    const [key, setKey] = useState<string | null>(null);
    return (
      <>
        <Button onClick={() => setKey('oak_live_4f9c2a71d0e84b5c9a3e')}>Create key</Button>
        <OneTimeSecretDialog
          open={key !== null}
          onClose={() => setKey(null)}
          title="API key laptop created"
          description="Paste it into the client's configuration."
          label="API key"
          value={key ?? ''}
        >
          <CodeBlock title="Try it" language="sh" code="oak login --key-stdin" />
        </OneTimeSecretDialog>
      </>
    );
  },
};
