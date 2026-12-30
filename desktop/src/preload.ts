/// <reference lib="dom" />
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'

// All the web app can ask of the shell. Its other half is DesktopBridge in
// web/lib/desktop.ts; keep the two in step.
contextBridge.exposeInMainWorld('desktopApp', {
  /** Opens the browser's sign-in page, which seals its result to `key`. */
  startSignIn: (key: string): Promise<void> => ipcRenderer.invoke('sign-in:start', key),
  /** Calls back with the sealed result; returns an unsubscribe function. */
  onSignIn: (callback: (sealed: string) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, sealed: string) => callback(sealed)
    ipcRenderer.on('sign-in:sealed', listener)
    return () => ipcRenderer.off('sign-in:sealed', listener)
  },
})

// Only the offline page (assets/offline.html) is a file. It asks for a retry
// without naming an address: main.ts knows which page failed.
if (location.protocol === 'file:') {
  contextBridge.exposeInMainWorld('offlinePage', { retry: () => ipcRenderer.send('offline:retry') })
}
