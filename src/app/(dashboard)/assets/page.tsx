import { pageMetadata } from '@/config/navigation';
import { Assets } from '@/features/workforce/views';

export const metadata = pageMetadata('assets');

export default function Page() {
  return <Assets />;
}
