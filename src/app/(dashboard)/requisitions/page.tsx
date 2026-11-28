import { notFound } from 'next/navigation';

/* Hidden for the Phase 1 deployment (Phases 2–3). Restore the original below and its group in src/config/navigation.ts. */
// import { pageMetadata } from '@/config/navigation';
// import { Requisitions } from '@/features/recruitment/views';
// 
// export const metadata = pageMetadata('requisitions');
// 
// export default function Page() {
//   return <Requisitions />;
// }

export default function Page() {
  notFound();
}
