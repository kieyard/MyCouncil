// Builds iCalendar (.ics) files that import cleanly into Apple Calendar, Google Calendar and Outlook (RFC 5545).
// Used for bin collection reminders and journey roadworks. Files are created and downloaded on the device.

export type CalendarAlarm = {
  /** RFC 5545 duration relative to the event start, e.g. -PT15H is 9am the day before an all-day event. */
  trigger: string
  description: string
}

export type CalendarEvent = {
  /** Stable identifier: importing an updated file replaces the earlier event instead of duplicating it. */
  uid: string
  summary: string
  description?: string
  location?: string
  /** All-day start date, YYYY-MM-DD. */
  startDate: string
  /** Last day of the event (inclusive), YYYY-MM-DD. Defaults to the start date. */
  endDate?: string
  /** RFC 5545 RRULE value, e.g. FREQ=WEEKLY;INTERVAL=2 */
  recurrence?: string
  /** Dates (YYYY-MM-DD) the recurrence skips, e.g. a collection moved for a bank holiday. */
  exceptDates?: string[]
  /** Extra dates (YYYY-MM-DD) on top of the recurrence, e.g. where that collection moved to. */
  extraDates?: string[]
  alarm?: CalendarAlarm
}

const encoder = new TextEncoder()

/** Escape text values (RFC 5545 section 3.3.11). */
export function escapeText(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')
}

/** Fold a content line to at most 75 octets per line, never splitting a UTF-8 character (RFC 5545 section 3.1). */
export function foldLine(line: string) {
  const parts: string[] = []
  let current = ''
  let size = 0
  for (const character of line) {
    const bytes = encoder.encode(character).length
    const limit = parts.length === 0 ? 75 : 74 // continuation lines start with a space
    if (size + bytes > limit) {
      parts.push(current)
      current = ''
      size = 0
    }
    current += character
    size += bytes
  }
  parts.push(current)
  return parts.join('\r\n ')
}

function compactDate(date: string) {
  return date.replace(/-/g, '')
}

function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

function utcStamp(date: Date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

export function buildCalendar(name: string, events: CalendarEvent[], now = new Date()): string {
  const stamp = utcStamp(now)
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MyCouncil//Reminders//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(name)}`,
  ]
  for (const event of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${event.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compactDate(event.startDate)}`,
      // All-day DTEND is exclusive: the day after the last day.
      `DTEND;VALUE=DATE:${compactDate(addDays(event.endDate ?? event.startDate, 1))}`,
      `SUMMARY:${escapeText(event.summary)}`,
    )
    if (event.description) lines.push(`DESCRIPTION:${escapeText(event.description)}`)
    if (event.location) lines.push(`LOCATION:${escapeText(event.location)}`)
    if (event.recurrence) lines.push(`RRULE:${event.recurrence}`)
    if (event.exceptDates?.length) lines.push(`EXDATE;VALUE=DATE:${event.exceptDates.map(compactDate).join(',')}`)
    if (event.extraDates?.length) lines.push(`RDATE;VALUE=DATE:${event.extraDates.map(compactDate).join(',')}`)
    lines.push('TRANSP:TRANSPARENT') // reminders, not meetings: don't show as busy
    if (event.alarm) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(event.alarm.description)}`, `TRIGGER:${event.alarm.trigger}`, 'END:VALARM')
    }
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(foldLine).join('\r\n') + '\r\n'
}

/** Offer the calendar as a file download. */
export function downloadCalendar(fileName: string, calendar: string) {
  const blob = new Blob([calendar], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
