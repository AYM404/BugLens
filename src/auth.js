import { loadAsset } from './runner'

const config = import.meta.env.BUGLENS_AUTH
export const configured = Boolean(config)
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
