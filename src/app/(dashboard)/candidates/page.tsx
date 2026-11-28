import { notFound } from 'next/navigation';

/* Hidden for the Phase 1 deployment (Phases 2–3). Restore the original below and its group in src/config/navigation.ts. */
// import { pageMetadata } from '@/config/navigation';
// import { Candidates } from '@/features/recruitment/views';
// 
// export const metadata = pageMetadata('candidates');
// 
// export default function Page() {
//   return <Candidates />;
// }

export default function Page() {
  notFound();
}
