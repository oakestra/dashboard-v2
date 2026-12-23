import { MonitorIcon, MoonIcon, SunIcon, type LucideIcon } from 'lucide-react';

import type { ThemePreference } from '../../core/theme/theme';

/** The choices of the account menu and the command palette. */
export const THEME_OPTIONS: readonly {
  value: ThemePreference;
  label: string;
  icon: LucideIcon;
}[] = [
  { value: 'light', label: 'Light', icon: SunIcon },
  { value: 'dark', label: 'Dark', icon: MoonIcon },
  { value: 'system', label: 'System', icon: MonitorIcon },
];
