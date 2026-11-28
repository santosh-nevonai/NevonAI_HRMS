import { pageMetadata } from '@/config/navigation';
import { Settings } from '@/features/administration/views';

export const metadata = pageMetadata('settings');

export default function Page() {
  return <Settings />;
}
