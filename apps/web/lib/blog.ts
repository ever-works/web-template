import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { getDataEntries } from '@/lib/data-repository';

/**
 * Blog posts: Markdown files in `content/blog/<slug>.md` (front matter
 * `title`, `description`, `date`, `author`), or a blog's posts from its data
 * repository when the build has one (`lib/data-repository.ts`).
 */
const BLOG_DIR = path.join(process.cwd(), 'content', 'blog');

export interface PostMeta {
  slug: string;
  title: string;
  description: string;
  date: string;
  author: string;
}

export interface Post extends PostMeta {
  content: string;
}

/**
 * Front matter `date` as `YYYY-MM-DD`. An unquoted YAML date is parsed into
 * a Date; as a string it would start with the weekday name and sort by it.
 */
function toDateString(value: unknown): string {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  }
  return value ? String(value) : '';
}

function readPost(fileName: string): Post {
  const slug = fileName.replace(/\.md$/, '');
  const raw = fs.readFileSync(path.join(BLOG_DIR, fileName), 'utf8');
  const { data, content } = matter(raw);
  return {
    slug,
    title: data.title ?? slug,
    description: data.description ?? '',
    date: toDateString(data.date),
    author: data.author ?? '',
    content
  };
}

/** The data repository's posts, or undefined when the committed folder is used. */
function dataRepositoryPosts(): Post[] | undefined {
  return getDataEntries()?.posts;
}

/** All posts, newest first. Read at build time (static generation). */
export function getAllPosts(): PostMeta[] {
  const fromRepository = dataRepositoryPosts();
  let posts: Post[];
  if (fromRepository) {
    posts = fromRepository;
  } else {
    if (!fs.existsSync(BLOG_DIR)) return [];
    posts = fs
      .readdirSync(BLOG_DIR)
      .filter((f) => f.endsWith('.md'))
      .map(readPost);
  }
  return posts
    .map(({ content: _content, ...meta }) => meta)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

export function getPost(slug: string): Post | null {
  const fromRepository = dataRepositoryPosts();
  if (fromRepository) return fromRepository.find((post) => post.slug === slug) ?? null;
  try {
    return readPost(`${slug}.md`);
  } catch {
    return null;
  }
}

/** The `YYYY-MM-DD` a post date starts with, if any (for `<time dateTime>`). */
export function isoDay(date: string): string | undefined {
  return /^\d{4}-\d{2}-\d{2}/.exec(date)?.[0];
}

export function formatDate(date: string): string {
  if (!date) return '';
  // A date that starts with `YYYY-MM-DD` shows that day, formatted in UTC, so
  // it is the same day whatever the server's time zone.
  const day = isoDay(date);
  const d = new Date(day ?? date);
  if (Number.isNaN(d.getTime())) return date;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: day ? 'UTC' : undefined
  });
}
