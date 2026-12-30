import path from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell, type WebContents } from 'electron'
import { PROTOCOL, SITE_URL, START_PATH } from './config'
import { linkInArgs, linkTarget, sealedSignIn } from './links'

// APP_URL_OVERRIDE points a development shell at another server; installed apps ignore it.
const APP_URL = new URL((!app.isPackaged && process.env.APP_URL_OVERRIDE) || SITE_URL)
const ASSETS = path.join(__dirname, '..', 'assets')

const WINDOW: Electron.BrowserWindowConstructorOptions = {
  width: 1280,
  height: 800,
  minWidth: 400,
  minHeight: 500,
  autoHideMenuBar: true,
  icon: path.join(ASSETS, 'icon.png'),
  webPreferences: {
    preload: path.join(__dirname, 'preload.js'),
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    plugins: true, // the built-in PDF viewer
  },
}

/** What the product's own pages may use; every other permission, and every other site, is refused. */
const PERMISSIONS = new Set(['clipboard-read', 'clipboard-sanitized-write', 'fullscreen', 'notifications'])

let mainWindow: BrowserWindow | null = null
/** The page waiting for a sign-in to come back from the browser. */
let signingIn: WebContents | null = null
/** The product page each window failed to load, for the offline page to try again. */
const failedPages = new WeakMap<WebContents, string>()

const isApp = (url: string) => URL.parse(url)?.origin === APP_URL.origin

function openInBrowser(url: string) {
  if (linkTarget(url, APP_URL.origin) !== 'blocked') void shell.openExternal(url)
}

async function createMainWindow() {
  const win = new BrowserWindow(WINDOW)
  mainWindow = win
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null
  })
  // A failed load is shown by did-fail-load below.
  await win.loadURL(new URL(START_PATH, APP_URL).href).catch(() => {})
}

function focusApp() {
  const win = (signingIn && BrowserWindow.fromWebContents(signingIn)) ?? mainWindow
  if (!win) return void createMainWindow()
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

function handleLink(link: string | undefined) {
  const sealed = link && sealedSignIn(link)
  if (sealed && signingIn && isApp(signingIn.getURL())) signingIn.send('sign-in:sealed', sealed)
}

/** Keeps every window on the product: other sites go to the system browser. */
function guard(contents: WebContents) {
  contents.setWindowOpenHandler(({ url }) => {
    if (linkTarget(url, APP_URL.origin) === 'app') return { action: 'allow', overrideBrowserWindowOptions: WINDOW }
    openInBrowser(url)
    return { action: 'deny' }
  })

  const stayInApp = (event: Electron.Event<{ url: string; isMainFrame: boolean }>) => {
    if (!event.isMainFrame || linkTarget(event.url, APP_URL.origin) === 'app') return
    event.preventDefault()
    openInBrowser(event.url)
    // The web app opens a blank window, then points it at a file's address.
    // With the file in the browser, the blank window has no use.
    if (['', 'about:blank'].includes(contents.getURL())) setImmediate(() => !contents.isDestroyed() && contents.close())
  }
  contents.on('will-navigate', stayInApp)
  contents.on('will-redirect', stayInApp)

  contents.on('did-fail-load', (_event, code, _description, url, isMainFrame) => {
    const ABORTED = -3 // replaced by another navigation, not a failure
    if (!isMainFrame || code === ABORTED || !isApp(url)) return
    failedPages.set(contents, url)
    void contents.loadFile(path.join(ASSETS, 'offline.html'))
  })

  // Electron silently refuses to close a page with unsaved work; ask, as a browser does.
  contents.on('will-prevent-unload', (event) => {
    const win = BrowserWindow.fromWebContents(contents)
    const options = {
      type: 'question' as const,
      buttons: ['Stay', 'Leave'],
      defaultId: 0,
      cancelId: 0,
      message: 'Leave this page?',
      detail: 'Changes you made may not be saved.',
    }
    const choice = win ? dialog.showMessageBoxSync(win, options) : dialog.showMessageBoxSync(options)
    if (choice === 1) event.preventDefault()
  })

  contents.on('destroyed', () => {
    if (signingIn === contents) signingIn = null
  })
}

function buildMenu() {
  const history = (offset: -1 | 1) => () => {
    const nav = BrowserWindow.getFocusedWindow()?.webContents.navigationHistory
    if (offset < 0) nav?.goBack()
    else nav?.goForward()
  }
  const mac = process.platform === 'darwin'
  return Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' as const }] : []),
    { role: 'fileMenu' },
    { role: 'editMenu' },
    {
      label: 'Go',
      submenu: [
        { label: 'Back', accelerator: mac ? 'Cmd+[' : 'Alt+Left', click: history(-1) },
        { label: 'Forward', accelerator: mac ? 'Cmd+]' : 'Alt+Right', click: history(1) },
      ],
    },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
  ])
}

// A sign-in link starts a second copy on Linux and Windows; it passes the
// link to the running one and quits.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', (_event, args) => {
    focusApp()
    handleLink(linkInArgs(args))
  })
  // macOS delivers links here.
  app.on('open-url', (event, url) => {
    event.preventDefault()
    if (!app.isReady()) return
    focusApp()
    handleLink(url)
  })
  app.on('web-contents-created', (_event, contents) => guard(contents))
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
  app.on('activate', () => {
    if (app.isReady() && BrowserWindow.getAllWindows().length === 0) void createMainWindow()
  })

  ipcMain.handle('sign-in:start', async (event, key: unknown) => {
    if (!event.senderFrame || !isApp(event.senderFrame.url)) throw new Error('Not allowed')
    if (typeof key !== 'string' || !/^[\w-]{1,200}$/.test(key)) throw new Error('Bad key')
    signingIn = event.sender
    // In the fragment, the key stays out of server logs.
    await shell.openExternal(new URL(`/desktop/sign-in#key=${key}`, APP_URL).href)
  })

  ipcMain.on('offline:retry', ({ sender }) => {
    const url = failedPages.get(sender)
    // Another failure is shown by did-fail-load.
    if (url) sender.loadURL(url).catch(() => {})
  })

  void app.whenReady().then(() => {
    // Installers register the scheme on Linux; in development scripts/register-protocol.mjs does.
    if (app.isPackaged && process.platform !== 'linux') app.setAsDefaultProtocolClient(PROTOCOL)
    session.defaultSession.setPermissionRequestHandler((_contents, permission, allow, details) => {
      allow(PERMISSIONS.has(permission) && isApp(details.requestingUrl))
    })
    session.defaultSession.setPermissionCheckHandler(
      (_contents, permission, origin) => PERMISSIONS.has(permission) && isApp(origin),
    )
    Menu.setApplicationMenu(buildMenu())
    return createMainWindow()
  })
}
