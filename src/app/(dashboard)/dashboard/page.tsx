import { pageMetadata } from '@/config/navigation';
import { Home } from '@/features/self-service';

export const metadata = pageMetadata('home');

export default function Page() {
  return <Home />;
}
