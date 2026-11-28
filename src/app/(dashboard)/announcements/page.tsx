import { notFound } from 'next/navigation';

/* Hidden for the Phase 1 deployment (Phases 2–3). Restore the original below and its group in src/config/navigation.ts. */
// import { pageMetadata } from '@/config/navigation';
// import { Announcements } from '@/features/engagement/views';
// 
// export const metadata = pageMetadata('announcements');
// 
// export default function Page() {
//   return <Announcements />;
// }

export default function Page() {
  notFound();
}
