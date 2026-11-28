import { notFound } from 'next/navigation';

/* Hidden for the Phase 1 deployment (Phases 2–3). Restore the original below and its group in src/config/navigation.ts. */
// import { pageMetadata } from '@/config/navigation';
// import { ReportBuilder } from '@/features/analytics/views';
// 
// export const metadata = pageMetadata('report-builder');
// 
// export default function Page() {
//   return <ReportBuilder />;
// }

export default function Page() {
  notFound();
}
