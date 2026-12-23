import { Button, PageMessage } from '@oakestra/ui';
import { RotateCwIcon, SettingsIcon, TriangleAlertIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { StandaloneFrame } from './StandaloneFrame';

/** What bootstrap was doing when it failed, which tells the operator where to look. */
export type StartupStep = 'config' | 'preset' | 'start';

const code = (text: string) => <code className="font-mono text-foreground">{text}</code>;

const MESSAGES: Record<StartupStep, { icon: ReactNode; title: string; hint: ReactNode }> = {
  config: {
    icon: <SettingsIcon />,
    title: 'The dashboard is not configured correctly',
    hint: (
      <>
        The runtime configuration ({code('/config.json')}) could not be loaded. Check the container
        environment variables, usually {code('API_URL')} or {code('API_ADDRESS')}.
      </>
    ),
  },
  preset: {
    icon: <SettingsIcon />,
    title: 'The deployment preset cannot be used',
    hint: (
      <>
        The configuration names a preset, but it could not be loaded or has mistakes. Check the file
        behind the container environment variable {code('PRESET_URL')}.
      </>
    ),
  },
  start: {
    icon: <TriangleAlertIcon />,
    title: 'The dashboard could not start',
    hint: 'The configuration was loaded, but starting the dashboard failed.',
  },
};

/** Rendered by bootstrap without router or providers, so it may only use plain components. */
export function ConfigErrorPage({ step, message }: { step: StartupStep; message: string }) {
  const { icon, title, hint } = MESSAGES[step];
  return (
    <StandaloneFrame>
      <PageMessage
        standalone
        role="alert"
        icon={icon}
        tone="destructive"
        title={title}
        className="pt-8 pb-0"
        actions={
          <Button onClick={() => window.location.reload()}>
            <RotateCwIcon aria-hidden />
            Reload page
          </Button>
        }
      >
        <p>{hint}</p>
        <pre className="bg-muted text-foreground mt-4 max-h-64 overflow-auto rounded-lg border p-3 text-left font-mono text-xs whitespace-pre-wrap">
          {message}
        </pre>
      </PageMessage>
    </StandaloneFrame>
  );
}
