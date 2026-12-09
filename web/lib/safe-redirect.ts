const PROBE_ORIGIN = 'http://app.invalid'

/**
 * Returns path when it is a same-origin relative path, otherwise fallback.
 * Prevents open redirects through ?callbackUrl=: a crafted link can't send a
 * visitor to another site after they sign in. The path is resolved the way a
 * browser would (which strips tabs and newlines) and must stay on our origin.
 * From the news project.
 */
export function safeRedirect(path: string | null | undefined, fallback = '/'): string {
  if (!path || !path.startsWith('/') || /[\u0000-\u001f\u007f\\]/.test(path)) {
    return fallback
  }
  try {
    if (new URL(path, PROBE_ORIGIN).origin !== PROBE_ORIGIN) return fallback
  } catch {
    return fallback
  }
  return path
}
