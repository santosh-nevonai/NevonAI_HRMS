import { pageMetadata } from '@/config/navigation';
import { Settlements } from '@/features/payroll/views';

export const metadata = pageMetadata('settlements');

export default function Page() {
  return <Settlements />;
}
