import { notFound } from 'next/navigation';

/* Hidden for the Phase 1 deployment (Phases 2–3). Restore the original below and its group in src/config/navigation.ts. */
// import { pageMetadata } from '@/config/navigation';
// import { PayrollCost } from '@/features/analytics/views';
// 
// export const metadata = pageMetadata('payroll-cost');
// 
// export default function Page() {
//   return <PayrollCost />;
// }

export default function Page() {
  notFound();
}
