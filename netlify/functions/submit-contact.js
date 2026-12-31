const { validateEmail, validateLength } = require("./validations")
const { limits, schools, years } = require('../../src/contact-options.json')
const postmark = require('postmark')

const autoReply = `<p>Greetings,</p>
<p>Thank you for your interest in LifePlus. We have received your inquiry and we will be in touch with you soon.</p>
<p>Warm regards,<br>
LifePlus</p>`

const validateDateOfBirth = (ctx, str) => {
  validateLength(ctx, str, 10, 10)

  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    throw TypeError(`${ctx} must be a valid date`)
  }

  const [year, month, day] = str.split('-').map(value => parseInt(value, 10))
  const date = new Date(Date.UTC(year, month - 1, day))

  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw TypeError(`${ctx} must be a valid date`)
  }

  const now = new Date()
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())

  if (date.getTime() > today) {
    throw TypeError(`${ctx} cannot be in the future`)
  }
}

const recipients = {
  'Career opportunities': 'brittany.west@lifeplusworldwide.com,justin.flint@lifeplusworldwide.com',
  'Partner with LifePlus': 'brittany.west@lifeplusworldwide.com,rachel.scroggins@lifeplusworldwide.com',
  'Making a donation': 'giving@lifeplusworldwide.com',
  'Student records request': 'records@lifeplusworldwide.com',
}

const sender = 'notifications@lifeplusworldwide.com'
const response = (statusCode, message, headers = {}) => ({
  statusCode,
  headers: {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  },
  body: JSON.stringify({ message }),
})

function parseInquiry(event) {
  const body = JSON.parse(event.body)
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new TypeError('Invalid inquiry')
  }

  validateLength('Name', body.name, 3, 50)
  validateLength('Question', body.question, 3, 50)
  validateEmail('Email', body.email)
  validateLength('Phone', body.phone ?? '', limits.phone)
  validateLength('Message', body.message ?? '', limits.message)
  if (!body.name.trim() || !Object.hasOwn(recipients, body.question)) {
    throw new TypeError('Invalid inquiry')
  }

  const fields = {
    Name: body.name,
    Question: body.question,
    Email: body.email,
    Phone: body.phone || 'None provided',
    Message: body.message || 'None provided',
  }
  if (body.question === 'Student records request') {
    if (typeof body.school !== 'string' || !Object.hasOwn(schools, body.school) || !years.includes(body.years)) {
      throw new TypeError('Invalid attendance details')
    }
    validateDateOfBirth('Date of Birth', body.dob)
    fields.School = body.school
    fields['Years Attended'] = body.years
    fields['Date of Birth'] = body.dob
  }
  return fields
}

function escapeText(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

exports.handler = async event => {
  if (event.httpMethod !== 'POST') {
    return response(405, 'Method not allowed', { Allow: 'POST' })
  }
  const contentType = event.headers?.['content-type'] ?? event.headers?.['Content-Type']
  if (typeof contentType !== 'string' || contentType.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return response(415, 'Expected JSON')
  }

  let fields
  try {
    fields = parseInquiry(event)
  } catch {
    return response(400, 'Invalid request')
  }

  let client
  try {
    client = new postmark.ServerClient(process.env.POSTMARK_KEY)
    await client.sendEmail({
      From: sender,
      To: recipients[fields.Question],
      Subject: '[LifePlus] Contact Form Submission',
      HtmlBody: Object.entries(fields)
        .map(([label, value]) => `<p><strong>${label}:</strong><br>${escapeText(value)}</p>`)
        .join('\n'),
    })
  } catch {
    // Provider exceptions may contain contact details. Never log the payload.
    console.error('Contact form delivery failed')
    return response(502, 'Unable to send your inquiry')
  }

  // A failed receipt must not prompt a duplicate submission to staff.
  try {
    await client.sendEmail({
      From: sender,
      To: fields.Email,
      Subject: 'We got your message',
      HtmlBody: autoReply,
    })
  } catch {
    console.error('Contact form acknowledgement failed')
  }
  return response(200, 'Inquiry received')
}
