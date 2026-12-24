import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchPages } from '../src/datocms.mjs'

const pages = Array.from({ length: 21 }, (_, i) => ({ id: String(i + 1), slug: 'page-' + (i + 1) }))
const site = { faviconMetaTags: [{ tag: 'link' }] }

function mockPages(t, respond) {
  return t.mock.method(globalThis, 'fetch', async (_, options) => {
    const { query } = JSON.parse(options.body)
    const skip = Number(query.match(/skip: (\d+)/)?.[1] ?? 0)
    return Response.json(respond(skip, query))
  })
}

for (const count of [0, 1, 20, 21]) {
  test(`generates every CMS route for ${count} published pages`, async t => {
    const records = pages.slice(0, count)
    const request = mockPages(t, (skip, query) => {
      assert.match(query, /locale: en/)
      assert.match(query, /first: 20/)
      return { data: { _site: site, allPages: records.slice(skip, skip + 20) } }
    })
    const { data } = await fetchPages()
    assert.deepEqual(data.allPages, records)
    assert.deepEqual(data._site, site)
    assert.equal(request.mock.callCount(), count < 20 ? 1 : 2)
  })
}

test('fails on an incomplete or repeated batch instead of dropping live pages', async t => {
  const request = mockPages(t, skip => skip ? { errors: [{ message: 'unavailable' }] }
    : { data: { allPages: pages.slice(0, 20) } })
  await assert.rejects(fetchPages(), /offset 20/)
  request.mock.restore()
  mockPages(t, () => ({ data: { allPages: pages.slice(0, 20) } }))
  await assert.rejects(fetchPages(), /repeated/)
})
