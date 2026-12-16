import { loadAsset } from './runner'

import { pagesUrl, workerUrl, projectUrl } from './deployment.js'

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

// Guest startup skips these scripts unless a saved account needs restoring.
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
  if (url === 'YOUR_SUPABASE_URL' && key === 'YOUR_SUPABASE_ANON_KEY') {
    if (!config && location.origin === new URL(workerUrl).origin) {
      const response = await fetch(pagesUrl + 'public-config.json', {
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(10000),
      })
      if (!response.ok) return false
      const fallback = await response.json()
      if (
        fallback.url !== projectUrl ||
        typeof fallback.key !== 'string' ||
        !/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(fallback.key)
      )
        return false
      config = { url: projectUrl, key: fallback.key }
    }
    return Boolean(config)
  }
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
const emailKey = 'buglens:email'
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
// Password, email and recovery sessions stay in the isolated in-memory client.
// Only the completed sign-in can save a session for this tab.
const tabKey = 'buglens:account:' + new URL('.', location.href).pathname

export function forgetAccount() {
  try {
    sessionStorage.removeItem(tabKey)
  } catch {
    // Storage can be disabled. The in-memory session still works.
  }
}

export function accountFromSession(client, session) {
  const user = session?.user
  if (!user?.id || !user.email || !(session.expires_at * 1000 > Date.now()))
    throw Error('Missing or expired account')
  const name = user.user_metadata?.display_name
  const expires = session.expires_at * 1000
  try {
    sessionStorage.setItem(
      tabKey,
      JSON.stringify({
        project: config.url,
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires,
      }),
    )
  } catch {
    forgetAccount()
  }
  return {
    client,
    id: user.id,
    email: user.email,
    displayName: typeof name === 'string' ? name.trim().slice(0, 40) : '',
    expires,
  }
}

export async function restoreAccount() {
  let client
  try {
    const saved = JSON.parse(sessionStorage.getItem(tabKey))
    if (!saved) return null
    if (
      !(saved.expires > Date.now()) ||
      !navigator.onLine ||
      !(await prepareAuth()) ||
      saved.project !== config.url
    )
      throw Error('Session unavailable')
    client = await authClient(new AbortController().signal)
    // Supabase validates the token and fetches the current user on restoration.
    const { error } = await client.setSession({
      access_token: saved.access_token,
      refresh_token: saved.refresh_token,
    })
    if (error) throw error
    const session = await verifiedSession(client)
    return accountFromSession(client, session)
  } catch {
    forgetAccount()
    await client?.dispose()
    return null
  }
}

export function watchAccount(account, update) {
  const { client, id } = account
  let active = true
  let timer
  function clear() {
    if (!active) return
    stop()
    forgetAccount()
    update(null)
    void client.dispose()
  }
  // Supabase holds its auth lock during callbacks. Recheck MFA after release.
  const {
    data: { subscription },
  } = client.onAuthStateChange((event, session) => {
    if (!active || event === 'INITIAL_SESSION') return
    if (!session || session.user?.id !== id || event === 'PASSWORD_RECOVERY') {
      clear()
      return
    }
    clearTimeout(timer)
    timer = setTimeout(async () => {
      try {
        const current = await verifiedSession(client)
        if (current.user.id !== id) throw Error('Account changed')
        if (active) update(accountFromSession(client, current))
      } catch {
        clear()
      }
    }, 0)
  })
  function stop() {
    active = false
    clearTimeout(timer)
    subscription.unsubscribe()
  }
  return stop
}

export async function endSession(client) {
  forgetAccount()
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
  const home =
    location.protocol === 'file:' ? null : new URL('.', location.href).href
  const redirect = home ? { emailRedirectTo: home } : {}
  if (action === 'recover')
    return api.resetPasswordForEmail(email, home ? { redirectTo: home } : {})
  if (action === 'resendSignup')
    return api.resend({ type: 'signup', email, options: redirect })
  let userId
  if (action === 'signup' || action === 'password') {
    const { data, error } =
      action === 'signup'
        ? await api.signUp({
            email,
            password,
            options: { ...redirect, data: { display_name: displayName } },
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
    options: { ...redirect, shouldCreateUser: false },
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
  const session = await verifiedSession(api)
  return { data: { user: session.user, session } }
}

async function verifiedSession(api) {
  const { data, error } = await api.getSession()
  if (error || !data.session) throw error || Error('Missing session')
  const level = await api.mfa.getAuthenticatorAssuranceLevel()
  if (level.error || level.data?.currentLevel !== 'aal2')
    throw Error('MFA required')
  return data.session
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
