import { loadAsset } from './runner'

let config = import.meta.env.BUGLENS_AUTH
let scripts
function script(src, integrity) {
  return new Promise((resolve, reject) => {
    const tag = document.createElement('script')
    tag.src = src
    tag.referrerPolicy = 'no-referrer'
    if (integrity) {
      tag.integrity = integrity
      tag.crossOrigin = 'anonymous'
    }
    tag.onload = resolve
    tag.onerror = () => reject(Error('Unavailable'))
    document.head.append(tag)
  })
}

// Only load the web scripts when someone opens the account dialog.
export async function prepareAuth() {
  const { sdk, auth } = document.getElementById('root').dataset
  if (!auth || location.protocol === 'file:') return Boolean(config)
  scripts ??= script(
    sdk,
    'sha384-V+KTTH5qFQ2FKXkwDJbJkd5KhuoOBeWMCGwL6IS/ahG129RyLqS6OGJVfo2DPCyJ',
  )
    .catch(() => null) // Fall back to the packaged SDK if the CDN changes.
    .then(() => script(auth))
    .catch((error) => {
      scripts = null
      throw error
    })
  await scripts
  const { SUPABASE_URL, SUPABASE_ANON_KEY: key } = window.bugLensAuth
  const url = SUPABASE_URL.replace(/\/$/, '')
  if (url === 'YOUR_SUPABASE_URL' && key === 'YOUR_SUPABASE_ANON_KEY')
    return Boolean(config)
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)) return false
  if (!/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(key)) {
    try {
      const parts = key.split('.')
      if (
        parts.length !== 3 ||
        JSON.parse(atob(parts[1].replaceAll('-', '+').replaceAll('_', '/')))
          .role !== 'anon'
      )
        return false
    } catch {
      return false
    }
  }
  config = { url, key }
  return true
}
export function workspaceUrl() {
  // The workspace shares this document. Keep the in-memory session and unsaved work.
  if (window.bugLensAuth && location.pathname.endsWith('/index.html')) {
    const home = new URL(window.bugLensAuth.AFTER_LOGIN_URL, location.href)
    if (home.origin === location.origin)
      history.replaceState(
        history.state,
        '',
        home.pathname + location.search + location.hash,
      )
  }
}
const emailKey = 'codetrace:email'
export function rememberEmail(email) {
  try {
    if (email)
      localStorage.setItem(
        emailKey,
        JSON.stringify({ email, until: Date.now() + 30 * 86400000 }),
      )
    else localStorage.removeItem(emailKey)
  } catch {
    return false
  }
  return true
}
export function savedEmail() {
  try {
    const item = JSON.parse(localStorage.getItem(emailKey))
    if (item?.until > Date.now() && typeof item.email === 'string')
      return item.email
    if (item) rememberEmail('')
  } catch {}
  return ''
}
let sdk
async function load() {
  if (window.supabase?.AuthClient) return window.supabase
  if (import.meta.env.DEV) return import('./supabase-client.js')
  const bytes = await loadAsset('supabase.js')
  const url = URL.createObjectURL(
    new Blob([bytes], { type: 'text/javascript' }),
  )
  try {
    return await import(/* @vite-ignore */ url)
  } finally {
    URL.revokeObjectURL(url)
  }
}
export async function authClient(signal) {
  if (!config || !navigator.onLine) throw Error('Unavailable')
  sdk ??= load().catch((e) => {
    sdk = null
    throw e
  })
  const { AuthClient } = await sdk
  signal.throwIfAborted()
  const url = config.url + '/auth/v1'
  return new AuthClient({
    url,
    headers: { apikey: config.key },
    persistSession: false,
    detectSessionInUrl: false,
    autoRefreshToken: false,
    storageKey: 'buglens-' + crypto.randomUUID(),
    fetch: (path, options) => {
      if (!String(path).startsWith(url + '/'))
        throw Error('Invalid destination')
      return fetch(path, {
        ...options,
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      })
    },
  })
}
export async function endSession(client) {
  let revoked = false
  try {
    if (navigator.onLine)
      revoked = !(await client.signOut({ scope: 'local' })).error
  } catch {
  } finally {
    await client.dispose()
  }
  return revoked
}
export async function requestCode(api, action, email, password, displayName) {
  if (action === 'recover')
    return api.resetPasswordForEmail(
      email,
      location.protocol === 'file:'
        ? {}
        : { redirectTo: location.origin + location.pathname },
    )
  if (action === 'resendSignup') return api.resend({ type: 'signup', email })
  let userId
  if (action === 'signup' || action === 'password') {
    const { data, error } =
      action === 'signup'
        ? await api.signUp({
            email,
            password,
            options: { data: { display_name: displayName } },
          })
        : await api.signInWithPassword({ email, password })
    if (error) throw error
    userId = data.user?.id
    if (!userId) throw Error()
    if (!data.session && action === 'signup') {
      // With email confirmation on, signUp itself sends the first code.
      return { purpose: 'signup', userId }
    }
    if (!data.session) throw Error()
    // A password session alone must never be handed to the workspace.
    const logout = await api.signOut({ scope: 'local' })
    if (logout.error) throw logout.error
  }
  const { error } = await api.signInWithOtp({
    email,
    options: { shouldCreateUser: false },
  })
  return { purpose: 'password', userId, error }
}
export async function authenticator(api) {
  const factors = await api.mfa.listFactors()
  if (factors.error) throw factors.error
  if (factors.data.totp.length) return { id: factors.data.totp[0].id }
  if (factors.data.all.some((f) => f.status === 'verified'))
    throw Error('Unsupported factor')
  const { data, error } = await api.mfa.enroll({
    factorType: 'totp',
    issuer: 'BugLens',
  })
  if (error) throw error
  return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret }
}

export async function verifyAuthenticator(api, factorId, code) {
  const result = await api.mfa.challengeAndVerify({ factorId, code })
  if (result.error) throw result.error
  const level = await api.mfa.getAuthenticatorAssuranceLevel()
  if (level.error || level.data?.currentLevel !== 'aal2')
    throw Error('MFA required')
  const { data, error } = await api.getSession()
  return { data: { user: data.session?.user, session: data.session }, error }
}

export function authMessage(error, action) {
  if (error?.status === 429)
    return 'Too many attempts. Wait before trying again.'
  if (!navigator.onLine || !error?.status || error.status >= 500)
    return 'Sign-in is unavailable. Try again later or continue as a guest.'
  if (action === 'check') return 'Invalid code. Try again.'
  if (action === 'signup')
    return error.code === 'weak_password'
      ? 'Choose a stronger password and try again.'
      : 'Could not sign up. Check your details or sign in if you already have an account.'
  if (action === 'password' && error.code === 'invalid_credentials')
    return 'Could not sign in. Check your email and password.'
  if (action === 'password' && error.code === 'email_not_confirmed')
    return 'Confirm your email first. Use Sign up again to request a new confirmation code.'
  if (action === 'change')
    return 'Password change failed. Check your password requirements or request a new code.'
  return 'Could not send a code. Check your email address or try again later.'
}
