// An unavailable service is different from a healthy feed with no open roles.
// Only the latter can serve the embedded interest form.
async function requestVacancies(url, options = {}) {
  try {
    const response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
    })
    if (!response.ok) {
      console.warn(`[vacancies] HTTP ${response.status}. Skipping vacancy content.`)
      return null
    }

    const records = await response.json()
    if (!Array.isArray(records) || !records.every(v => v && typeof v === 'object' && !Array.isArray(v))) {
      throw new TypeError('Invalid vacancy feed')
    }
    return records
  } catch (error) {
    // Never log response bodies or authorization headers.
    console.warn(`[vacancies] Feed unavailable (${error.name}). Skipping vacancy content.`)
    return null
  }
}

async function fetchVacancies(body = {
  visibility: ['public', 'corp'],
  unfilled: true,
}) {
  const url = import.meta.env?.VMS_URL || process.env.VMS_URL
  const token = import.meta.env?.VMS_TOKEN || process.env.VMS_TOKEN
  if (!url || !token) {
    console.warn('[vacancies] Missing configuration. Skipping vacancy content.')
    return null
  }
  const records = await requestVacancies(`${url}/api/vacancies`, {
    method: 'post',
    headers: {
      'Content-type': 'application/json',
      'Accept': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  })
  if (!records) return null
  const listings = records.filter(v =>
    typeof v.slug === 'string' && v.slug.trim() &&
    (v.location == null || typeof v.location === 'string') &&
    (v.entity?.short_name == null || typeof v.entity.short_name === 'string')
  )
  if (records.length && !listings.length) {
    console.warn('[vacancies] No usable vacancy records. Skipping vacancy content.')
    return null
  }
  return listings
}

// The listing, detail and application pages must agree even during an
// intermittent outage. Keep one result per static build, including failures.
let buildSnapshot
export function getVacancySnapshot() {
  if (import.meta.env?.DEV) return loadVacancySnapshot()
  return buildSnapshot ??= loadVacancySnapshot()
}

async function loadVacancySnapshot() {
  const offline = { listings: null, publicVacancies: [], externalVacancies: [], externalApplications: [] }
  const publicVacancies = await fetchVacancies({ visibility: ['public'], unfilled: true })
  if (!publicVacancies) return offline

  const [listings, externalVacancies, externalApplications] = await Promise.all([
    fetchVacancies(),
    fetchVacancies({ visibility: 'external' }),
    fetchVacancies({ visibility: 'external', unfilled: true }),
  ])
  if (!listings || !externalVacancies || !externalApplications) return offline
  return { listings, publicVacancies, externalVacancies, externalApplications }
}

export async function fetchEntityVacancies(id) {
  const url = new URL('https://vacancies.lifepluslearning.com/api/public-vacancies')
  url.search = new URLSearchParams({ entity: id, on_corp_website: true, unfilled: true })
  const records = await requestVacancies(url)
  return records?.filter(v => typeof v.page_url === 'string' && /^https:\/\//i.test(v.page_url)) ?? []
}

export function createSlug(str) {
  return str
    .toLowerCase() // Convert to lowercase
    .replace(/[^a-z0-9]+/g, '-') // Replace non-alphanumeric characters with hyphens
    .replace(/-+/g, '-') // Replace multiple consecutive hyphens with a single hyphen
    .replace(/^-|-$/g, ''); // Remove leading and trailing hyphens
}

export function buildVacancySlug(vacancy, locale) {
  const prefix = locale === 'en' ? '' : `/${locale}`
  return (prefix + '/careers/' + vacancy.slug).replace(/\/+/g, '/')
}

export function buildApplyUrl(vacancyId, locale, utmContent) {
  const prefix = locale === 'en' ? '' : `/${locale}`;
  return `${prefix}/apply/${vacancyId}?utm_content=${encodeURIComponent(utmContent)}`;
}