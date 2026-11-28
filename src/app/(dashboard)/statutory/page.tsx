import { pageMetadata } from '@/config/navigation';
import { Statutory } from '@/features/payroll/views';

export const metadata = pageMetadata('statutory');

export default function Page() {
  return <Statutory />;
}
