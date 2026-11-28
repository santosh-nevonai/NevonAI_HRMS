import { notFound } from 'next/navigation';

/* Hidden for the Phase 1 deployment (Phases 2–3). Restore the original below and its group in src/config/navigation.ts. */
// import { pageMetadata } from '@/config/navigation';
// import { Promotions } from '@/features/performance/views';
// 
// export const metadata = pageMetadata('promotions');
// 
// export default function Page() {
//   return <Promotions />;
// }

export default function Page() {
  notFound();
}
