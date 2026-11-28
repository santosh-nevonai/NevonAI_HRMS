import { pageMetadata } from '@/config/navigation';
import { Directory } from '@/features/company';

export const metadata = pageMetadata('organizations');

export default function Page() {
  return <Directory />;
}
