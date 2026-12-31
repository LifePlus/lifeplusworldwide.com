import assert from 'node:assert/strict'
import test from 'node:test'
import postmark from 'postmark'
import { handler } from '../netlify/functions/submit-contact.js'

const visitor = { name: 'Test Visitor', email: 'visitor@example.test', question: 'Partner with LifePlus' }
const records = { ...visitor, question: 'Student records request', school: 'TIS', years: '12+', dob: '2004-02-29' }
const post = (data, overrides = {}) => handler({
  httpMethod: 'POST',
  headers: { 'content-type': 'application/json; charset=UTF-8' },
  body: JSON.stringify(data),
  ...overrides,
})

function mockMail(t, send = async () => ({})) {
  const sendEmail = t.mock.fn(send)
  const client = t.mock.method(postmark, 'ServerClient', function () { return { sendEmail } })
  return { client, sendEmail }
}

test('unsupported methods and media types never reach Postmark', async t => {
  const { client } = mockMail(t)
  for (const httpMethod of ['GET', 'OPTIONS', 'PUT', 'DELETE']) {
    const reply = await handler({ httpMethod })
    assert.equal(reply.statusCode, 405)
    assert.equal(reply.headers.Allow, 'POST')
    assert.equal(reply.headers['Cache-Control'], 'no-store')
    assert.deepEqual(JSON.parse(reply.body), { message: 'Method not allowed' })
  }
  for (const headers of [{}, { 'content-type': 'text/plain' }]) {
    assert.equal((await post(visitor, { headers })).statusCode, 415)
  }
  assert.equal(client.mock.callCount(), 0)
})

test('invalid JSON and invalid fields give one safe error without sending anything', async t => {
  const { client } = mockMail(t)
  const inputs = [
    undefined, '', '{', 'null', '[]', 'true', '{}',
    ...[
      { ...visitor, name: '   ' }, { ...visitor, question: 'Other' }, { ...visitor, question: 'constructor' },
      { ...visitor, email: 'invalid' }, { ...visitor, phone: {} }, { ...visitor, phone: '0'.repeat(51) },
      { ...visitor, message: [] }, { ...visitor, message: 'x'.repeat(5001) },
      { ...records, dob: '2003-02-29' }, { ...records, dob: '2999-01-01' }, { ...records, dob: '' },
      { ...records, school: 'unknown' }, { ...records, school: ['TIS'] }, { ...records, years: '13' },
    ].map(value => JSON.stringify(value)),
  ]
  for (const body of inputs) {
    const reply = await post(null, { body })
    assert.equal(reply.statusCode, 400)
    assert.deepEqual(JSON.parse(reply.body), { message: 'Invalid request' })
  }
  assert.equal(client.mock.callCount(), 0)
})

test('only the records inbox receives school details, and messages are plain text in HTML', async t => {
  const { sendEmail } = mockMail(t)
  for (const question of ['Career opportunities', 'Making a donation', visitor.question, records.question]) {
    const result = await post({ ...records, question, message: 'A & B <example>' })
    assert.equal(result.statusCode, 200)
    const [staff, receipt] = sendEmail.mock.calls.slice(-2).map(call => call.arguments[0])
    assert.match(staff.HtmlBody, /A &amp; B &lt;example&gt;/)
    assert.equal(staff.HtmlBody.includes(records.dob), question === records.question)
    assert.equal(staff.To === 'records@lifeplusworldwide.com', question === records.question)
    assert.equal(receipt.To, visitor.email)
    assert.doesNotMatch(receipt.HtmlBody, /2004|TIS|example/)
  }
  assert.equal(sendEmail.mock.callCount(), 8)
})

test('staff delivery failure returns a generic error and skips the receipt', async t => {
  const error = t.mock.method(console, 'error', () => {})
  const { sendEmail } = mockMail(t, async () => { throw Error(visitor.email) })
  const reply = await post(visitor)
  assert.equal(reply.statusCode, 502)
  assert.deepEqual(JSON.parse(reply.body), { message: 'Unable to send your inquiry' })
  assert.equal(sendEmail.mock.callCount(), 1)
  assert.deepEqual(error.mock.calls[0].arguments, ['Contact form delivery failed'])
})

test('receipt failure does not ask the visitor to resubmit an accepted inquiry', async t => {
  const error = t.mock.method(console, 'error', () => {})
  const { sendEmail } = mockMail(t, async message => {
    if (message.To === visitor.email) throw Error(visitor.email)
  })
  assert.equal((await post(visitor)).statusCode, 200)
  assert.equal(sendEmail.mock.callCount(), 2)
  assert.deepEqual(error.mock.calls[0].arguments, ['Contact form acknowledgement failed'])
})

test('mail configuration errors do not expose client initialization details', async t => {
  t.mock.method(console, 'error', () => {})
  t.mock.method(postmark, 'ServerClient', function () { throw Error('configuration details') })
  const reply = await post(visitor)
  assert.equal(reply.statusCode, 502)
  assert.deepEqual(JSON.parse(reply.body), { message: 'Unable to send your inquiry' })
})
