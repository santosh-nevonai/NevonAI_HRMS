import { pageMetadata } from '@/config/navigation';
import { Profile } from '@/features/self-service';

export const metadata = pageMetadata('profile');

export default function Page() {
  return <Profile />;
}
