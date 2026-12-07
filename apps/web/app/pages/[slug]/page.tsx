import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { markdownUrl } from '@/lib/links';
import {
  getAllPages,
  getPage,
  getPageSections,
  morePagesInSection,
  sectionHref
} from '@/lib/pages';
import { Container } from '@/components/ui/container';
import { Cta } from '@/components/sections/cta';
import { PageList } from '@/components/page-list';
import { cn } from '@/lib/utils';
import { staticSlugParams } from '@/lib/static-export';

/** How many other pages of its section a page links to at its end. */
const MORE_IN_SECTION = 5;

// Only the pages in content/pages exist; any other /pages/<slug> is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return staticSlugParams(getAllPages().map((page) => ({ slug: page.slug })));
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = getPage(slug);
  if (!page) return { title: 'Not found' };
  return { title: page.title, description: page.description || undefined };
}

export default async function SitePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = getPage(slug);
  if (!page) notFound();
  // A page with a section names it above its title and ends with the other
  // pages of that section; a page without one renders as before.
  const section = page.section
    ? getPageSections().find((group) => group.pages.some((p) => p.slug === page.slug))
    : undefined;
  const more = section ? morePagesInSection(section, page.slug, MORE_IN_SECTION) : [];

  // Built so that a page without a section has exactly the element tree it
  // had before sections existed.
  const title = (
    <h1 className={cn(section && 'mt-3', 'text-4xl font-bold tracking-tight sm:text-5xl')}>
      {page.title}
    </h1>
  );
  const body = (
    <div className="prose mt-10 max-w-none">
      <ReactMarkdown remarkPlugins={[remarkGfm]} urlTransform={markdownUrl}>
        {page.content}
      </ReactMarkdown>
    </div>
  );

  return (
    <>
      <article data-component="page" className="py-24 sm:py-28">
        <Container className="max-w-3xl">
          {section ? (
            <>
              <Link
                href={sectionHref(section)}
                className="text-sm font-semibold text-primary transition-colors hover:text-foreground"
              >
                {section.title}
              </Link>
              {title}
            </>
          ) : (
            title
          )}
          {page.description && (
            <p className="mt-4 text-lg text-muted-foreground">{page.description}</p>
          )}
          {section && more.length > 0 ? (
            <>
              {body}
              <aside
                aria-labelledby="more-in-section"
                data-component="more-in-section"
                className="mt-16 border-t border-border pt-10"
              >
                <h2 id="more-in-section" className="text-lg font-semibold">
                  More in {section.title}
                </h2>
                <div className="mt-6">
                  <PageList pages={more} />
                </div>
              </aside>
            </>
          ) : (
            body
          )}
        </Container>
      </article>
      <Cta />
    </>
  );
}
