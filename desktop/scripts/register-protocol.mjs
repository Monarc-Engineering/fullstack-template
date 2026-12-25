// Points the app's sign-in links at this checkout, so signing in can come back from the
// browser during development. Linux only: an installed app does this itself.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import path from 'node:path'
import config from '../dist/config.js'

if (process.platform === 'linux') {
  const electron = createRequire(import.meta.url)('electron')
  const { PROTOCOL } = config
  const root = path.resolve(import.meta.dirname, '..')
  const dir = path.join(process.env.XDG_DATA_HOME || path.join(homedir(), '.local/share'), 'applications')
  mkdirSync(dir, { recursive: true })
  writeFileSync(
    path.join(dir, `${PROTOCOL}-dev.desktop`),
    `[Desktop Entry]
Type=Application
Name=${PROTOCOL} (development)
Exec="${electron}" "${root}" %u
Icon=${path.join(root, 'assets/icon.png')}
NoDisplay=true
MimeType=x-scheme-handler/${PROTOCOL};
`,
  )
  execFileSync('xdg-mime', ['default', `${PROTOCOL}-dev.desktop`, `x-scheme-handler/${PROTOCOL}`], { stdio: 'inherit' })
}
