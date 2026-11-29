import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { getAllPages, getPage } from '@/lib/pages';
import { Container } from '@/components/ui/container';
import { Cta } from '@/components/sections/cta';

// Only the pages in content/pages exist; any other /pages/<slug> is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return getAllPages().map((page) => ({ slug: page.slug }));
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

  return (
    <>
      <article data-component="page" className="py-24 sm:py-28">
        <Container className="max-w-3xl">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{page.title}</h1>
          {page.description && (
            <p className="mt-4 text-lg text-muted-foreground">{page.description}</p>
          )}
          <div className="prose mt-10 max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{page.content}</ReactMarkdown>
          </div>
        </Container>
      </article>
      <Cta />
    </>
  );
}
