// What to change for your product. electron-builder.yml and package.json
// hold the rest: the app's name, ID, scheme and description.

/** The deployed web app this shell shows. */
export const SITE_URL = 'https://app.example.com'

/** Where the app opens. Signed-out visitors are sent on to sign in (web/proxy.ts). */
export const START_PATH = '/dashboard'

/**
 * The link scheme the browser uses to hand a sign-in back. The same as
 * PROTOCOL in web/lib/desktop.ts and `schemes` in electron-builder.yml.
 */
export const PROTOCOL = 'company-template'
