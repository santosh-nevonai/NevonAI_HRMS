import { notFound } from 'next/navigation';

/* Hidden for the Phase 1 deployment (Phases 2–3). Restore the original below and its group in src/config/navigation.ts. */
// import { pageMetadata } from '@/config/navigation';
// import { RolesPermissions } from '@/features/administration/views';
// 
// export const metadata = pageMetadata('roles');
// 
// export default function Page() {
//   return <RolesPermissions />;
// }

export default function Page() {
  notFound();
}
