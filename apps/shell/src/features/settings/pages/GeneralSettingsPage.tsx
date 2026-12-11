import { EmptyState } from '@oakestra/ui';
import { SlidersHorizontalIcon } from 'lucide-react';

/**
 * Settings of the platform itself. Addons have no slot and no link here: their settings live on
 * their own page, which the addon manager and the command palette link to. Preferences of one
 * person (the theme) belong in the account menu.
 */
export function GeneralSettingsPage() {
  return (
    <EmptyState
      icon={<SlidersHorizontalIcon />}
      title="No platform settings yet"
      description="Settings that apply to everyone on this dashboard will appear here. Your theme is in the account menu."
      framed
    />
  );
}
