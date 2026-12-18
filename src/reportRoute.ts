/**
 * How a resident reports an issue, and what MyCouncil prepares for them.
 *
 * Order of preference, per service:
 *   1. email – a verified mailbox for the right team. MyCouncil offers the
 *      form, then opens a ready-to-send email in the resident's mail app.
 *   2. phone – a number the council publishes for this issue. No form: a
 *      checklist of what to have ready for the call.
 *   3. web   – the council's own form or page. No form: the same checklist,
 *      because the resident types it into the council's site.
 *   info     – guidance only (e.g. a live roadworks map); nothing to report.
 */

export type Contact = { label: string; number: string; hours?: string }

export type ServiceRoute = {
  type: string
  url: string
  actionLabel?: string
  emailTo?: string
  /** A number the council publishes for reporting this issue. */
  phone?: Contact
  /** Numbers for when the issue is dangerous, and what counts as dangerous. */
  urgent?: { when: string; contacts: Contact[] }
  additionalRoutes?: { label: string; url: string }[]
}

export type ReportableService = {
  id: string
  title: string
  route: ServiceRoute
  requiredInformation: string[]
  /** Extra service-specific things to mention, shown in the checklist. */
  checklist?: string[]
}

export type Draft = { location: string; description: string; when: string; extra: string }

export type ContactMethod = 'email' | 'phone' | 'web' | 'info'

/** Route types that only give information or guidance, with nowhere to report. */
const INFO_ONLY_TYPES = new Set(['official_guidance', 'information'])

/** The number to call for this issue, if the council publishes one. */
export function primaryPhone(service: ReportableService): Contact | undefined {
  if (service.route.phone) return service.route.phone
  if (service.route.type === 'phone' && service.route.url.startsWith('tel:')) {
    return { label: service.route.actionLabel ?? 'Call the council', number: service.route.url.slice(4) }
  }
  return undefined
}

export function contactMethod(service: ReportableService): ContactMethod {
  if (service.route.emailTo) return 'email'
  if (primaryPhone(service)) return 'phone'
  if (INFO_ONLY_TYPES.has(service.route.type)) return 'info'
  return 'web'
}

const CHECKLIST_ITEMS: Record<string, string> = {
  location: 'Exactly where it is: street, nearest house number or landmark, and postcode',
  description: 'What the problem is, in a sentence or two',
  dateTime: 'When you noticed it, and whether it is still there',
  hazard: 'Whether it is a danger to people or traffic',
  approximateSize: 'Roughly how big it is (for example, a car boot load or a small van load)',
  wasteType: 'What it contains (for example, bags, furniture, building rubble, tyres)',
  obstruction: 'What is blocked: the road, the pavement, sight lines or a sign',
  assetReference: 'Any number shown on the post, column or sign',
  address: 'Your address and postcode',
  binType: 'Which bin was missed',
  collectionDate: 'The collection day that was missed',
  landType: 'Who owns the land, if you know (council, private, housing association)',
}

/** Plain-English list of what to have ready, for calls and council web forms. */
export function checklistFor(service: ReportableService): string[] {
  const items = service.requiredInformation
    .map((key) => CHECKLIST_ITEMS[key])
    .filter((item): item is string => Boolean(item))
  for (const extra of service.checklist ?? []) if (!items.includes(extra)) items.push(extra)
  items.push('Photos, if it is safe to take them')
  return items
}

export type ReportContext = { councilName?: string }

export function buildReportText(title: string, draft: Draft, context: ReportContext = {}) {
  const lines = [
    `Issue: ${title}`,
    `Location: ${draft.location.trim() || 'Please add the location'}`,
  ]
  if (draft.when.trim()) lines.push(`When noticed: ${draft.when.trim()}`)
  lines.push('', 'Description:', draft.description.trim() || 'Please add a description.')
  if (draft.extra.trim()) lines.push('', 'Additional details:', draft.extra.trim())
  lines.push('', context.councilName
    ? `Prepared with MyCouncil for ${context.councilName}.`
    : 'Prepared with MyCouncil.')
  return lines.join('\n')
}

/** Location and description are needed before an email is worth sending. */
export function missingRequiredFields(draft: Draft): string[] {
  const missing: string[] = []
  if (!draft.location.trim()) missing.push('where the issue is')
  if (!draft.description.trim()) missing.push('what happened')
  return missing
}

export function buildEmailSubject(title: string, draft: Draft) {
  const location = draft.location.trim().replace(/\s+/g, ' ')
  const subject = location ? `${title}: ${location}` : title
  return subject.length > 120 ? `${subject.slice(0, 117)}...` : subject
}

/**
 * Some mail apps (notably Outlook on Windows and some Android apps) cut off
 * or refuse long mailto links. Above this many characters in the encoded
 * link, the app recommends copy and paste instead.
 */
export const MAILTO_SAFE_LENGTH = 1800

export function buildMailto(to: string, subject: string, body: string) {
  // mailto bodies need CRLF line breaks; encodeURIComponent leaves nothing unsafe.
  const url = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\r?\n/g, '\r\n'))}`
  return { url, tooLong: url.length > MAILTO_SAFE_LENGTH }
}

export function telHref(number: string) {
  return `tel:${number.replace(/[^\d+]/g, '')}`
}
