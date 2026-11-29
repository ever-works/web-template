import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import type { NavItem } from '@/lib/site.config';
import { siteConfig } from '@/lib/site';
import { getDataEntries } from '@/lib/data-repository';

/**
 * Site pages: Markdown files in `content/pages/<slug>.md`, published at
 * `/pages/<slug>`. Front matter: `title`, `description`, an optional
 * numeric `order` (lower first; pages without one follow, by title) and an
 * optional `section`. Pages that share a `section` are listed together on
 * the `/pages` index and in the footer; a site whose pages have no section
 * shows them exactly as before (no index, a "Pages" footer column).
 * A website's pages and a knowledge base's articles come from the data
 * repository instead when the build has one (`lib/data-repository.ts`).
 * Read at build time (static generation).
 */
const PAGES_DIR = path.join(process.cwd(), 'content', 'pages');

/** A slug that is safe as a file name and a URL segment. */
const SAFE_SLUG = /^[a-z0-9][a-z0-9_-]*$/i;

/** The `/pages` index route. */
export const PAGES_INDEX_HREF = '/pages';

export interface PageMeta {
  slug: string;
  title: string;
  description: string;
  order?: number;
  /** The section the page is listed under, when it has one. */
  section?: string;
}

export interface Page extends PageMeta {
  content: string;
}

/** Pages that share a `section`, in nav order. */
export interface PageSection {
  title: string;
  /** Id of the section's heading on the `/pages` index. */
  anchor: string;
  pages: PageMeta[];
}

function readPage(slug: string): Page {
  const raw = fs.readFileSync(path.join(PAGES_DIR, `${slug}.md`), 'utf8');
  const { data, content } = matter(raw);
  const order = Number(data.order);
  const page: Page = {
    slug,
    title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : slug,
    description: typeof data.description === 'string' ? data.description.trim() : '',
    order: data.order !== undefined && Number.isFinite(order) ? order : undefined,
    content
  };
  // A section written as a number (`section: 2024`) is kept as text.
  const section =
    typeof data.section === 'string' || typeof data.section === 'number'
      ? String(data.section).replace(/\s+/g, ' ').trim()
      : '';
  if (section) page.section = section;
  return page;
}

function byOrderThenTitle(a: PageMeta, b: PageMeta): number {
  const ao = a.order ?? Number.POSITIVE_INFINITY;
  const bo = b.order ?? Number.POSITIVE_INFINITY;
  if (ao !== bo) return ao < bo ? -1 : 1;
  return a.title.localeCompare(b.title);
}

/** The data repository's pages, or undefined when the committed folder is used. */
function dataRepositoryPages(): Page[] | undefined {
  return getDataEntries()?.pages;
}

/** Every page, in nav order. Empty when `content/pages` does not exist. */
export function getAllPages(): PageMeta[] {
  const fromRepository = dataRepositoryPages();
  let pages: Page[];
  if (fromRepository) {
    pages = fromRepository;
  } else {
    if (!fs.existsSync(PAGES_DIR)) return [];
    pages = fs
      .readdirSync(PAGES_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
      .map((entry) => entry.name.replace(/\.md$/, ''))
      .filter((slug) => SAFE_SLUG.test(slug))
      .map(readPage);
  }
  return pages.map(({ content: _content, ...meta }) => meta).sort(byOrderThenTitle);
}

export function getPage(slug: string): Page | null {
  if (!SAFE_SLUG.test(slug)) return null;
  const fromRepository = dataRepositoryPages();
  if (fromRepository) return fromRepository.find((page) => page.slug === slug) ?? null;
  try {
    return readPage(slug);
  } catch {
    return null;
  }
}

function pageLink(page: PageMeta): NavItem {
  return { label: page.title, href: `/pages/${page.slug}` };
}

/** `/pages/<slug>` links for every page. */
export function getPageLinks(): NavItem[] {
  return getAllPages().map(pageLink);
}

/**
 * Links to the pages that have no section, for the header and the footer's
 * "Pages" column. On a site whose pages have no section that is every page;
 * pages with a section are reached through the `/pages` index and the
 * footer's section columns instead.
 */
export function getUnsectionedPageLinks(): NavItem[] {
  return getAllPages()
    .filter((page) => !page.section)
    .map(pageLink);
}

/** A URL-safe id for a section heading, unique among `taken`. */
function sectionAnchor(title: string, index: number, taken: Set<string>): string {
  const base =
    title
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `section-${index + 1}`;
  let anchor = base;
  for (let n = 2; taken.has(anchor); n++) anchor = `${base}-${n}`;
  taken.add(anchor);
  return anchor;
}

/**
 * Element ids derived from a section's anchor (`<anchor>--title`). Anchors
 * never contain `--` (runs of other characters collapse into one hyphen),
 * so a derived id can never equal another section's anchor.
 */
export function sectionTitleId(section: Pick<PageSection, 'anchor'>): string {
  return `${section.anchor}--title`;
}

/**
 * The pages that have a section, grouped by it (case-insensitively; the
 * first page's spelling names the group). Sections come in the order of
 * their first page, pages keep their nav order. Empty when no page has a
 * section.
 */
export function getPageSections(): PageSection[] {
  const groups = new Map<string, PageSection>();
  const taken = new Set<string>();
  for (const page of getAllPages()) {
    if (!page.section) continue;
    const key = page.section.toLowerCase();
    let group = groups.get(key);
    if (!group) {
      group = {
        title: page.section,
        anchor: sectionAnchor(page.section, groups.size, taken),
        pages: []
      };
      groups.set(key, group);
    }
    group.pages.push(page);
  }
  return [...groups.values()];
}

/**
 * The label the site's own links give the `/pages` index (for example
 * "Articles"), else "Pages".
 */
export function pagesIndexLabel(): string {
  const links = [...siteConfig.nav, ...siteConfig.footer.columns.flatMap((col) => col.links)];
  return links.find((link) => link.href === PAGES_INDEX_HREF)?.label.trim() || 'Pages';
}

/**
 * The page links the header adds to the site's own nav: the pages without a
 * section and, when pages have sections, the `/pages` index (it is not added
 * twice when the nav links it already). On a site whose pages have no
 * section, every page, as before.
 */
export function getHeaderPageLinks(): NavItem[] {
  const links = getUnsectionedPageLinks();
  if (getPageSections().length === 0) return links;
  return [{ label: pagesIndexLabel(), href: PAGES_INDEX_HREF }, ...links];
}

/**
 * Up to `count` other pages of `page`'s section: the ones after it, then
 * from the start of the section, so every page is linked from another.
 */
export function morePagesInSection(section: PageSection, slug: string, count: number): PageMeta[] {
  const at = section.pages.findIndex((page) => page.slug === slug);
  const after = [...section.pages.slice(at + 1), ...section.pages.slice(0, Math.max(at, 0))];
  return after.filter((page) => page.slug !== slug).slice(0, count);
}

/** The `/pages` index link for a section's heading. */
export function sectionHref(section: Pick<PageSection, 'anchor'>): string {
  return `${PAGES_INDEX_HREF}#${section.anchor}`;
}
