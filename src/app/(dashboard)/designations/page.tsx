import { pageMetadata } from '@/config/navigation';
import { Designations } from '@/features/workforce/views';

export const metadata = pageMetadata('designations');

export default function Page() {
  return <Designations />;
}
