import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import type { NavItem } from '@/lib/site.config';

/**
 * Site pages: Markdown files in `content/pages/<slug>.md`, published at
 * `/pages/<slug>`. Front matter: `title`, `description`, and an optional
 * numeric `order` (lower first; pages without one follow, by title).
 * Read at build time (static generation).
 */
const PAGES_DIR = path.join(process.cwd(), 'content', 'pages');

/** A slug that is safe as a file name and a URL segment. */
const SAFE_SLUG = /^[a-z0-9][a-z0-9_-]*$/i;

export interface PageMeta {
  slug: string;
  title: string;
  description: string;
  order?: number;
}

export interface Page extends PageMeta {
  content: string;
}

function readPage(slug: string): Page {
  const raw = fs.readFileSync(path.join(PAGES_DIR, `${slug}.md`), 'utf8');
  const { data, content } = matter(raw);
  const order = Number(data.order);
  return {
    slug,
    title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : slug,
    description: typeof data.description === 'string' ? data.description.trim() : '',
    order: data.order !== undefined && Number.isFinite(order) ? order : undefined,
    content
  };
}

function byOrderThenTitle(a: PageMeta, b: PageMeta): number {
  const ao = a.order ?? Number.POSITIVE_INFINITY;
  const bo = b.order ?? Number.POSITIVE_INFINITY;
  if (ao !== bo) return ao < bo ? -1 : 1;
  return a.title.localeCompare(b.title);
}

/** Every page, in nav order. Empty when `content/pages` does not exist. */
export function getAllPages(): PageMeta[] {
  if (!fs.existsSync(PAGES_DIR)) return [];
  return fs
    .readdirSync(PAGES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => entry.name.replace(/\.md$/, ''))
    .filter((slug) => SAFE_SLUG.test(slug))
    .map((slug) => {
      const { content: _content, ...meta } = readPage(slug);
      return meta;
    })
    .sort(byOrderThenTitle);
}

export function getPage(slug: string): Page | null {
  if (!SAFE_SLUG.test(slug)) return null;
  try {
    return readPage(slug);
  } catch {
    return null;
  }
}

/** `/pages/<slug>` links for the header and footer. */
export function getPageLinks(): NavItem[] {
  return getAllPages().map((page) => ({ label: page.title, href: `/pages/${page.slug}` }));
}
