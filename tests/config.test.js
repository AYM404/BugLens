import { test } from 'node:test'
import assert from 'node:assert/strict'
import { publicConfig } from '../auth-config.js'
import { randomUUID } from 'node:crypto'
test('Guest default, valid hosted project and only browser keys', () => {
  const cfg = (host, key) =>
    publicConfig({ VITE_SUPABASE_URL: host, VITE_SUPABASE_ANON_KEY: key })
  const url = 'https://example.supabase.co'
  const pub = 'sb_publishable_' + randomUUID()
  const key = (role) =>
    'x.' + Buffer.from(JSON.stringify({ role })).toString('base64url') + '.z'
  assert.equal(cfg(), null)
  assert.equal(cfg(url), null)
  assert.deepEqual(cfg(url + '/', pub), { url, key: pub })
  assert.equal(cfg(url, key('anon')).key, key('anon'))
  for (const bad of [key('service_role'), 'sb_secret_' + randomUUID(), 'bad'])
    assert.throws(() => cfg(url, bad))
  for (const bad of [
    url + '.example.org',
    url + '/auth',
    'http://example.supabase.co',
  ])
    assert.throws(() => cfg(bad, pub))
})
