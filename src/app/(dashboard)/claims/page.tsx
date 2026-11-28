import { pageMetadata } from '@/config/navigation';
import { Claims } from '@/features/payroll/views';

export const metadata = pageMetadata('claims');

export default function Page() {
  return <Claims />;
}
