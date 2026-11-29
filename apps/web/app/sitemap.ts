import type { MetadataRoute } from 'next';
import { siteConfig } from '@/lib/site.config';
import { getAllPosts } from '@/lib/blog';
import { hasPricingPage } from '@/lib/sections';
import { getAllPages } from '@/lib/pages';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteConfig.url.replace(/\/$/, '');
  const staticRoutes = ['', '/about', '/pricing', '/contact', '/blog']
    .filter((route) => route !== '/pricing' || hasPricingPage())
    .map((route) => ({
      url: `${base}${route}`,
      lastModified: new Date()
    }));
  const postRoutes = getAllPosts().map((p) => ({
    url: `${base}/blog/${p.slug}`,
    lastModified: p.date ? new Date(p.date) : new Date()
  }));
  const pageRoutes = getAllPages().map((p) => ({
    url: `${base}/pages/${p.slug}`,
    lastModified: new Date()
  }));
  return [...staticRoutes, ...postRoutes, ...pageRoutes];
}
