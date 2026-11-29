import type { Metadata } from 'next';
import { siteConfig } from '@/lib/site.config';
import { getAbout } from '@/lib/about';
import { Container } from '@/components/ui/container';
import { Cta } from '@/components/sections/cta';
import { cn } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'About',
  description: `Learn more about ${siteConfig.name} and the team behind it.`
};

export default function AboutPage() {
  const about = getAbout();
  const body = about.body;
  const values = about.values ?? [];

  return (
    <>
      <section className="py-24 sm:py-28">
        <Container className="max-w-3xl">
          {about.eyebrow && <p className="text-sm font-semibold text-primary">{about.eyebrow}</p>}
          <h1
            className={cn(about.eyebrow && 'mt-3', 'text-4xl font-bold tracking-tight sm:text-5xl')}
          >
            {about.title}
          </h1>
          {body.length > 0 && (
            <div className="mt-8 space-y-5 text-lg text-muted-foreground">
              {body.map((paragraph, i) => (
                <p key={i}>{paragraph}</p>
              ))}
            </div>
          )}

          {values.length > 0 && (
            <div
              className={cn(
                'mt-16 grid gap-6',
                values.length === 2 || values.length === 4
                  ? 'sm:grid-cols-2'
                  : values.length > 1 && 'sm:grid-cols-3'
              )}
            >
              {values.map((v, i) => (
                <div
                  key={`${i}-${v.title}`}
                  className="rounded-2xl border border-border bg-card p-6"
                >
                  {v.title && <h3 className="font-semibold">{v.title}</h3>}
                  {v.description && (
                    <p className={cn(v.title && 'mt-2', 'text-sm text-muted-foreground')}>
                      {v.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Container>
      </section>
      <Cta />
    </>
  );
}
