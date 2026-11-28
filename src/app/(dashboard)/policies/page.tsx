import { notFound } from 'next/navigation';

/* Hidden for the Phase 1 deployment (Phases 2–3). Restore the original below and its group in src/config/navigation.ts. */
// import { pageMetadata } from '@/config/navigation';
// import { Policies } from '@/features/compliance/views';
// 
// export const metadata = pageMetadata('policies');
// 
// export default function Page() {
//   return <Policies />;
// }

export default function Page() {
  notFound();
}
