// Public browser configuration. Replace both placeholders before building Pages.
// Use only a publishable key or legacy anon key from this project.
const SUPABASE_URL = 'YOUR_SUPABASE_URL'
const SUPABASE_ANON_KEY = 'YOUR_SUPABASE_ANON_KEY'
const AFTER_LOGIN_URL = './'
const SEL = {
  email: '#access-email',
  password: '#access-secret',
  displayName: '#access-name',
  agreement: '#agreement',
  permission: '#permission',
}
window.bugLensAuth = { SUPABASE_URL, SUPABASE_ANON_KEY, AFTER_LOGIN_URL, SEL }
