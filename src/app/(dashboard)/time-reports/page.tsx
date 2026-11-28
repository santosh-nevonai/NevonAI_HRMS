import { pageMetadata } from '@/config/navigation';
import { TimeReports } from '@/features/time/views';

export const metadata = pageMetadata('time-reports');

export default function Page() {
  return <TimeReports />;
}
