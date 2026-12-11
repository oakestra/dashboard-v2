import { PageMessage } from '@oakestra/ui';
import { SettingsIcon } from 'lucide-react';

import { StandaloneFrame } from './StandaloneFrame';

/** Rendered by bootstrap without router or providers, so it may only use plain components. */
export function ConfigErrorPage({ message }: { message: string }) {
  return (
    <StandaloneFrame>
      <PageMessage
        standalone
        role="alert"
        icon={<SettingsIcon />}
        tone="destructive"
        title="The dashboard is not configured correctly"
        className="pt-8 pb-0"
      >
        <p>
          The runtime configuration (<code className="font-mono text-foreground">/config.json</code>
          ) could not be loaded. Check the container environment variables, usually{' '}
          <code className="font-mono text-foreground">API_URL</code> or{' '}
          <code className="font-mono text-foreground">API_ADDRESS</code>.
        </p>
        <pre className="bg-muted text-foreground mt-4 max-h-64 overflow-auto rounded-lg border p-3 text-left font-mono text-xs whitespace-pre-wrap">
          {message}
        </pre>
      </PageMessage>
    </StandaloneFrame>
  );
}
