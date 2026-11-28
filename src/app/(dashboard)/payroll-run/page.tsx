import { pageMetadata } from '@/config/navigation';
import { PayrollRun } from '@/features/payroll/views';

export const metadata = pageMetadata('payroll-run');

export default function Page() {
  return <PayrollRun />;
}
