// The site's name, description and canonical URL, in one place: the root
// layout's metadata, robots.txt, the sitemap and the web manifest all read
// it. Rename the app here. (From Gigz and ActionChallenge, which each built
// the same.)

type Env = Record<string, string | undefined>

/** The canonical origin: NEXT_PUBLIC_SITE_URL, else Vercel's production domain, else localhost. */
export function siteUrl(env: Env = process.env): string {
  const explicit = env.NEXT_PUBLIC_SITE_URL?.trim()
  if (explicit) return explicit.replace(/\/+$/, '')
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  if (vercel) return `https://${vercel}`
  return 'http://localhost:3000'
}

/**
 * Whether search engines may index this deployment. Off with
 * NEXT_PUBLIC_NO_INDEX=true (set it on staging) and on Vercel previews, so
 * they never compete with production in search results.
 */
export function allowIndexing(env: Env = process.env): boolean {
  if (env.NEXT_PUBLIC_NO_INDEX?.trim() === 'true') return false
  return env.VERCEL_ENV !== 'preview' && env.VERCEL_ENV !== 'development'
}

export const SITE = {
  name: 'App',
  description: 'Fullstack template',
  url: siteUrl(),
} as const

/** An absolute URL on the site. */
export function abs(path: string, base: string = SITE.url): string {
  return new URL(path, base).toString()
}

/** Pages listed in the sitemap. Add public pages here as you build them. */
export const PUBLIC_PAGES = ['/'] as const

/** Kept out of search engines: the API and signed-in areas. */
export const PRIVATE_PATHS = ['/api/', '/dashboard', '/settings'] as const
