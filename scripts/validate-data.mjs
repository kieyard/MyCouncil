#!/usr/bin/env node
// Validates the council registry (src/councils.json) and every council service pack
// (public/data/councils/*.json). Runs in CI before each build; no dependencies needed.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const packDir = join(root, 'public/data/councils')

const ROUTE_TYPES = new Set(['email', 'direct_form', 'council_report_hub', 'council_service_page', 'portal', 'official_guidance', 'phone', 'information'])
const CATEGORIES = new Set(['animals', 'trees_and_parks', 'waste_and_cleanliness', 'roads_and_pavements', 'bins_and_waste', 'travel_and_roadworks'])
const STATUSES = new Set(['verified', 'unverified', 'needs_review'])
const CONFIDENCE = new Set(['high', 'medium', 'low'])
const RESPONSIBILITY_STATUSES = new Set(['verified', 'conditional', 'unknown'])
const AUTHORITY_TYPES = new Set(['local_authority', 'county_council', 'parish_or_town_council', 'police', 'highway_authority', 'landowner_or_housing_provider', 'shared_or_conditional', 'other', 'unknown'])
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const UK_PHONE = /^(0\d{2,4} ?\d{3,4} ?\d{3,4}|0\d{4} ?\d{6})$/
const REQUIRED_INFORMATION = new Set(['location', 'description', 'dateTime', 'hazard', 'approximateSize', 'wasteType', 'obstruction', 'assetReference', 'address', 'binType', 'collectionDate', 'landType'])
const STALE_AFTER_DAYS = 180
const BIN_LOOKUP_TYPES = new Set(['external', 'manual', 'api'])
// Lookups the app can call from the browser; each needs code in src/binLookup.ts.
const BIN_LOOKUP_PROVIDERS = new Set(['cannock-chase'])

const errors = []
const warnings = []
const fail = (where, message) => errors.push(`${where}: ${message}`)
const warn = (where, message) => warnings.push(`${where}: ${message}`)

function isUrl(value, protocols = ['https:']) {
  try { return protocols.includes(new URL(value).protocol) } catch { return false }
}

function checkDate(where, value) {
  if (typeof value !== 'string' || !ISO_DATE.test(value) || Number.isNaN(Date.parse(value))) {
    fail(where, `expected an ISO date (YYYY-MM-DD), got ${JSON.stringify(value)}`)
    return
  }
  const ageDays = (Date.now() - Date.parse(value)) / 86_400_000
  if (ageDays > STALE_AFTER_DAYS) warn(where, `last checked ${value}, over ${STALE_AFTER_DAYS} days ago`)
}

function checkUrlList(where, list) {
  if (!Array.isArray(list) || list.length === 0) return fail(where, 'needs at least one source URL')
  list.forEach((url, index) => { if (!isUrl(url)) fail(`${where}[${index}]`, `not an https URL: ${url}`) })
}

const registry = JSON.parse(readFileSync(join(root, 'src/councils.json'), 'utf8'))
const registryIds = new Set()
const registryCodes = new Set()
for (const entry of registry) {
  const where = `src/councils.json ${entry.id ?? '(missing id)'}`
  for (const field of ['id', 'name', 'directoryName', 'gssCode']) {
    if (typeof entry[field] !== 'string' || !entry[field]) fail(where, `missing ${field}`)
  }
  if (registryIds.has(entry.id)) fail(where, 'duplicate council id')
  if (registryCodes.has(entry.gssCode)) fail(where, 'duplicate GSS code')
  if (entry.gssCode && !/^[ENSW]\d{8}$/.test(entry.gssCode)) fail(where, `invalid GSS code ${entry.gssCode}`)
  registryIds.add(entry.id)
  registryCodes.add(entry.gssCode)
}

const packFiles = readdirSync(packDir).filter((file) => file.endsWith('.json'))
const packIds = new Set()
const serviceIds = new Set()

