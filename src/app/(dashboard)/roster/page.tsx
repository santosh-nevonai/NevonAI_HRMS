import { pageMetadata } from '@/config/navigation';
import { Roster } from '@/features/time/views';

export const metadata = pageMetadata('roster');

export default function Page() {
  return <Roster />;
}
