import type { MetadataRoute } from 'next'
import { PRIVATE_PATHS, abs, allowIndexing } from '@/lib/site'

export default function robots(): MetadataRoute.Robots {
  if (!allowIndexing()) {
    return { rules: [{ userAgent: '*', disallow: '/' }] }
  }
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: [...PRIVATE_PATHS] }],
    sitemap: abs('/sitemap.xml'),
  }
}
