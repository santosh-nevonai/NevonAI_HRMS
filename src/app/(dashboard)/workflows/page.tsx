import { notFound } from 'next/navigation';

/* Hidden for the Phase 1 deployment (Phases 2–3). Restore the original below and its group in src/config/navigation.ts. */
// import { pageMetadata } from '@/config/navigation';
// import { Workflows } from '@/features/administration/views';
// 
// export const metadata = pageMetadata('workflows');
// 
// export default function Page() {
//   return <Workflows />;
// }

export default function Page() {
  notFound();
}
