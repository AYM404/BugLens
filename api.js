import { pace, statusMethod } from './src/codeforces.js'
import { workerUrl, pagesUrl } from './src/deployment.js'

const origins = new Set([new URL(workerUrl).origin, new URL(pagesUrl).origin])
let contests,
  expires = 0

// Only proxy fixed public methods. Do not forward browser headers or credentials.
export async function handleApi(request, upstream = fetch, schedule = pace()) {
  const { pathname, searchParams, origin } = new URL(request.url)
  const source = request.headers.get('Origin')
  const headers = { Vary: 'Origin', 'Cache-Control': 'no-store' }
  const reply = (data, status = 200) => Response.json(data, { status, headers })
  if (source && source !== origin && !origins.has(source))
    return reply({ error: 'Origin not allowed.' }, 403)
  if (source) headers['Access-Control-Allow-Origin'] = source
  if (request.method === 'OPTIONS')
    return new Response(null, {
      status: 204,
      headers: { ...headers, 'Access-Control-Allow-Methods': 'GET' },
    })
  if (request.method !== 'GET') return reply({ error: 'Use GET.' }, 405)
  if (!['/api/history', '/api/rating', '/api/problems'].includes(pathname))
    return reply({ error: 'Unknown method.' }, 404)
  const handle = searchParams.get('handle') || ''
  let method
  if (pathname !== '/api/problems') {
    try {
      method = statusMethod(handle, Number(searchParams.get('from') ?? 1))
    } catch {
      return reply({ error: 'Invalid handle or offset.' }, 400)
    }
  }
  const read = (path) =>
    schedule(async () => {
      const res = await upstream('https://codeforces.com/api/' + path, {
        redirect: 'manual',
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(16000)]),
      })
      if (!res.ok) throw Error()
      const data = await res.json()
      if (data.status !== 'OK') throw Error()
      return data.result
    }, request.signal)
  try {
    if (pathname === '/api/problems') {
      const { problems } = await read('problemset.problems')
      return reply(
        problems
          .filter((p) => p.rating && p.contestId)
          .map(({ contestId, index, rating, name, tags }) => ({
            contestId,
            index,
            rating,
            name,
            tags,
          })),
      )
    }
    if (pathname === '/api/rating')
      return reply(await read('user.rating?handle=' + handle))
    const status = await read(method)
    const ids = new Set(status.map((s) => s.contestId))
    if (ids.size && Date.now() > expires) {
      contests = await read('contest.list?gym=false')
      expires = Date.now() + 900000
    }
    return reply({
      status,
      contests: (contests || []).filter((c) => ids.has(c.id)),
    })
  } catch {
    return reply(
      { error: 'Check the handle, retry later or import a file.' },
      502,
    )
  }
}
