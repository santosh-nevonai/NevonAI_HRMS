import { pageMetadata } from '@/config/navigation';
import { LeaveCalendar } from '@/features/time/views';

export const metadata = pageMetadata('leave-calendar');

export default function Page() {
  return <LeaveCalendar />;
}
