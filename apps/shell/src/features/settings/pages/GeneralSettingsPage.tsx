import { EmptyState, LinkList, LinkListItem, SectionCard } from '@oakestra/ui';
import { SlidersHorizontalIcon } from 'lucide-react';

import { useAddonSettingsLinks } from '../../../core/addons/addon-settings';

/**
 * Settings of the platform itself, and the way to each addon's settings. Addons have no slot
 * here: their settings live on their own page, this page only lists where (the `settings` of the
 * addon definition). Preferences of one person (the theme) belong in the account menu, not here.
 */
export function GeneralSettingsPage() {
  const addonLinks = useAddonSettingsLinks();

  if (addonLinks.length === 0) {
    return (
      <EmptyState
        icon={<SlidersHorizontalIcon />}
        title="No platform settings yet"
        description="Settings that apply to everyone on this dashboard will appear here. Your theme is in the account menu."
        className="rounded-lg border border-dashed"
      />
    );
  }

  return (
    <SectionCard
      title="Addon settings"
      description="Each addon keeps its settings on its own page."
      flush
    >
      <LinkList className="rounded-none border-0" data-testid="addon-settings-links">
        {addonLinks.map((link) => (
          <LinkListItem
            key={link.addonId}
            href={link.href}
            title={link.label}
            description={link.description}
            className="px-5"
          />
        ))}
      </LinkList>
    </SectionCard>
  );
}
