import 'server-only'

/**
 * 사용자 API 키 암호화 (AES-GCM, WebCrypto — Node 와 Cloudflare Workers 모두 동작).
 * 암호화 키는 서버 환경변수 SECRETS_KEY (32바이트 base64). 저장 형식: v1.<iv>.<암호문> (base64url)
 */
const b64u = {
  enc: (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  dec: (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)),
}

export const isSecretsConfigured = Boolean(process.env.SECRETS_KEY)

let keyPromise: Promise<CryptoKey> | null = null
function getKey() {
  const raw = process.env.SECRETS_KEY
  if (!raw) throw new Error('SECRETS_KEY 가 설정되지 않았어요.')
  keyPromise ??= (async () => {
    const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))
    if (bytes.length !== 32) throw new Error('SECRETS_KEY 는 32바이트여야 해요.')
    return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt'])
  })()
  return keyPromise
}

/** aad 로 사용자 id 를 묶어서, 다른 사람 행에 복사해 넣은 암호문은 풀리지 않게 한다 */
export async function encryptSecret(plain: string, aad: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(aad) },
    await getKey(),
    new TextEncoder().encode(plain),
  )
  return `v1.${b64u.enc(iv)}.${b64u.enc(new Uint8Array(ct))}`
}

export async function decryptSecret(stored: string, aad: string) {
  const [v, iv, ct] = stored.split('.')
  if (v !== 'v1' || !iv || !ct) throw new Error('알 수 없는 형식이에요.')
  const pt = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: b64u.dec(iv), additionalData: new TextEncoder().encode(aad) },
    await getKey(),
    b64u.dec(ct),
  )
  return new TextDecoder().decode(pt)
}
