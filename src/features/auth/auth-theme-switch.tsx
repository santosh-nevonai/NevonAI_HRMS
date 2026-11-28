'use client';

import { ThemeSwitch } from '@/components/shared/theme-switch';
import { useHrms } from '@/providers/hrms-provider';

export function AuthThemeSwitch() {
  const { theme, setTheme } = useHrms();
  return <div className="auth-theme"><ThemeSwitch value={theme} onChange={setTheme} compact /></div>;
}
