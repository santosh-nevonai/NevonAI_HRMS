import { pageMetadata } from '@/config/navigation';
import { Lifecycle } from '@/features/workforce/views';

export const metadata = pageMetadata('lifecycle');

export default function Page() {
  return <Lifecycle />;
}
