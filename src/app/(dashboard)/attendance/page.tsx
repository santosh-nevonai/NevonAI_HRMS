import { pageMetadata } from '@/config/navigation';
import { Attendance } from '@/features/self-service';

export const metadata = pageMetadata('attendance');

export default function Page() {
  return <Attendance />;
}
