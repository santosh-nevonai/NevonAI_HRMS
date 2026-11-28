'use client';

import type { ReactNode } from 'react';
import { HrmsProvider } from './hrms-provider';

/** Every client-side provider the app needs, composed once for the root layout. */
export function AppProviders({ children }: { children: ReactNode }) {
  return <HrmsProvider>{children}</HrmsProvider>;
}
