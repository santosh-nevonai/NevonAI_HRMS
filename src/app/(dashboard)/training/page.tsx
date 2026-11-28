import { notFound } from 'next/navigation';

/* Hidden for the Phase 1 deployment (Phases 2–3). Restore the original below and its group in src/config/navigation.ts. */
// import { pageMetadata } from '@/config/navigation';
// import { Training } from '@/features/learning/views';
// 
// export const metadata = pageMetadata('training');
// 
// export default function Page() {
//   return <Training />;
// }

export default function Page() {
  notFound();
}
