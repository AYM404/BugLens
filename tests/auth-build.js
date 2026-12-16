import { build } from 'vite'
import { randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { standalone } from '../offline.js'
import { publicConfig } from '../auth-config.js'
const dist = 'test-results/auth-fixture'
process.env.VITE_SUPABASE_URL = 'https://buglens-test.supabase.co'
process.env.VITE_SUPABASE_ANON_KEY = 'sb_publishable_' + randomUUID()
process.env.VITE_PRIVACY_EMAIL = 'office@example.org'
await build({ logLevel: 'error', build: { outDir: dist } })
writeFileSync(dist + '/local.html', standalone(dist, publicConfig(process.env)))
