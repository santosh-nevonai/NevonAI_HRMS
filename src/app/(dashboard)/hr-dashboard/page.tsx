import { notFound } from 'next/navigation';

/* Hidden for the Phase 1 deployment (Phases 2–3). Restore the original below and its group in src/config/navigation.ts. */
// import { pageMetadata } from '@/config/navigation';
// import { Dashboard } from '@/features/analytics/views';
// 
// export const metadata = pageMetadata('hr-dashboard');
// 
// export default function Page() {
//   return <Dashboard />;
// }

export default function Page() {
  notFound();
}
