'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import type { NavItem } from '@/lib/site.config';
import { siteConfig } from '@/lib/site';
import { liveLinks } from '@/lib/sections';
import { HEADER_LIMITS, withPageLinks } from '@/lib/nav';
import { Container } from '@/components/ui/container';
import { ButtonLink } from '@/components/ui/button';
import { ThemeToggle } from '@/components/theme-toggle';

/**
 * @param pages - links to the site's Markdown pages (`content/pages`), read
 *   on the server by the layout. The inline nav shows as many as fit next to
 *   `siteConfig.nav`; the mobile menu shows all of them.
 */
export function SiteHeader({ pages = [] }: { pages?: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const configNav = liveLinks(siteConfig.nav);
  const nav = withPageLinks(configNav, pages, HEADER_LIMITS);
  const menu = withPageLinks(configNav, pages);
  const pageHrefs = new Set(pages.map((page) => page.href));
  // Page titles have no fixed length: with page links in it, the nav shows
  // inline only from the `lg` breakpoint and may shrink (page links truncate)
  // instead of pushing the logo or the buttons out of the header.
  const wide = nav.length > configNav.length;
  const base = 'text-sm text-muted-foreground transition-colors hover:text-foreground';
  // Page links that do fit are limited by `HEADER_LIMITS`; as a safety net
  // for wide glyphs they may still shrink (truncated, full title on hover).
  // Other links keep their width.
  const linkClass = (item: NavItem) => {
    if (!wide) return base;
    if (pageHrefs.has(item.href)) return `min-w-0 max-w-40 truncate ${base}`;
    return `shrink-0 whitespace-nowrap ${base}`;
  };

  return (
    <header
      data-component="site-header"
      className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-md"
    >
      <Container className="flex h-16 items-center justify-between">
        <Link
          href="/"
          className={
            wide
              ? 'flex shrink-0 items-center gap-2 font-semibold'
              : 'flex items-center gap-2 font-semibold'
          }
        >
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            {siteConfig.name.charAt(0)}
          </span>
          <span className="text-lg">{siteConfig.name}</span>
        </Link>

        <nav
          className={
            wide
              ? 'hidden min-w-0 items-center gap-6 px-6 lg:flex'
              : 'hidden items-center gap-8 md:flex'
          }
        >
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              title={pageHrefs.has(item.href) ? item.label : undefined}
              className={linkClass(item)}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div
          className={
            wide
              ? 'hidden shrink-0 items-center gap-2 lg:flex'
              : 'hidden items-center gap-2 md:flex'
          }
        >
          <ThemeToggle />
          <ButtonLink href={siteConfig.cta.href} size="sm">
            {siteConfig.cta.label}
          </ButtonLink>
        </div>

        <div
          className={
            wide ? 'flex items-center gap-1 lg:hidden' : 'flex items-center gap-1 md:hidden'
          }
        >
          <ThemeToggle />
          <button
            type="button"
            aria-label="Toggle menu"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-foreground hover:bg-muted"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </Container>

      {open && (
        <div
          className={wide ? 'border-t border-border lg:hidden' : 'border-t border-border md:hidden'}
        >
          <Container className="flex flex-col gap-1 py-4">
            {menu.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {item.label}
              </Link>
            ))}
            <ButtonLink href={siteConfig.cta.href} size="sm" className="mt-2">
              {siteConfig.cta.label}
            </ButtonLink>
          </Container>
        </div>
      )}
    </header>
  );
}
