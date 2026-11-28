import { pageMetadata } from '@/config/navigation';
import { Pay } from '@/features/self-service';

export const metadata = pageMetadata('pay');

export default function Page() {
  return <Pay />;
}
