import type { InstalledAddon } from '@oakestra/api';
import { isTransitionalAddonStatus } from '@oakestra/api';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  DisabledReason,
  Fact,
  FactList,
  Separator,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Subsection,
  CopyButton,
} from '@oakestra/ui';
import { PowerOffIcon, SettingsIcon, Trash2Icon } from 'lucide-react';
import { Link } from 'react-router';

import type { AddonEntry } from '../../../core/addons/addon-registry';
import { useRetryAddon } from '../../../core/addons/addon-retry-context';
import { addonSettingsLink } from '../../../core/addons/addon-settings';
import { useSessionUser } from '../../../core/addons/addon-routes';
import { addonAction, type AddonAction } from '../addon-action';
import { AddonStatusBadge } from './AddonStatusBadge';
import { DashboardUiBadge, dashboardUiProblem } from './DashboardUiBadge';
import { DefinitionDetails } from './DefinitionDetails';
import { navItemKeys, NavItemKeys } from './NavItemKeys';

interface AddonDetailSheetProps {
  addon: InstalledAddon | undefined;
  uiEntry: AddonEntry | undefined;
  onClose: () => void;
  /** Installing for so long that it is probably stuck. */
  stuck: boolean;
  onAction: (action: AddonAction, addon: InstalledAddon) => void;
}

export function AddonDetailSheet({
  addon,
  uiEntry,
  onClose,
  stuck,
  onAction,
}: AddonDetailSheetProps) {
  const transitional = addon ? isTransitionalAddonStatus(addon.status) : false;
  const action = addon ? addonAction(addon, stuck) : undefined;
  const user = useSessionUser();
  const settingsLink = uiEntry ? addonSettingsLink(uiEntry, user) : null;
  const uiProblem = dashboardUiProblem(uiEntry);
  const retryUi = useRetryAddon();
  const canRetryUi = uiEntry?.state === 'failed' && !uiEntry.reloadRequired;
  const failedServices = addon?.status_details?.failed_services ?? [];

  return (
    <Sheet open={addon !== undefined} onOpenChange={(open) => !open && onClose()}>
      <SheetContent size="lg" data-testid="addon-detail">
        {addon ? (
          <>
            <SheetHeader>
              <SheetTitle className="flex flex-wrap items-center gap-2">
                {addon.name}
                <AddonStatusBadge status={addon.status} />
              </SheetTitle>
              <SheetDescription>{addon.description || 'No description'}</SheetDescription>
            </SheetHeader>
            <SheetBody className="space-y-4">
              <FactList labelWidth="sm">
                <Fact label="Services">
                  <span className="tabular-nums">{addon.services.length}</span>
                </Fact>
                <Fact label="Dashboard UI">
                  <DashboardUiBadge entry={uiEntry} />
                </Fact>
                {navItemKeys(uiEntry).length > 0 ? (
                  <Fact label="Nav item keys">
                    <NavItemKeys entry={uiEntry} />
                  </Fact>
                ) : null}
                <Fact label="Marketplace ID">
                  <span className="flex min-w-0 items-center gap-1">
                    <code className="truncate font-mono text-xs">{addon.marketplace_id}</code>
                    <CopyButton
                      value={addon.marketplace_id}
                      label="Copy marketplace ID"
                      size="icon-xs"
                    />
                  </span>
                </Fact>
              </FactList>

              {failedServices.length > 0 || uiProblem || addon.logs ? (
                <section className="space-y-3 border-t pt-4" aria-label="Problems">
                  {failedServices.length > 0 ? (
                    <Alert
                      variant={addon.status === 'failed' ? 'destructive' : 'warning'}
                      data-testid="failed-services"
                    >
                      <AlertTitle>Failed services</AlertTitle>
                      <AlertDescription>
                        <ul className="list-inside list-disc">
                          {failedServices.map((name) => (
                            <li key={name}>{name}</li>
                          ))}
                        </ul>
                      </AlertDescription>
                    </Alert>
                  ) : null}

                  {uiProblem ? (
                    <div className="space-y-2">
                      <p className="text-destructive text-sm break-words">
                        Dashboard UI: {uiProblem}
                      </p>
                      {retryUi && canRetryUi ? (
                        <Button
                          variant="outline"
                          size="sm"
                          aria-label={`Try again to load the dashboard UI of ${addon.name}`}
                          onClick={() => retryUi(uiEntry.name)}
                        >
                          Try again
                        </Button>
                      ) : null}
                    </div>
                  ) : null}

                  {addon.logs ? (
                    <Subsection
                      title="Logs"
                      actions={<CopyButton value={addon.logs} label="Copy logs" size="icon-xs" />}
                    >
                      {/* Focusable so keyboard users can scroll long logs. */}
                      <pre
                        className="bg-muted max-h-80 overflow-auto rounded-md p-3 font-mono text-xs whitespace-pre-wrap break-words"
                        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
                        tabIndex={0}
                        aria-label="Addon logs"
                        data-testid="addon-logs"
                      >
                        {addon.logs}
                      </pre>
                    </Subsection>
                  ) : null}
                </section>
              ) : null}

              <Separator />
              <DefinitionDetails
                services={addon.services}
                volumes={addon.volumes}
                networks={addon.networks}
                failingServices={failedServices}
              />
            </SheetBody>
            <SheetFooter>
              {settingsLink ? (
                <Button variant="outline" asChild>
                  <Link to={settingsLink.href}>
                    <SettingsIcon aria-hidden />
                    Open settings
                  </Link>
                </Button>
              ) : null}
              {action === 'remove' ? (
                <Button variant="outline" onClick={() => onAction(action, addon)}>
                  <Trash2Icon aria-hidden />
                  Remove addon
                </Button>
              ) : action === 'force-disable' ? (
                <Button variant="outline" onClick={() => onAction(action, addon)}>
                  <PowerOffIcon aria-hidden />
                  Disable anyway
                </Button>
              ) : (
                <DisabledReason
                  reason={transitional ? 'Wait until the current change has finished' : undefined}
                >
                  <Button
                    variant="outline"
                    disabled={transitional}
                    onClick={() => onAction('disable', addon)}
                  >
                    <PowerOffIcon aria-hidden />
                    Disable addon
                  </Button>
                </DisabledReason>
              )}
            </SheetFooter>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
