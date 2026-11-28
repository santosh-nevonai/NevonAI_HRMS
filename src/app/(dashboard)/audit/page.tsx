import { notFound } from 'next/navigation';

/* Hidden for the Phase 1 deployment (Phases 2–3). Restore the original below and its group in src/config/navigation.ts. */
// import { pageMetadata } from '@/config/navigation';
// import { Audit } from '@/features/compliance/views';
// 
// export const metadata = pageMetadata('audit');
// 
// export default function Page() {
//   return <Audit />;
// }

export default function Page() {
  notFound();
}
