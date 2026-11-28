import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/app-shell';

/** Signed-in area. src/proxy.ts redirects visitors without a session to /login before this renders. */
export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
