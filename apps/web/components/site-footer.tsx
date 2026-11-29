import Link from 'next/link';
import { siteConfig } from '@/lib/site.config';
import { liveLinks } from '@/lib/sections';
import { getPageLinks } from '@/lib/pages';
import { Container } from '@/components/ui/container';

export function SiteFooter() {
  const columns = siteConfig.footer.columns
    .map((col) => ({ ...col, links: liveLinks(col.links) }))
    .filter((col) => col.links.length > 0);
  // The site's Markdown pages get a column of their own, unless the footer links them already.
  const linked = new Set(columns.flatMap((col) => col.links.map((link) => link.href)));
  const pageLinks = getPageLinks().filter((link) => !linked.has(link.href));
  if (pageLinks.length > 0) columns.push({ title: 'Pages', links: pageLinks });
  return (
    <footer data-component="site-footer" className="border-t border-border bg-muted/40">
      <Container className="py-14">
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

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-border pt-8 sm:flex-row">
          <p className="text-sm text-muted-foreground">{siteConfig.footer.legal}</p>
          <div className="flex gap-5">
            {siteConfig.footer.social.map((s) => (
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
