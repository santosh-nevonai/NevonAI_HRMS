import { pageMetadata } from '@/config/navigation';
import { Leaves } from '@/features/self-service';

export const metadata = pageMetadata('leaves');

export default function Page() {
  return <Leaves />;
}
