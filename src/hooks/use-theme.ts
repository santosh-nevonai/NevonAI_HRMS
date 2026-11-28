'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { THEME_KEY } from '@/constants/theme';

export type ThemePreference = 'light' | 'dark' | 'system';

const DARK_QUERY = '(prefers-color-scheme: dark)';
const listeners = new Set<() => void>();

function readPreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    return stored === 'light' || stored === 'dark' ? stored : 'system';
  } catch {
    return 'system';
  }
}

/** Re-renders on our own changes, on OS theme changes and on changes made in other tabs. */
function subscribe(onChange: () => void) {
  listeners.add(onChange);
  const media = window.matchMedia(DARK_QUERY);
  media.addEventListener('change', onChange);
  window.addEventListener('storage', onChange);
  return () => {
    listeners.delete(onChange);
    media.removeEventListener('change', onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** Light / dark / system preference, persisted per browser and kept in sync with the OS setting. */
export function useTheme() {
  const preference = useSyncExternalStore(subscribe, readPreference, () => 'system' as ThemePreference);
  const systemDark = useSyncExternalStore(subscribe, () => window.matchMedia(DARK_QUERY).matches, () => false);
  const resolved: 'light' | 'dark' = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;

  // Keep <html data-theme> in step (the boot script in the root layout sets it before first paint).
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolved;
    root.dataset.themePreference = preference;
  }, [resolved, preference]);

  const setTheme = useCallback((next: ThemePreference) => {
    try { localStorage.setItem(THEME_KEY, next); } catch {}
    listeners.forEach(listener => listener());
  }, []);

  return { preference, resolved, setTheme };
}
