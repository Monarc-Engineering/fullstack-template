# Desktop app

A thin Electron shell around the deployed web app. It holds no product code: a web deploy reaches desktop users without an app update.

## Make it yours

| Change | Where |
|---|---|
| Site address and start page | `src/config.ts` |
| Link scheme, `company-template` (all three must match) | `src/config.ts`, `electron-builder.yml`, `PROTOCOL` in `web/lib/desktop.ts` |
| App name, ID and executable | `electron-builder.yml`, `package.json` (`desktopName` is `<executableName>.desktop`) |
| Icons | `build/icon.png` (1024×1024), `assets/icon.png` (256×256) |

## Develop

```bash
pnpm install
pnpm dev         # http://localhost:3000 (run `pnpm dev` in web/ first)
pnpm dev:live    # the deployed site in src/config.ts: real data
pnpm typecheck && pnpm test
```

`APP_URL_OVERRIDE=https://… pnpm dev` points it at another server. Installed apps ignore it.

The scripts use POSIX shell syntax; on Windows, run them from Git Bash or WSL.

On Linux, both write `~/.local/share/applications/company-template-dev.desktop` and make it the handler for `company-template://` links, so Google sign-in can come back from the browser.

To undo that, delete the file and the `x-scheme-handler/company-template` line in `~/.config/mimeapps.list`. Do this before testing an installed package, or its sign-in links keep opening this checkout.

## Package

```bash
pnpm dist        # release/*.pacman and release/*.deb
```

On Arch, packaging needs `sudo pacman -S libxcrypt-compat`.

There is no AppImage: it isn't installed, so sign-in links can't find it. Windows and macOS builds aren't set up yet.

## How it works

- `src/main.ts`: windows, menu, permissions and the sign-in link. The product's own pages open in the app; every other site opens in the system browser.
- `src/links.ts`: the rules for which links open where.
- `src/preload.ts`: `window.desktopApp`, all the web app can ask of the shell. Its types are in `web/lib/desktop.ts`; change both together.
- `assets/offline.html`: shown when the site can't be reached.

Google sign-in goes through the system browser; see "Google sign-in in the desktop app" in `web/docs/auth.md`.

Push notifications don't work here: Firebase web push needs a browser push service, which Electron lacks.
