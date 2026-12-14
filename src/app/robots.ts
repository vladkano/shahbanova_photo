import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_SITE_URL || 'https://shahbanova.ru';
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/gallery/', '/api/'] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
