import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { siteConfig } from '@/lib/site.config';
import { getAllPages, getPageSections, PAGES_INDEX_HREF } from '@/lib/pages';
import { Container } from '@/components/ui/container';
import { PageList } from '@/components/page-list';

/** The index's title: the label the site's own links give it, else "Pages". */
function indexTitle(): string {
  const links = [...siteConfig.nav, ...siteConfig.footer.columns.flatMap((col) => col.links)];
  return links.find((link) => link.href === PAGES_INDEX_HREF)?.label.trim() || 'Pages';
}

export function generateMetadata(): Metadata {
  return { title: indexTitle(), description: siteConfig.description };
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
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{indexTitle()}</h1>
        {siteConfig.description && (
          <p className="mt-4 text-lg text-muted-foreground">{siteConfig.description}</p>
        )}
        {sections.length > 1 && (
          <nav aria-label="Sections" className="mt-8 flex flex-wrap gap-x-6 gap-y-2">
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
              aria-labelledby={`${section.anchor}-title`}
              className="scroll-mt-24"
            >
              <h2 id={`${section.anchor}-title`} className="text-2xl font-semibold tracking-tight">
                {section.title}
              </h2>
              <div className="mt-6">
                <PageList pages={section.pages} />
              </div>
            </section>
          ))}
          {others.length > 0 && (
            <section aria-labelledby="unsectioned-pages-title">
              <h2 id="unsectioned-pages-title" className="text-2xl font-semibold tracking-tight">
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
