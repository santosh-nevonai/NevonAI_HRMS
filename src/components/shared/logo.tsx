import Image from 'next/image';
import { siteConfig } from '@/config/site';

export function Logo({ priority = false }: { priority?: boolean }) {
  return <Image className="brand-logo" src={siteConfig.logo} alt={siteConfig.shortName} width={2048} height={349} priority={priority} />;
}
