import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handleApi } from '../api.js'
import worker from '../worker.js'
import { apiUrl, pagesUrl, workerUrl } from '../src/deployment.js'

const origin = new URL(pagesUrl).origin
const request = (path, source = origin, method = 'GET') =>
  new Request(workerUrl + path, { headers: { Origin: source }, method })

test('Both builds reach the same HTTPS API, local development stays local', () => {
  const path = './api/history?handle=test&from=1'
  for (const site of [origin, new URL(workerUrl).origin])
    assert.equal(apiUrl(path, site), workerUrl + path.slice(2))
  assert.equal(
    apiUrl(path, 'http://localhost:3000'),
    'http://localhost:3000/' + path.slice(2),
  )
})

test('Worker serves static files and redirects the large download to Pages', async () => {
  const env = { ASSETS: { fetch: () => new Response('site') } }
  assert.equal(await (await worker.fetch(request(''), env)).text(), 'site')
  const zip = await worker.fetch(request('BugLens-offline.zip'), env)
  assert.equal(zip.headers.get('Location'), pagesUrl + 'BugLens-offline.zip')
})

test('Codeforces API restricts origins, methods and upstream paths', async () => {
  const calls = []
  const upstream = async (url, options) => {
    calls.push({ url, options })
    return Response.json({ status: 'OK', result: [] })
  }
  const path = 'api/history?handle=test&from=1'
  for (const [req, status] of [
    [request(path, 'https://unrelated.example'), 403],
    [request(path, origin, 'POST'), 405],
    [request('api/unknown'), 404],
    [request('api/rating?handle=x%26url=evil'), 400],
    [request('api/history?handle=x&from=4'), 400],
    [request(path, origin, 'OPTIONS'), 204],
  ])
    assert.equal((await handleApi(req, upstream)).status, status)
  assert.equal(calls.length, 0)
  const response = await handleApi(request(path), upstream)
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin)
  assert.equal(response.headers.has('Access-Control-Allow-Credentials'), false)
  assert.deepEqual(await response.json(), { status: [], contests: [] })
  assert.equal(
    calls[0].url,
    'https://codeforces.com/api/user.status?handle=test&from=1&count=500',
  )
  assert.equal(calls[0].options.redirect, 'manual')
  assert.equal(calls[0].options.headers, undefined)
  const failure = await handleApi(request(path), () => {
    throw Error('private diagnostic')
  })
  assert.equal(failure.status, 502)
  assert.doesNotMatch(await failure.text(), /private diagnostic/)
})
