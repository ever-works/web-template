import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { siteConfig } from '@/lib/site.config';
import { getAllPages, getPageSections, pagesIndexLabel, sectionTitleId } from '@/lib/pages';
import { Container } from '@/components/ui/container';
import { PageList } from '@/components/page-list';

export function generateMetadata(): Metadata {
  return { title: pagesIndexLabel(), description: siteConfig.description };
}

/**
 * Every page, grouped by its `section`. Only a site whose pages have
 * sections has this index; on any other site `/pages` stays a 404.
 */
export default function PagesIndexPage() {
  const sections = getPageSections();
  if (sections.length === 0) notFound();
  const others = getAllPages().filter((page) => !page.section);

  return (
    <section data-component="pages-index" className="py-24 sm:py-28">
      <Container className="max-w-3xl">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{pagesIndexLabel()}</h1>
        {siteConfig.description && (
          <p className="mt-4 text-lg text-muted-foreground">{siteConfig.description}</p>
        )}
        {sections.length > 1 && (
          <nav aria-label="Jump to section" className="mt-8 flex flex-wrap gap-x-6 gap-y-2">
            {sections.map((section) => (
              <a
                key={section.anchor}
                href={`#${section.anchor}`}
                className="text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                {section.title}
              </a>
            ))}
          </nav>
        )}

        <div className="mt-16 space-y-16">
          {sections.map((section) => (
            <section
              key={section.anchor}
              id={section.anchor}
              aria-labelledby={sectionTitleId(section)}
              className="scroll-mt-24"
            >
              <h2 id={sectionTitleId(section)} className="text-2xl font-semibold tracking-tight">
                {section.title}
              </h2>
              <div className="mt-6">
                <PageList pages={section.pages} />
              </div>
            </section>
          ))}
          {others.length > 0 && (
            <section aria-labelledby="other-pages--title">
              <h2 id="other-pages--title" className="text-2xl font-semibold tracking-tight">
                Other pages
              </h2>
              <div className="mt-6">
                <PageList pages={others} />
              </div>
            </section>
          )}
        </div>
      </Container>
    </section>
  );
}
