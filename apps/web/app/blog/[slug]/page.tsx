import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { markdownUrl } from '@/lib/links';
import { getAllPosts, getPost, formatDate } from '@/lib/blog';
import { Container } from '@/components/ui/container';
import { staticSlugParams } from '@/lib/static-export';

// Posts are read at build time (from content/blog or the data repository);
// any other /blog/<slug> is a 404 instead of a render from the server's files.
export const dynamicParams = false;

export function generateStaticParams() {
  return staticSlugParams(getAllPosts().map((p) => ({ slug: p.slug })));
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) return { title: 'Not found' };
  return { title: post.title, description: post.description };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) notFound();

  return (
    <article data-component="blog-post" className="py-24 sm:py-28">
      <Container className="max-w-3xl">
        <Link
          href="/blog"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to blog
        </Link>
        <div className="mt-8 text-sm text-muted-foreground">
          {formatDate(post.date)}
          {post.author && ` · ${post.author}`}
        </div>
        <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">{post.title}</h1>
        {post.description && <p className="mt-4 text-lg text-muted-foreground">{post.description}</p>}
        <div className="prose mt-10 max-w-none">
          <ReactMarkdown remarkPlugins={[remarkGfm]} urlTransform={markdownUrl}>
            {post.content}
          </ReactMarkdown>
        </div>
      </Container>
    </article>
  );
}
