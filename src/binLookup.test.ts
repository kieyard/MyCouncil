import { describe, expect, it } from 'vitest'
import { binName, LookupError, parseCollections, parseProperties, patternExceptions, schedulesFromCollections } from './binLookup'
import { buildCalendar } from './calendar'

import collectionsXml from './fixtures/cannock-collections.xml?raw'
import propertiesXml from './fixtures/cannock-properties.xml?raw'

const fixtures: Record<string, string> = { 'cannock-collections.xml': collectionsXml, 'cannock-properties.xml': propertiesXml }
const fixture = (name: string) => fixtures[name]

describe('parseProperties', () => {
  it('reads UPRNs and short, readable addresses, and skips entries without a UPRN', () => {
    expect(parseProperties(fixture('cannock-properties.xml'))).toEqual([
      { uprn: '100000000001', address: '1 Example Drive, Hednesford, Cannock' },
      { uprn: '100000000002', address: "Flat 2, O'neill & Sons House, Cannock" },
    ])
  })
})

describe('parseCollections', () => {
  it('reads a real Cannock Chase response in date order', () => {
    const collections = parseCollections(fixture('cannock-collections.xml'))
    expect(collections).toHaveLength(11)
    expect(collections[0]).toEqual({ service: 'Food Waste Collection Service', date: '2026-12-19', day: 'Monday', schedule: 'Mon' })
    expect(collections.map((c) => c.date)).toEqual([...collections.map((c) => c.date)].sort())
  })

  it('treats "no results" as no collections and other errors as errors', () => {
    const failure = (text: string) => `<Result><ErrorDescription>${text}</ErrorDescription><SuccessFlag>false</SuccessFlag></Result>`
    expect(parseCollections(failure('No results returned'))).toEqual([])
    expect(() => parseCollections(failure('Service unavailable'))).toThrow(LookupError)
  })
})

describe('schedulesFromCollections', () => {
  const schedules = schedulesFromCollections(parseCollections(fixture('cannock-collections.xml')))
  const byBin = Object.fromEntries(schedules.map((s) => [s.binType, s]))

  it('makes one schedule per bin with friendly names', () => {
    expect(Object.keys(byBin).sort()).toEqual(['Food waste', 'Garden waste', 'General waste', 'Recycling'])
    expect(binName('Something Else Collection Service')).toBe('Something Else')
  })

  it('repeats from a normal collection day, not a holiday change', () => {
    // 19 December 2026 is a Saturday: a Christmas change from the usual Monday.
    expect(byBin['General waste']).toMatchObject({ nextDate: '2027-01-04', interval: 2 })
    expect(byBin['Food waste']).toMatchObject({ nextDate: '2026-12-28', interval: 1 })
    expect(byBin['General waste'].upcoming[0]).toBe('2026-12-19')
  })

  it('records the holiday change as an extra date', () => {
    expect(patternExceptions(byBin['General waste'])).toEqual({ skip: [], extra: ['2026-12-19'] })
    expect(patternExceptions(byBin['Food waste'])).toEqual({ skip: [], extra: ['2026-12-19'] })
  })
})

describe('patternExceptions', () => {
  it('skips a pattern day with no collection and adds the day it moved to', () => {
    const result = patternExceptions({ nextDate: '2027-01-04', interval: 1, upcoming: ['2027-01-04', '2027-01-12', '2027-01-18'] })
    expect(result).toEqual({ skip: ['2027-01-11'], extra: ['2027-01-12'] })
  })

  it('writes them to the calendar as EXDATE and RDATE', () => {
    const calendar = buildCalendar('Bins', [{ uid: 'x', summary: 'Food waste', startDate: '2027-01-04', recurrence: 'FREQ=WEEKLY', exceptDates: ['2027-01-11'], extraDates: ['2027-01-12'] }])
    expect(calendar).toContain('EXDATE;VALUE=DATE:20270111\r\n')
    expect(calendar).toContain('RDATE;VALUE=DATE:20270112\r\n')
  })
})
