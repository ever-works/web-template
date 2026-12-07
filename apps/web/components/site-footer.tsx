import Link from 'next/link';
import { siteConfig } from '@/lib/site';
import { liveLinks } from '@/lib/sections';
import {
  getPageSections,
  getUnsectionedPageLinks,
  sectionHref,
  type PageSection
} from '@/lib/pages';
import { Container } from '@/components/ui/container';

/** How many pages a section's footer column lists before its "View all" link. */
const SECTION_LINKS = 5;

export function SiteFooter() {
  const columns = siteConfig.footer.columns
    .map((col) => ({ ...col, links: liveLinks(col.links) }))
    .filter((col) => col.links.length > 0);
  // The site's Markdown pages get a column of their own, unless the footer links them already.
  // Pages with a section are listed by section above it instead.
  const linked = new Set(columns.flatMap((col) => col.links.map((link) => link.href)));
  const pageLinks = getUnsectionedPageLinks().filter((link) => !linked.has(link.href));
  const sections = getPageSections();
  if (pageLinks.length > 0) columns.push({ title: 'Pages', links: pageLinks });
  const grid = (
    <div
      className={
        pageLinks.length > 0 && columns.length === 4
          ? 'grid gap-10 md:grid-cols-[1.5fr_repeat(4,1fr)]'
          : 'grid gap-10 md:grid-cols-[1.5fr_repeat(3,1fr)]'
      }
    >
      <div>
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            {siteConfig.name.charAt(0)}
          </span>
          <span className="text-lg">{siteConfig.name}</span>
        </Link>
        <p className="mt-4 max-w-xs text-sm text-muted-foreground">{siteConfig.description}</p>
      </div>

      {columns.map((col, i) => (
        <div key={`${i}-${col.title}`}>
          <h3 className="text-sm font-semibold">{col.title}</h3>
          <ul className="mt-4 space-y-3">
            {col.links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
  return (
    <footer data-component="site-footer" className="border-t border-border bg-muted/40">
      <Container className="py-14">
        {sections.length > 0 ? (
          <>
            <FooterSections sections={sections} />
            {grid}
          </>
        ) : (
          grid
        )}

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-border pt-8 sm:flex-row">
          <p className="text-sm text-muted-foreground">{siteConfig.footer.legal}</p>
          <div className="flex gap-5">
            {liveLinks(siteConfig.footer.social).map((s) => (
              <a
                key={s.label}
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                {s.label}
              </a>
            ))}
          </div>
        </div>
      </Container>
    </footer>
  );
}

/** The pages that have a section, one column per section, above the footer columns. */
function FooterSections({ sections }: { sections: PageSection[] }) {
  return (
    <nav
      aria-label="Sections"
      data-component="footer-sections"
      className="mb-12 grid gap-10 border-b border-border pb-12 sm:grid-cols-2 lg:grid-cols-4"
    >
      {sections.map((section) => (
        <div key={section.anchor} className="min-w-0">
          <h3 className="break-words text-sm font-semibold">
            <Link href={sectionHref(section)} className="transition-colors hover:text-primary">
              {section.title}
            </Link>
          </h3>
          <ul className="mt-4 space-y-3">
            {section.pages.slice(0, SECTION_LINKS).map((page) => (
              <li key={page.slug}>
                <Link
                  href={`/pages/${page.slug}`}
                  className="break-words text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  {page.title}
                </Link>
              </li>
            ))}
            {section.pages.length > SECTION_LINKS && (
              <li>
                <Link
                  href={sectionHref(section)}
                  className="text-sm font-medium text-foreground transition-colors hover:text-primary"
                >
                  View all<span className="sr-only"> in {section.title}</span>
                </Link>
              </li>
            )}
          </ul>
        </div>
      ))}
    </nav>
  );
}
