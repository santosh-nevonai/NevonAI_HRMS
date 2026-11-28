import { pageMetadata } from '@/config/navigation';
import { OrgTree } from '@/features/workforce/views';

export const metadata = pageMetadata('org-tree');

export default function Page() {
  return <OrgTree />;
}
