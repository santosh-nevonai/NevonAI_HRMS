import { notFound } from 'next/navigation';

/* Hidden for the Phase 1 deployment (Phases 2–3). Restore the original below and its group in src/config/navigation.ts. */
// import { pageMetadata } from '@/config/navigation';
// import { Certifications } from '@/features/learning/views';
// 
// export const metadata = pageMetadata('certifications');
// 
// export default function Page() {
//   return <Certifications />;
// }

export default function Page() {
  notFound();
}
