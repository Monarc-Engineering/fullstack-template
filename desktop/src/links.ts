import { PROTOCOL } from './config'

const OUTSIDE = new Set(['https:', 'http:', 'mailto:', 'tel:'])

/**
 * Where a link belongs. The product's own pages open in the app (as do the blank and
 * blob: windows it fills itself), the rest of the web opens in the system
 * browser, and anything else (file:, other apps' schemes) doesn't open.
 */
export function linkTarget(url: string, appOrigin: string): 'app' | 'browser' | 'blocked' {
  if (url === '' || url === 'about:blank') return 'app'
  const parsed = URL.parse(url)
  if (!parsed) return 'blocked'
  if (parsed.origin === appOrigin) return 'app'
  return OUTSIDE.has(parsed.protocol) ? 'browser' : 'blocked'
}

/** The sealed sign-in carried by a <scheme>://sign-in link, or null for anything else. */
export function sealedSignIn(link: string): string | null {
  const parsed = URL.parse(link)
  if (parsed?.protocol !== `${PROTOCOL}:` || parsed.host !== 'sign-in') return null
  const sealed = parsed.searchParams.get('sealed')
  return sealed && /^[\w.-]{1,8192}$/.test(sealed) ? sealed : null
}

/** The <scheme>:// link among a launch's arguments, how Linux and Windows deliver one. */
export function linkInArgs(args: string[]): string | undefined {
  return args.find((arg) => arg.startsWith(`${PROTOCOL}://`))
}
