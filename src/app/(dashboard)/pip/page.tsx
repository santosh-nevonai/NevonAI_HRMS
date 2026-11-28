import { notFound } from 'next/navigation';

/* Hidden for the Phase 1 deployment (Phases 2–3). Restore the original below and its group in src/config/navigation.ts. */
// import { pageMetadata } from '@/config/navigation';
// import { Pip } from '@/features/performance/views';
// 
// export const metadata = pageMetadata('pip');
// 
// export default function Page() {
//   return <Pip />;
// }

export default function Page() {
  notFound();
}
