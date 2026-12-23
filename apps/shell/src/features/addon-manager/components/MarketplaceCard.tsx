import {
  isTransitionalAddonStatus,
  type InstalledAddon,
  type MarketplaceAddon,
} from '@oakestra/api';
import {
  Badge,
  Button,
  Card,
  CardAction,
  CardHeader,
  DisabledReason,
  DropdownMenuItem,
  plural,
  stretchedLinkClassName,
  RowMenu,
  cn,
  rowHoverClassName,
} from '@oakestra/ui';
import { DownloadIcon, LoaderCircleIcon, SettingsIcon, Trash2Icon } from 'lucide-react';
import { Link } from 'react-router';

import { installedAddonLink } from '../paths';
import { AddonStatusBadge } from './AddonStatusBadge';

interface MarketplaceCardProps {
  addon: MarketplaceAddon;
  /** The installed record of this definition, if any. */
  installed: InstalledAddon | undefined;
  installing: boolean;
  /**
   * Why installing is off: while the installed list is unknown a double install would slip by.
   * Undefined when it is possible.
   */
  installBlockedReason: string | undefined;
  onInstall: () => void;
  onDetails: () => void;
  onDelete: () => void;
}

export function MarketplaceCard({
  addon,
  installed,
  installing,
  installBlockedReason,
  onInstall,
  onDetails,
  onDelete,
}: MarketplaceCardProps) {
  const busy =
    installing || (installed !== undefined && isTransitionalAddonStatus(installed.status));

  return (
    <Card
      data-testid={`marketplace-card-${addon.name}`}
      className={cn(rowHoverClassName, 'h-full gap-3')}
    >
      <CardHeader>
        <div className="min-w-0">
          <button
            type="button"
            aria-label={`Details of ${addon.name}`}
            className={`block max-w-full cursor-pointer truncate font-semibold ${stretchedLinkClassName}`}
            onClick={onDetails}
          >
            {addon.name}
          </button>
          <div className="text-muted-foreground text-xs tabular-nums">
            {plural(addon.services.length, 'service')}
          </div>
        </div>
        <CardAction className="relative z-10">
          <RowMenu label={`More actions for ${addon.name}`}>
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2Icon aria-hidden />
              Delete from marketplace
            </DropdownMenuItem>
          </RowMenu>
        </CardAction>
      </CardHeader>
      <p className="text-muted-foreground line-clamp-2 min-h-10 px-5 text-sm">
        {addon.description || 'No description'}
      </p>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {installed ? <AddonStatusBadge status={installed.status} /> : null}
          {addon.ui ? <Badge variant="secondary">Dashboard UI</Badge> : null}
        </div>
        <div className="relative z-10 ml-auto shrink-0">
          {installed ? (
            <Button size="sm" variant="outline" asChild>
              <Link to={installedAddonLink(installed._id)} aria-label={`Manage ${addon.name}`}>
                <SettingsIcon aria-hidden />
                Manage
              </Link>
            </Button>
          ) : (
            <DisabledReason reason={installing ? undefined : installBlockedReason}>
              <Button
                size="sm"
                variant="outline"
                disabled={busy || installBlockedReason !== undefined}
                onClick={onInstall}
                aria-label={`Install ${addon.name}`}
              >
                {installing ? (
                  <LoaderCircleIcon className="animate-spin" aria-hidden />
                ) : (
                  <DownloadIcon aria-hidden />
                )}
                {installing ? 'Installing' : 'Install'}
              </Button>
            </DisabledReason>
          )}
        </div>
      </div>
    </Card>
  );
}
