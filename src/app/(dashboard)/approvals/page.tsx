import { pageMetadata } from '@/config/navigation';
import { Approvals } from '@/features/time/views';

export const metadata = pageMetadata('approvals');

export default function Page() {
  return <Approvals />;
}
