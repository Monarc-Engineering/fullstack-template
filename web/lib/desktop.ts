/** What the desktop app's preload script offers the pages it shows (desktop/src/preload.ts; keep the two in step). */
export interface DesktopBridge {
  /** Opens /desktop/sign-in in the system browser, which seals its result to `key`. */
  startSignIn: (key: string) => Promise<void>
  /** Calls back with the sealed result; returns an unsubscribe function. */
  onSignIn: (callback: (sealed: string) => void) => () => void
}

declare global {
  interface Window {
    desktopApp?: DesktopBridge
  }
}

/** The desktop app's bridge, or undefined in a browser. */
export function desktopBridge(): DesktopBridge | undefined {
  return typeof window === 'undefined' ? undefined : window.desktopApp
}

/** The desktop app's link scheme; the same as PROTOCOL in desktop/src/config.ts. */
const PROTOCOL = 'company-template'

/** The link that takes a sealed sign-in from the browser back to the desktop app. */
export function desktopSignInLink(sealed: string) {
  return `${PROTOCOL}://sign-in?sealed=${sealed}`
}
