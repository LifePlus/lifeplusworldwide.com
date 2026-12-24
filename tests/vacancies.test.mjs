import assert from 'node:assert/strict'
import test from 'node:test'
import * as feed from '../src/vacancies.mjs'

process.env.VMS_URL = 'https://jobs.example.test'
process.env.VMS_TOKEN = 'synthetic-test-token'

const vacancy = { id: 1, slug: 'teacher', display: 'Teacher' }

test('preserves the distinct listing, public and external filters', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json([vacancy]))
  const external = { visibility: 'external', unfilled: true }
  assert.deepEqual(await feed.fetchVacancies(), [vacancy])
  assert.deepEqual(await feed.fetchPublicVacancies(), [vacancy])
  assert.deepEqual(await feed.fetchPublicVacancies(external), [vacancy])
  assert.deepEqual(request.mock.calls.map(({ arguments: [url, options] }) => {
    assert.equal(url, 'https://jobs.example.test/api/vacancies')
    assert.equal(options.headers.Authorization, 'Bearer synthetic-test-token')
    assert.ok(options.signal instanceof AbortSignal)
    return JSON.parse(options.body)
  }), [
    { visibility: ['public', 'corp'], unfilled: true },
    { visibility: ['public'], unfilled: true },
    external,
  ])
})

test('a valid empty feed still permits the interest form', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json([]))
  assert.deepEqual(await feed.fetchVacancies(), [])
})

for (const [name, response] of Object.entries({
  'maintenance HTML': () => new Response('<html><body>Offline</body></html>'),
  'HTTP error': () => Response.json([vacancy], { status: 503 }),
  'unexpected object': () => Response.json({ message: 'Unavailable' }),
  'missing slug': () => Response.json([{}]),
  'invalid records': () => Response.json([null, {}]),
  'network failure': () => { throw new TypeError('fetch failed') },
  'timeout': () => { throw new DOMException('Timed out', 'TimeoutError') },
})) {
  test(name + ' skips vacancy routes and disables unavailable forms', async t => {
    t.mock.method(globalThis, 'fetch', async () => response())
    const warning = t.mock.method(console, 'warn', () => {})
    assert.deepEqual(await feed.fetchPublicVacancies(), [])
    assert.equal(await feed.fetchVacancies(), null)
    assert.deepEqual(await feed.fetchEntityVacancies(1), [])
    assert.ok(warning.mock.callCount() > 0)
  })
}

test('entity cards use the public endpoint without credentials', async t => {
  const job = { ...vacancy, page_url: 'https://jobs.example.test/teacher' }
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json([job]))
  assert.deepEqual(await feed.fetchEntityVacancies(7), [job])
  const [url, options] = request.mock.calls[0].arguments
  assert.equal(url.searchParams.get('entity'), '7')
  assert.equal(options.headers, undefined)
})

test('a later healthy request returns jobs again', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json([vacancy]))
  request.mock.mockImplementationOnce(async () => new Response('Offline', { status: 503 }))
  t.mock.method(console, 'warn', () => {})
  assert.deepEqual(await feed.fetchPublicVacancies(), [])
  assert.deepEqual(await feed.fetchPublicVacancies(), [vacancy])
})
