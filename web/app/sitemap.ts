import type { MetadataRoute } from 'next'
import { PUBLIC_PAGES, abs } from '@/lib/site'

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PAGES.map((path) => ({ url: abs(path) }))
}
