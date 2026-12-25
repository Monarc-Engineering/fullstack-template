// Passes a secret from the system browser to the desktop app through a
// custom-scheme link, which other programs on the computer could see. The app makes
// a one-time key pair and gives the browser the public half; what the browser
// seals with it only that app window can open (ECDH P-256, then AES-GCM).

const CURVE = { name: 'ECDH', namedCurve: 'P-256' } as const

export function base64Url(bytes: ArrayBuffer | Uint8Array) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}

function decode(text: string) {
  return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
}

function importPublicKey(key: string) {
  return crypto.subtle.importKey('raw', decode(key), CURVE, false, [])
}

function sharedKey(privateKey: CryptoKey, publicKey: CryptoKey, use: 'encrypt' | 'decrypt') {
  return crypto.subtle.deriveKey({ name: 'ECDH', public: publicKey }, privateKey, { name: 'AES-GCM', length: 256 }, false, [use])
}

export interface Handoff {
  /** The public key, safe in a URL. */
  key: string
  /** Opens what was sealed to `key`; rejects anything else. */
  open: (sealed: string) => Promise<string>
}

export async function createHandoff(): Promise<Handoff> {
  const pair = await crypto.subtle.generateKey(CURVE, false, ['deriveKey'])
  return {
    key: base64Url(await crypto.subtle.exportKey('raw', pair.publicKey)),
    async open(sealed) {
      const [from = '', iv = '', data = ''] = sealed.split('.')
      const key = await sharedKey(pair.privateKey, await importPublicKey(from), 'decrypt')
      return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decode(iv) }, key, decode(data)))
    },
  }
}

/** Seals `secret` so only the holder of `key`'s private half can read it. */
export async function seal(secret: string, key: string): Promise<string> {
  const pair = await crypto.subtle.generateKey(CURVE, false, ['deriveKey'])
  const shared = await sharedKey(pair.privateKey, await importPublicKey(key), 'encrypt')
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, shared, new TextEncoder().encode(secret))
  return [await crypto.subtle.exportKey('raw', pair.publicKey), iv, data].map(base64Url).join('.')
}
