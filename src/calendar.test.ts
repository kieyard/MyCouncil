import { describe, expect, it } from 'vitest'
import { buildCalendar, escapeText, foldLine } from './calendar'

const now = new Date('2026-12-18T10:00:00Z')

describe('foldLine', () => {
  it('leaves short lines alone', () => {
    expect(foldLine('SUMMARY:Bins')).toBe('SUMMARY:Bins')
  })

  it('folds long lines to at most 75 octets with a leading space on continuations', () => {
    const folded = foldLine(`DESCRIPTION:${'x'.repeat(200)}`)
    const lines = folded.split('\r\n')
    expect(lines.length).toBeGreaterThan(2)
    for (const line of lines) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    expect(lines.slice(1).every((line) => line.startsWith(' '))).toBe(true)
    expect(lines.map((line, i) => (i ? line.slice(1) : line)).join('')).toBe(`DESCRIPTION:${'x'.repeat(200)}`)
  })

  it('never splits a multi-byte character', () => {
    const folded = foldLine(`SUMMARY:${'é'.repeat(60)}`)
    expect(folded.split('\r\n').map((line, i) => (i ? line.slice(1) : line)).join('')).toBe(`SUMMARY:${'é'.repeat(60)}`)
    for (const line of folded.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
  })
})

describe('escapeText', () => {
  it('escapes commas, semicolons, backslashes and new lines', () => {
    expect(escapeText('A, B; C\\D\nE')).toBe('A\\, B\\; C\\\\D\\nE')
  })
})

describe('buildCalendar', () => {
  const calendar = buildCalendar('MyCouncil bins', [
    { uid: 'bin-1@mycouncil', summary: 'Garden waste bin collection', startDate: '2026-12-21', recurrence: 'FREQ=WEEKLY;INTERVAL=2',
      alarm: { trigger: '-PT15H', description: 'Put your bin out' } },
    { uid: 'work-1@mycouncil', summary: 'Road closure: St Chads Queensway', startDate: '2026-12-30', endDate: '2027-01-02', location: 'St Chads Queensway, Birmingham' },
  ], now)
  const lines = calendar.split('\r\n')

  it('uses CRLF line endings, including after the last line', () => {
    expect(calendar.endsWith('END:VCALENDAR\r\n')).toBe(true)
    expect(calendar.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
  })

  it('writes all-day events with an exclusive end date', () => {
    expect(lines).toContain('DTSTART;VALUE=DATE:20261221')
    expect(lines).toContain('DTEND;VALUE=DATE:20261222')
    expect(lines).toContain('DTSTART;VALUE=DATE:20261230')
    expect(lines).toContain('DTEND;VALUE=DATE:20270103')
  })

  it('includes recurrence, alarm, stamp and calendar name', () => {
    expect(lines).toContain('RRULE:FREQ=WEEKLY;INTERVAL=2')
    expect(lines).toContain('TRIGGER:-PT15H')
    expect(lines).toContain('DTSTAMP:20261218T100000Z')
    expect(lines).toContain('X-WR-CALNAME:MyCouncil bins')
    expect(lines.filter((line) => line === 'BEGIN:VEVENT')).toHaveLength(2)
    expect(lines.filter((line) => line === 'BEGIN:VALARM')).toHaveLength(1)
  })
})
