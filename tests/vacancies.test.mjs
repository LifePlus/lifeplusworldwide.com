import assert from 'node:assert/strict'
import test from 'node:test'

process.env.VMS_URL = 'https://jobs.example.test'
process.env.VMS_TOKEN = 'synthetic-test-token'

// A fresh module represents a new static build.
let build = 0
const newBuild = () => import(`../src/vacancies.mjs?build=${++build}`)
const vacancy = { id: 1, slug: 'teacher', display: 'Teacher' }
const offline = { listings: null, publicVacancies: [], externalVacancies: [], externalApplications: [] }

test('one snapshot preserves distinct filters for all pages', async t => {
  const feed = await newBuild()
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json([vacancy]))
  const [apply, details] = await Promise.all([feed.getVacancySnapshot(), feed.getVacancySnapshot()])
  assert.equal(apply, details)
  assert.deepEqual(apply.publicVacancies, [vacancy])
  assert.deepEqual(request.mock.calls.map(({ arguments: [url, options] }) => {
    assert.equal(url, 'https://jobs.example.test/api/vacancies')
    assert.equal(options.headers.Authorization, 'Bearer synthetic-test-token')
    assert.ok(options.signal instanceof AbortSignal)
    return JSON.parse(options.body)
  }), [
    { visibility: ['public'], unfilled: true },
    { visibility: ['public', 'corp'], unfilled: true },
    { visibility: 'external' },
    { visibility: 'external', unfilled: true },
  ])
})

test('a valid empty feed still permits the interest form', async t => {
  const feed = await newBuild()
  t.mock.method(globalThis, 'fetch', async () => Response.json([]))
  assert.deepEqual((await feed.getVacancySnapshot()).listings, [])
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
    const feed = await newBuild()
    const request = t.mock.method(globalThis, 'fetch', async () => response())
    const warning = t.mock.method(console, 'warn', () => {})
    assert.deepEqual(await feed.getVacancySnapshot(), offline)
    assert.equal(request.mock.callCount(), 1)
    assert.deepEqual(await feed.fetchEntityVacancies(1), [])
    assert.ok(warning.mock.callCount() > 0)
  })
}

test('entity cards use the public endpoint without credentials', async t => {
  const feed = await newBuild()
  const job = { ...vacancy, page_url: 'https://jobs.example.test/teacher' }
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json([job]))
  assert.deepEqual(await feed.fetchEntityVacancies(7), [job])
  const [url, options] = request.mock.calls[0].arguments
  assert.equal(url.searchParams.get('entity'), '7')
  assert.equal(options.headers, undefined)
})

test('a partial outage cannot leave orphan links and the next build recovers', async t => {
  const feed = await newBuild()
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json([vacancy]))
  request.mock.mockImplementationOnce(async () => new Response('Offline', { status: 503 }), 3)
  t.mock.method(console, 'warn', () => {})
  assert.deepEqual(await feed.getVacancySnapshot(), offline)
  assert.deepEqual(await feed.getVacancySnapshot(), offline)
  assert.equal(request.mock.callCount(), 4)
  const next = await newBuild()
  assert.deepEqual((await next.getVacancySnapshot()).publicVacancies, [vacancy])
})
