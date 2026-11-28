import { pageMetadata } from '@/config/navigation';
import { SalaryStructures } from '@/features/payroll/views';

export const metadata = pageMetadata('salary');

export default function Page() {
  return <SalaryStructures />;
}
