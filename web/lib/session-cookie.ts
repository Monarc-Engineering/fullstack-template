// The session cookie's name, in its own module so proxy.ts can check for it
// without loading firebase-admin (lib/session.ts).
export const SESSION_COOKIE = 'session'
