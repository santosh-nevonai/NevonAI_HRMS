import { pageMetadata } from '@/config/navigation';
import { Holidays } from '@/features/company';

export const metadata = pageMetadata('holidays');

export default function Page() {
  return <Holidays />;
}
