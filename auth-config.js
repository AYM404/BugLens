// Reject private keys before Vite can substitute them into browser code.
export function publicConfig(env) {
  const url = env.VITE_SUPABASE_URL?.trim().replace(/\/$/, '')
  const key = env.VITE_SUPABASE_ANON_KEY?.trim()
  if (key && !/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(key)) {
    let role
    try {
      if (key.split('.').length === 3)
        role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role
    } catch {}
    if (role !== 'anon')
      throw Error('Use only a Supabase publishable key or legacy anon key.')
  }
  if (url && !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url))
    throw Error('Use your HTTPS Supabase project URL.')
  return url && key ? { url, key } : null
}
