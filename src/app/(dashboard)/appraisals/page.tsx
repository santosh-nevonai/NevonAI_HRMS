import { notFound } from 'next/navigation';

/* Hidden for the Phase 1 deployment (Phases 2–3). Restore the original below and its group in src/config/navigation.ts. */
// import { pageMetadata } from '@/config/navigation';
// import { Appraisals } from '@/features/performance/views';
// 
// export const metadata = pageMetadata('appraisals');
// 
// export default function Page() {
//   return <Appraisals />;
// }

export default function Page() {
  notFound();
}
