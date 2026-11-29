import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { siteConfig } from '@/lib/site.config';
import { hasPricingPage } from '@/lib/sections';
import { Pricing } from '@/components/sections/pricing';
import { Faq } from '@/components/sections/faq';

export const metadata: Metadata = {
  title: 'Pricing',
  description: `Simple, transparent pricing for ${siteConfig.name}.`
};

export default function PricingPage() {
  if (!hasPricingPage()) notFound();
  return (
    <>
      <Pricing />
      <Faq />
    </>
  );
}
