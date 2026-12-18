/**
 * Bin collection dates fetched from a council's own lookup, in the browser.
 *
 * Only councils whose lookup allows requests from other websites (CORS) can
 * be used: MyCouncil has no server to relay requests through. See ADR 0005.
 *
 * Cannock Chase: the council's "Bin Collection Dates" service at
 * ccdc.opendata.onl (run for the council by Interact Computer Services)
 * answers form-encoded POSTs with XML:
 *   Method=PostcodeProperties&Postcode=…        → addresses with UPRNs
 *   Method=CollectionDates&Postcode=…&UPRN=…    → about a month of dates
 */

export const CANNOCK_CHASE_ENDPOINT = 'https://ccdc.opendata.onl/DynamicCall.dll'

export type Property = { uprn: string; address: string }
export type Collection = { service: string; date: string; day: string; schedule: string }

/** A repeating collection, as the bin reminders store it. */
export type FetchedSchedule = {
  binType: string
  /** A normal collection day to repeat from, YYYY-MM-DD. */
  nextDate: string
  interval: 1 | 2
  /** The exact dates the council gave, including holiday changes. */
  upcoming: string[]
}

function decodeXml(value: string) {
  return value
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, '&')
}

function tag(block: string, name: string) {
  const match = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(block)
  return match ? decodeXml(match[1]).trim() : ''
}

function blocks(xml: string, name: string) {
  return [...xml.matchAll(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, 'g'))].map((match) => match[1])
}

function titleCase(value: string) {
  // Capitalise after spaces and hyphens only, so "ST JOHN'S" becomes "St John's", not "St John'S".
  return value.toLowerCase().replace(/(^|[\s,(/-])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase())
}

export function parseProperties(xml: string): Property[] {
  return blocks(xml, 'Property')
    .map((block) => {
      const lines = tag(block, 'Address').split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
      // Drop the county and postcode, which are the same for every result.
      const short = lines.filter((line) => line !== 'STAFFORDSHIRE' && !/^[A-Z]{1,2}\d/.test(line))
      return { uprn: tag(block, 'UPRN'), address: titleCase((short.length ? short : lines).join(', ')) }
    })
    .filter((property) => /^\d+$/.test(property.uprn))
}

/** Thrown when the council's service answers with an error. */
export class LookupError extends Error {}

export function parseCollections(xml: string): Collection[] {
  if (/<SuccessFlag>\s*false\s*<\/SuccessFlag>/i.test(xml)) {
    const description = tag(xml, 'ErrorDescription')
    if (/no results/i.test(description)) return []
    throw new LookupError(description || 'The council lookup returned an error.')
  }
  return blocks(xml, 'Collection')
    .map((block) => {
      const match = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(tag(block, 'Date'))
      return {
        service: tag(block, 'Service'),
        date: match ? `${match[3]}-${match[2]}-${match[1]}` : '',
        day: tag(block, 'Day'),
        schedule: tag(block, 'Schedule'),
      }
    })
    .filter((collection) => collection.service && collection.date)
    .sort((a, b) => a.date.localeCompare(b.date))
}

const BIN_NAMES: Array<[RegExp, string]> = [
  [/refuse|general|residual|domestic/i, 'General waste'],
  [/recycl/i, 'Recycling'],
  [/garden/i, 'Garden waste'],
  [/food/i, 'Food waste'],
]

export function binName(service: string) {
  for (const [pattern, name] of BIN_NAMES) if (pattern.test(service)) return name
  return service.replace(/\s*Collection Service\s*$/i, '').trim() || service
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function weekday(date: string) {
  return WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]
}

/**
 * One schedule per bin. The repeat starts from a date on the bin's normal
 * collection day, so a holiday change (e.g. a Saturday collection at
 * Christmas) doesn't shift every later reminder.
 */
export function schedulesFromCollections(collections: Collection[]): FetchedSchedule[] {
  const byBin = new Map<string, Collection[]>()
  for (const collection of collections) {
    const name = binName(collection.service)
    byBin.set(name, [...(byBin.get(name) ?? []), collection])
  }
  return [...byBin.entries()].map(([binType, items]) => {
    const dates = [...new Set(items.map((item) => item.date))].sort()
    const usual = items.find((item) => item.day && weekday(item.date) === item.day) ?? items[0]
    const interval: 1 | 2 = /fort|2\s*week|bi-?weekly/i.test(usual.schedule)
      ? 2
      : /^(mon|tue|wed|thu|fri|sat|sun)[a-z]*$/i.test(usual.schedule) ? 1 : guessInterval(dates)
    return { binType, nextDate: usual.date, interval, upcoming: dates }
  })
}

function guessInterval(dates: string[]): 1 | 2 {
  if (dates.length < 2) return 2
  const gap = (Date.parse(dates[1]) - Date.parse(dates[0])) / 86_400_000
  return gap <= 10 ? 1 : 2
}

/**
 * Where the council's dates differ from the repeating pattern within the
 * period it covers: pattern days with no collection (`skip`) and
 * collections off the pattern (`extra`). Used for EXDATE and RDATE.
 */
export function patternExceptions(schedule: Pick<FetchedSchedule, 'nextDate' | 'interval' | 'upcoming'>) {
  if (!schedule.upcoming.length) return { skip: [], extra: [] }
  const step = schedule.interval * 7 * 86_400_000
  const first = schedule.upcoming[0]
  const last = schedule.upcoming[schedule.upcoming.length - 1]
  const anchor = Date.parse(`${schedule.nextDate}T00:00:00Z`)
  const onPattern = (date: string) => {
    const offset = Date.parse(`${date}T00:00:00Z`) - anchor
    return offset >= 0 && offset % step === 0
  }
  const skip: string[] = []
  // Pattern days within the period the council's dates cover.
  for (let time = anchor; time <= Date.parse(`${last}T00:00:00Z`); time += step) {
    const date = new Date(time).toISOString().slice(0, 10)
    if (date >= first && !schedule.upcoming.includes(date)) skip.push(date)
  }
  const extra = schedule.upcoming.filter((date) => date < schedule.nextDate || !onPattern(date))
  return { skip, extra }
}

async function post(body: string, signal?: AbortSignal) {
  const response = await fetch(CANNOCK_CHASE_ENDPOINT, {
    method: 'POST',
    // A form-encoded POST is a "simple" request: the browser sends it without a preflight.
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal,
  })
  if (!response.ok) throw new LookupError(`The council's lookup did not respond (error ${response.status}).`)
  return response.text()
}

export async function findProperties(postcode: string, signal?: AbortSignal) {
  return parseProperties(await post(`Method=PostcodeProperties&Postcode=${encodeURIComponent(postcode.trim().toUpperCase())}`, signal))
}

export async function findCollections(postcode: string, uprn: string, signal?: AbortSignal) {
  return parseCollections(await post(`Method=CollectionDates&Postcode=${encodeURIComponent(postcode.trim().toUpperCase())}&UPRN=${encodeURIComponent(uprn)}`, signal))
}
