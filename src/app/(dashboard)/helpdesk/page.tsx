import { notFound } from 'next/navigation';

/* Hidden for the Phase 1 deployment (Phases 2–3). Restore the original below and its group in src/config/navigation.ts. */
// import { pageMetadata } from '@/config/navigation';
// import { Helpdesk } from '@/features/engagement/views';
// 
// export const metadata = pageMetadata('helpdesk');
// 
// export default function Page() {
//   return <Helpdesk />;
// }

export default function Page() {
  notFound();
}
