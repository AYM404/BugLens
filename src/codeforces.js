import { apiUrl } from './deployment.js'
const pageSize = 500,
  cap = 25000
export function statusMethod(handle, from) {
  if (
    !/^[a-zA-Z0-9_.-]{1,32}$/.test(handle) ||
    !Number.isInteger(from) ||
    from < 1 ||
    from > cap ||
    (from - 1) % pageSize
  )
    throw Error('Invalid handle or page offset.')
  return 'user.status?handle=' + handle + '&from=' + from + '&count=' + pageSize
}
// Serialize all callers sharing this proxy or browser tab.
export function pace() {
  let queue = Promise.resolve(),
    next = 0
  return (task, signal) => {
    const run = queue.then(async () => {
      signal?.throwIfAborted()
      const delay = next - Date.now()
      if (delay > 0)
        await new Promise((resolve, reject) => {
          const abort = () => {
            clearTimeout(timer)
            reject(signal.reason)
          }
          const timer = setTimeout(() => {
            signal?.removeEventListener('abort', abort)
            resolve()
          }, delay)
          signal?.addEventListener('abort', abort, { once: true })
        })
      signal?.throwIfAborted()
      next = Date.now() + 2100
      return task()
    })
    queue = run.catch(() => {})
    return run
  }
}
const directQueue = pace()
export const directApi = () => location.protocol === 'file:'
export async function api(path, signal, direct = directApi()) {
  const read = async () => {
    const res = await fetch(
      direct
        ? 'https://codeforces.com/api/' + path
        : apiUrl(path, location.origin),
      {
        signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
      },
    )
    if (!res.ok)
      throw Error('Codeforces returned ' + res.status + '. Try again later.')
    const body = await res.json()
    if (body.error || (direct && body.status !== 'OK'))
      throw Error(body.error || 'Codeforces could not complete the request.')
    return direct ? body.result : body
  }
  return directQueue(read, signal)
}
export async function loadHistory(
  handle,
  signal,
  progress,
  direct = directApi(),
  get = api,
) {
  const status = [],
    rounds = new Map(),
    ids = new Set()
  for (let from = 1; from <= cap; from += pageSize) {
    signal.throwIfAborted()
    const method = statusMethod(handle, from)
    const response = await get(
      direct ? method : './api/history?handle=' + handle + '&from=' + from,
      signal,
      direct,
    )
    const page = direct ? response : response.status
    if (!Array.isArray(page)) throw Error('Invalid history response.')
    for (const c of response.contests || []) rounds.set(c.id, c)
    for (const s of page.slice(0, pageSize)) {
      if (s.id != null && ids.has(s.id)) continue
      ids.add(s.id)
      status.push(s)
    }
    progress(Math.min(from - 1 + page.length, cap))
    if (page.length < pageSize) break
  }
  const contests = direct
    ? await get('contest.list?gym=false', signal, true)
    : [...rounds.values()]
  let ratings = []
  try {
    const result = await get(
      direct ? 'user.rating?handle=' + handle : './api/rating?handle=' + handle,
      signal,
      direct,
    )
    if (Array.isArray(result)) ratings = result
  } catch {
    /* Rating changes are optional. */
  }
  signal.throwIfAborted()
  return { status, contests, ratings }
}
