import { describe, expect, it } from 'vitest'
import type { Roadwork, RoadworksGeometry } from './roadworks'
import { matchRoadworksToRoute, routeBbox, simplifyRoute, tileKeysAlongRoute, type LonLat } from './routeMatching'

// Around Walsall: convert metres east/north of a fixed origin to [lon, lat].
const ORIGIN: LonLat = [-1.98, 52.58]
const M_LAT = 1 / 110_574
const M_LON = 1 / (111_320 * Math.cos((ORIGIN[1] * Math.PI) / 180))
const at = (east: number, north: number): LonLat => [ORIGIN[0] + east * M_LON, ORIGIN[1] + north * M_LAT]

let nextId = 0
function work(geometry: RoadworksGeometry, overrides: Partial<Roadwork> = {}): Roadwork {
  nextId += 1
  return {
    id: `W${nextId}`, permit: `W${nextId}-01`, street: 'Test Street', town: 'Walsall', highwayAuthority: 'WALSALL', promoter: 'Promoter',
    activity: null, category: 'minor', trafficManagement: 'two_way_signals', locationType: 'Carriageway', trafficSensitive: false,
    status: 'planned', permitStatus: 'granted', start: '2026-12-15T00:00:00.000Z', end: '2026-12-20T00:00:00.000Z',
    updated: '2026-11-30T00:00:00.000Z', bbox: [0, 0, 0, 0], geometry, ...overrides,
  }
}
const point = (east: number, north: number, overrides?: Partial<Roadwork>) => work({ type: 'Point', coordinates: at(east, north) }, overrides)
const options = { from: new Date('2026-12-17T00:00:00Z'), to: new Date('2026-12-17T23:59:59Z'), mode: 'driving' as const }

// A straight 2 km route heading east.
const straight = [at(0, 0), at(1000, 0), at(2000, 0)]

describe('matchRoadworksToRoute', () => {
  it('matches works on or beside the route and ignores works further away', () => {
    const near = point(500, 12)
    const far = point(500, 60)
    const matches = matchRoadworksToRoute([near, far], straight, options)
    expect(matches.map((m) => m.work.id)).toEqual([near.id])
    expect(matches[0].distanceMetres).toBeCloseTo(12, 0)
    expect(matches[0].alongRouteMetres).toBeCloseTo(500, -1)
  })

  it('treats a line crossing the route as distance zero', () => {
    const crossing = work({ type: 'LineString', coordinates: [at(1500, -200), at(1500, 200)] })
    const [match] = matchRoadworksToRoute([crossing], straight, options)
    expect(match.distanceMetres).toBe(0)
    expect(match.alongRouteMetres).toBeCloseTo(1500, -1)
  })

  it('matches a line running alongside the route even when its ends are far from it', () => {
    const alongside = work({ type: 'LineString', coordinates: [at(-400, 10), at(2400, 10)] })
    expect(matchRoadworksToRoute([alongside], straight, options)).toHaveLength(1)
  })

  it('treats a works area the route passes through as distance zero', () => {
    const area = work({ type: 'Polygon', coordinates: [[at(800, -300), at(1200, -300), at(1200, 300), at(800, 300), at(800, -300)]] })
    const [match] = matchRoadworksToRoute([area], straight, options)
    expect(match.distanceMetres).toBe(0)
  })

  it('only includes works active during the chosen period', () => {
    const finished = point(100, 0, { start: '2026-12-01T00:00:00.000Z', end: '2026-12-10T00:00:00.000Z' })
    const later = point(200, 0, { start: '2026-12-28T00:00:00.000Z', end: '2027-01-05T00:00:00.000Z' })
    const endsToday = point(300, 0, { start: '2026-12-10T00:00:00.000Z', end: '2026-12-17T00:00:00.000Z' })
    expect(matchRoadworksToRoute([finished, later, endsToday], straight, options).map((m) => m.work.id)).toEqual([endsToday.id])
    const nextFortnight = { ...options, to: new Date('2026-12-31T00:00:00Z') }
    expect(matchRoadworksToRoute([finished, later, endsToday], straight, nextFortnight).map((m) => m.work.id)).toEqual([later.id, endsToday.id])
  })

  it('treats a date-only end as the whole day but a timed end exactly', () => {
    const allDay = point(100, 0, { start: '2026-12-14T00:00:00.000Z', end: '2026-12-17T00:00:00.000Z' })
    const endedLastNight = point(200, 0, { start: '2026-12-14T00:00:00.000Z', end: '2026-12-16T23:59:00.000Z' })
    expect(matchRoadworksToRoute([allDay, endedLastNight], straight, options).map((m) => m.work.id)).toEqual([allDay.id])
  })

  it('ignores footway-only works for drivers but not for walkers', () => {
    const footway = point(400, 5, { trafficManagement: 'no_carriageway_incursion' })
    expect(matchRoadworksToRoute([footway], straight, options)).toHaveLength(0)
    expect(matchRoadworksToRoute([footway], straight, { ...options, mode: 'walking' })).toHaveLength(1)
  })

  it('lists works in the order you reach them', () => {
    const third = point(1800, 0)
    const first = point(200, 0)
    const second = point(900, 0)
    expect(matchRoadworksToRoute([third, first, second], straight, options).map((m) => m.work.id)).toEqual([first.id, second.id, third.id])
  })

  it('follows a curved route instead of the start-to-destination midpoint', () => {
    // A U-shaped journey: 5 km north, 5 km east, 5 km south. Start and destination are 5 km apart.
    const uRoute = [at(0, 0), at(0, 5000), at(5000, 5000), at(5000, 0)]
    const atMidpointOfEnds = point(2500, 0) // where the old midpoint map was centred, 2.5 km from the route
    const onTopLeg = point(2500, 5010) // 5 km from that midpoint, but on the route
    const nearStart = point(8, 300)
    const matches = matchRoadworksToRoute([atMidpointOfEnds, onTopLeg, nearStart], uRoute, options)
    expect(matches.map((m) => m.work.id)).toEqual([nearStart.id, onTopLeg.id])
    expect(matches[1].alongRouteMetres).toBeCloseTo(7500, -1)
  })
})

describe('tileKeysAlongRoute', () => {
  it('includes tiles crossed between distant route points', () => {
    // A single 0.35° diagonal segment crosses tiles between its ends.
    const keys = tileKeysAlongRoute([[-2.05, 52.51], [-1.7, 52.86]], 0.1)
    expect(keys).toContain('-21_525')
    expect(keys).toContain('-18_528')
    expect(keys).toContain('-20_526')
    expect(keys.length).toBeLessThan(20)
  })

  it('includes a neighbouring tile when the route runs along a tile edge', () => {
    const keys = tileKeysAlongRoute([[-1.95, 52.60001], [-1.92, 52.60001]], 0.1)
    expect(keys).toEqual(expect.arrayContaining(['-20_525', '-20_526']))
  })
})

describe('simplifyRoute and routeBbox', () => {
  it('drops points that add nothing to the shape and rounds coordinates', () => {
    const line = [at(0, 0), at(500, 1), at(1000, 0), at(1000, 800)]
    expect(simplifyRoute(line, 5)).toHaveLength(3)
  })

  it('pads the bounding box by the buffer', () => {
    const [west, south, east, north] = routeBbox(straight, 100)
    expect(west).toBeLessThan(straight[0][0])
    expect(east).toBeGreaterThan(straight[2][0])
    expect((north - south) / M_LAT).toBeCloseTo(200, 0)
  })
})