for (const file of packFiles) {
  const where = `public/data/councils/${file}`
  let pack
  try { pack = JSON.parse(readFileSync(join(packDir, file), 'utf8')) } catch (error) { fail(where, `invalid JSON: ${error.message}`); continue }

  const id = file.replace(/\.json$/, '')
  packIds.add(id)
  const council = pack.council ?? {}
  const entry = registry.find((item) => item.id === id)
  if (council.id !== id) fail(where, `council.id ${JSON.stringify(council.id)} does not match the file name`)
  if (!entry) fail(where, 'no matching entry in src/councils.json, so postcodes can never select this pack')
  if (entry && council.gssCode !== entry.gssCode) fail(where, `council.gssCode ${JSON.stringify(council.gssCode)} does not match src/councils.json (${entry.gssCode})`)
  if (!council.name) fail(where, 'missing council.name')
  if (!isUrl(council.officialWebsite)) fail(where, 'council.officialWebsite must be an https URL')
  checkDate(`${where} council.lastReviewed`, council.lastReviewed)
  if (!isUrl(pack.defaultReportHub)) fail(where, 'defaultReportHub must be an https URL')
  const lookup = pack.binCollection?.lookup
  if (lookup && !BIN_LOOKUP_TYPES.has(lookup.type)) fail(where, `unknown binCollection.lookup.type ${JSON.stringify(lookup.type)}`)
  if (lookup?.type === 'external' && !isUrl(lookup.url)) fail(where, 'binCollection.lookup.url must be an https URL')
  if (lookup?.type === 'api') {
    if (!BIN_LOOKUP_PROVIDERS.has(lookup.provider)) fail(where, `binCollection.lookup.provider ${JSON.stringify(lookup.provider)} has no code in src/binLookup.ts`)
    if (!isUrl(lookup.endpoint)) fail(where, 'binCollection.lookup.endpoint must be an https URL')
    if (lookup.url !== undefined && !isUrl(lookup.url)) fail(where, 'binCollection.lookup.url must be an https URL')
    checkDate(`${where} binCollection.lookup.checkedAt`, lookup.checkedAt)
    checkUrlList(`${where} binCollection.lookup.sourceUrls`, lookup.sourceUrls)
  }

  if (!Array.isArray(pack.services) || pack.services.length === 0) { fail(where, 'services must be a non-empty array'); continue }
  for (const service of pack.services) {
    const at = `${where} ${service.id ?? '(missing id)'}`
    if (typeof service.id !== 'string' || !service.id) fail(at, 'missing id')
    else if (serviceIds.has(service.id)) fail(at, 'duplicate service id (service ids are used as draft storage keys and must be unique across all councils)')
    serviceIds.add(service.id)
    for (const field of ['title', 'serviceLabel', 'guidance']) if (typeof service[field] !== 'string' || !service[field].trim()) fail(at, `missing ${field}`)
    if (!CATEGORIES.has(service.category)) fail(at, `unknown category ${JSON.stringify(service.category)}`)
    if (!Array.isArray(service.aliases)) fail(at, 'aliases must be an array')
    if (!Array.isArray(service.requiredInformation)) fail(at, 'requiredInformation must be an array')
    else for (const key of service.requiredInformation) if (!REQUIRED_INFORMATION.has(key)) fail(at, `unknown requiredInformation ${JSON.stringify(key)} (add it to the checklist wording in src/reportRoute.ts)`)
    if (service.checklist !== undefined && (!Array.isArray(service.checklist) || service.checklist.some((item) => typeof item !== 'string' || !item.trim()))) fail(at, 'checklist must be a list of non-empty strings')
    if (!STATUSES.has(service.status)) fail(at, `unknown status ${JSON.stringify(service.status)}`)
    if (!CONFIDENCE.has(service.confidence)) fail(at, `unknown confidence ${JSON.stringify(service.confidence)}`)
    checkDate(`${at} checkedAt`, service.checkedAt)
    checkUrlList(`${at} sourceUrls`, service.sourceUrls)

    const route = service.route ?? {}
    if (!ROUTE_TYPES.has(route.type)) fail(at, `unknown route.type ${JSON.stringify(route.type)}`)
    if (!isUrl(route.url, ['https:', 'tel:'])) fail(at, `route.url must be an https or tel URL, got ${JSON.stringify(route.url)}`)
    if (route.emailTo !== undefined && !EMAIL.test(route.emailTo)) fail(at, `route.emailTo is not an email address: ${route.emailTo}`)
    if (route.type === 'email' && !route.emailTo) fail(at, 'route.type is email but route.emailTo is missing')
    const checkContact = (contactAt, contact) => {
      if (!contact || typeof contact.label !== 'string' || !contact.label.trim()) fail(contactAt, 'missing label')
      if (!contact || !UK_PHONE.test(contact.number ?? '')) fail(contactAt, `number should be a UK phone number like "01922 653344", got ${JSON.stringify(contact?.number)}`)
      if (contact?.hours !== undefined && (typeof contact.hours !== 'string' || !contact.hours.trim())) fail(contactAt, 'hours must be text')
    }
    if (route.phone !== undefined) checkContact(`${at} route.phone`, route.phone)
    if (route.urgent !== undefined) {
      if (typeof route.urgent.when !== 'string' || !route.urgent.when.trim()) fail(`${at} route.urgent`, 'missing when (what counts as dangerous)')
      if (!Array.isArray(route.urgent.contacts) || !route.urgent.contacts.length) fail(`${at} route.urgent`, 'needs at least one contact')
      else route.urgent.contacts.forEach((contact, index) => checkContact(`${at} route.urgent.contacts[${index}]`, contact))
    }
    for (const [index, extra] of (route.additionalRoutes ?? []).entries()) {
      if (!extra.label) fail(`${at} additionalRoutes[${index}]`, 'missing label')
      if (!isUrl(extra.url, ['https:', 'tel:'])) fail(`${at} additionalRoutes[${index}]`, `url must be https or tel, got ${extra.url}`)
    }

    const responsibility = service.responsibility
    if (!responsibility) warn(at, 'no responsibility record')
    else {
      if (!RESPONSIBILITY_STATUSES.has(responsibility.status)) fail(at, `unknown responsibility.status ${JSON.stringify(responsibility.status)}`)
      if (!AUTHORITY_TYPES.has(responsibility.authorityType)) fail(at, `unknown responsibility.authorityType ${JSON.stringify(responsibility.authorityType)}`)
      if (!responsibility.authorityName) fail(at, 'missing responsibility.authorityName')
      if (responsibility.status !== 'unknown') checkUrlList(`${at} responsibility.sourceUrls`, responsibility.sourceUrls)
    }
  }
}

for (const id of registryIds) if (!packIds.has(id)) fail('src/councils.json', `council ${id} has no public/data/councils/${id}.json pack`)

for (const message of warnings) console.warn(`warning  ${message}`)
for (const message of errors) console.error(`error    ${message}`)
console.log(`\nChecked ${registry.length} registered councils, ${packFiles.length} packs and ${serviceIds.size} services: ${errors.length} errors, ${warnings.length} warnings.`)
process.exit(errors.length ? 1 : 0)
