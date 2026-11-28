import { pageMetadata } from '@/config/navigation';
import { Overtime } from '@/features/time/views';

export const metadata = pageMetadata('overtime');

export default function Page() {
  return <Overtime />;
}
