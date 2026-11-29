import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { getAllPosts, formatDate, isoDay } from '@/lib/blog';
import { Container } from '@/components/ui/container';
import { cn } from '@/lib/utils';

/** How many posts the home page shows. */
const HOME_POST_COUNT = 3;

/**
 * The newest posts from `content/blog`, shown on the home page. Renders
 * nothing when the site has no posts, so a site without a blog is unchanged.
 */
export function LatestPosts() {
  const posts = getAllPosts().slice(0, HOME_POST_COUNT);
  if (posts.length === 0) return null;

  return (
    <section id="latest-posts" data-component="latest-posts" className="py-24 sm:py-28">
      <Container>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-primary">From the blog</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Latest posts</h2>
          </div>
          <Link
            href="/blog"
            className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            All posts <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div
          className={cn(
            'mt-12 grid gap-6',
            posts.length === 2 ? 'md:grid-cols-2' : posts.length > 2 && 'md:grid-cols-3'
          )}
        >
          {posts.map((post) => {
            const day = isoDay(post.date);
            return (
              <Link
                key={post.slug}
                href={`/blog/${post.slug}`}
                data-component="post-card"
                className="group flex flex-col rounded-2xl border border-border bg-card p-6 transition-shadow hover:shadow-md"
              >
                {day ? (
                  <time dateTime={day} className="text-sm text-muted-foreground">
                    {formatDate(post.date)}
                  </time>
                ) : (
                  post.date && (
                    <span className="text-sm text-muted-foreground">{formatDate(post.date)}</span>
                  )
                )}
                <h3 className="mt-2 text-lg font-semibold group-hover:text-primary">
                  {post.title}
                </h3>
                {post.description && (
                  <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">
                    {post.description}
                  </p>
                )}
              </Link>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
