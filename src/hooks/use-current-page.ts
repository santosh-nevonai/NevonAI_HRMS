'use client';

import { usePathname } from 'next/navigation';
import { homePage, pageForPath } from '@/config/navigation';

/** Navigation entry for the current route (falls back to Home). */
export function useCurrentPage() {
  return pageForPath(usePathname()) ?? homePage;
}
