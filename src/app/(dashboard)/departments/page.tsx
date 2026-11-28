import { pageMetadata } from '@/config/navigation';
import { Departments } from '@/features/workforce/views';

export const metadata = pageMetadata('departments');

export default function Page() {
  return <Departments />;
}
