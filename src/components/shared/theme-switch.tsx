'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ThemePreference } from '@/hooks/use-theme';

export const themeOptions: { id: ThemePreference; label: string; icon: LucideIcon }[] = [
  { id: 'light', label: 'Light', icon: Sun }, { id: 'dark', label: 'Dark', icon: Moon }, { id: 'system', label: 'System', icon: Monitor },
];
export function ThemeSwitch({ value, onChange, compact }: { value: ThemePreference; onChange: (theme: ThemePreference) => void; compact?: boolean }) {
  return <div className="segmented" role="group" aria-label="Color theme">
    {themeOptions.map(({ id, label, icon: Icon }) => <button key={id} aria-pressed={value === id} onClick={() => onChange(id)} title={label + ' theme'} aria-label={label + ' theme'}>
      <Icon size={15} />{!compact && <span className="theme-label">{label}</span>}
    </button>)}
  </div>;
}
