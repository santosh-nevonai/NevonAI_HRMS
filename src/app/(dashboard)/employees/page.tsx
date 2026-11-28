import { pageMetadata } from '@/config/navigation';
import { Employees } from '@/features/workforce/views';

export const metadata = pageMetadata('employees');

export default function Page() {
  return <Employees />;
}
