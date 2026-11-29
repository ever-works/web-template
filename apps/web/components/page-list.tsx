import Link from 'next/link';
import type { PageMeta } from '@/lib/pages';

/** A bordered list of page links, each with its title and description. */
export function PageList({ pages }: { pages: PageMeta[] }) {
  return (
    <ul
      data-component="page-list"
      className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card"
    >
      {pages.map((page) => (
        <li key={page.slug}>
          <Link
            href={`/pages/${page.slug}`}
            className="group block px-6 py-4 transition-colors hover:bg-muted/50"
          >
            <span className="break-words font-medium transition-colors group-hover:text-primary">
              {page.title}
            </span>
            {page.description && (
              <span className="mt-1 block break-words text-sm text-muted-foreground">
                {page.description}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
