import { describe, expect, it } from 'vitest'
import { roadworksCalendar, roadworksCalendarEvents, ukDate } from './journeyAlerts'
import type { Roadwork } from './roadworks'
import type { RouteMatch } from './routeMatching'

const work = (overrides: Partial<Roadwork>): Roadwork => ({
  id: 'AZ1', permit: 'AZ1-01', street: 'St Chads Queensway', town: 'Birmingham', highwayAuthority: 'BIRMINGHAM CITY COUNCIL',
  promoter: 'BIRMINGHAM CITY COUNCIL', activity: 'Highway improvement works', category: 'major', trafficManagement: 'road_closure',
  locationType: 'Carriageway', trafficSensitive: true, status: 'planned', permitStatus: 'granted',
  start: '2026-12-13T00:00:00.000Z', end: '2026-12-18T00:00:00.000Z', updated: '2026-11-30T00:00:00.000Z',
  bbox: [0, 0, 0, 0], geometry: { type: 'Point', coordinates: [-1.9, 52.48] }, ...overrides,
})
const match = (overrides: Partial<Roadwork> = {}): RouteMatch => ({ work: work(overrides), distanceMetres: 3, alongRouteMetres: 20_600, nearestPoint: [-1.9, 52.48] })

describe('ukDate', () => {
  it('uses the UK calendar date, including in British Summer Time', () => {
    expect(ukDate('2026-12-17T23:59:00.000Z')).toBe('2026-12-17')
    expect(ukDate('2026-06-16T23:30:00.000Z')).toBe('2026-06-17')
  })
})

describe('roadworksCalendarEvents', () => {
  it('turns a matched works into an all-day event with a day-before reminder', () => {
    const [event] = roadworksCalendarEvents('Walsall to Birmingham', 'J1', [match()])
    expect(event).toMatchObject({
      uid: 'AZ1.J1@mycouncil',
      summary: 'Road closure: St Chads Queensway, Birmingham',
      startDate: '2026-12-13',
      endDate: '2026-12-18',
      alarm: { trigger: '-PT15H' },
    })
    expect(event.description).toContain('20.6 km in')
  })

  it('flags permits that are not yet approved and skips works without a start date', () => {
    const events = roadworksCalendarEvents('Commute', 'J1', [match({ id: 'A', permitStatus: 'submitted' }), match({ id: 'B', start: null })])
    expect(events).toHaveLength(1)
    expect(events[0].description).toContain('not yet approved')
  })

  it('builds a named calendar file', () => {
    const calendar = roadworksCalendar('Commute', 'J1', [match()])
    expect(calendar).toContain('X-WR-CALNAME:MyCouncil roadworks: Commute')
    expect(calendar).toContain('DTEND;VALUE=DATE:20261219')
  })
})
