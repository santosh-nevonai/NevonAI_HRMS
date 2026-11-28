import { pageMetadata } from '@/config/navigation';
import { Loans } from '@/features/payroll/views';

export const metadata = pageMetadata('loans');

export default function Page() {
  return <Loans />;
}
