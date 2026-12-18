// Matches roadworks to a journey's route line, entirely on the device.
// Distances use a local flat projection in metres, which is accurate to well under 1% at the scale of a journey.
import type { Bbox, Roadwork, RoadworksGeometry } from './roadworks'
import { isWorkActiveBetween } from './roadworks'

export type LonLat = [number, number]
export type TravelMode = 'driving' | 'cycling' | 'walking' | 'public transport'
type XY = [number, number]

export type RouteMatch = {
  work: Roadwork
  /** Shortest distance between the works and the route line, in metres. */
  distanceMetres: number
  /** How far along the route (from the start) the works are, in metres. */
  alongRouteMetres: number
  /** Position on the route closest to the works. */
  nearestPoint: LonLat
}

export type MatchOptions = {
  /** Works further than this from the route line are ignored. */
  bufferMetres?: number
  from: Date
  to: Date
  mode: TravelMode
}

/** Works must be within this distance of the route line to count as "on" it. Works are usually mapped on the street itself. */
export const DEFAULT_BUFFER_METRES = 25
const METRES_PER_DEGREE_LAT = 110_574

function projection(referenceLat: number) {
  const metresPerDegreeLon = 111_320 * Math.cos((referenceLat * Math.PI) / 180)
  return {
    toXY: ([lon, lat]: LonLat): XY => [lon * metresPerDegreeLon, lat * METRES_PER_DEGREE_LAT],
    toLonLat: ([x, y]: XY): LonLat => [x / metresPerDegreeLon, y / METRES_PER_DEGREE_LAT],
    metresPerDegreeLon,
  }
}

function closestOnSegment(p: XY, a: XY, b: XY): { distance: number; t: number } {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const lengthSq = dx * dx + dy * dy
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lengthSq))
  return { distance: Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy), t }
}

function cross(o: XY, a: XY, b: XY) {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
}

function segmentsCross(a: XY, b: XY, c: XY, d: XY) {
  const d1 = cross(c, d, a)
  const d2 = cross(c, d, b)
  const d3 = cross(a, b, c)
  const d4 = cross(a, b, d)
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
}

function pointInRing(p: XY, ring: XY[]) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** The works geometry as separate parts: lone points, lines (open) and rings (closed polygons). */
function geometryParts(geometry: RoadworksGeometry): { points: LonLat[]; lines: LonLat[][]; rings: LonLat[][] } {
  switch (geometry.type) {
    case 'Point': return { points: [geometry.coordinates], lines: [], rings: [] }
    case 'MultiPoint': return { points: geometry.coordinates, lines: [], rings: [] }
    case 'LineString': return { points: [], lines: [geometry.coordinates], rings: [] }
    case 'MultiLineString': return { points: [], lines: geometry.coordinates, rings: [] }
    case 'Polygon': return { points: [], lines: [], rings: [geometry.coordinates[0]] }
    case 'MultiPolygon': return { points: [], lines: [], rings: geometry.coordinates.map((polygon) => polygon[0]) }
  }
}

type RouteIndex = {
  toXY: (point: LonLat) => XY
  toLonLat: (point: XY) => LonLat
  points: XY[]
  /** Distance from the start to each route vertex. */
  cumulative: number[]
  /** Bounding box of each segment, for quick rejection. */
  segmentBoxes: [number, number, number, number][]
}

function indexRoute(route: LonLat[]): RouteIndex {
  const referenceLat = route.reduce((sum, [, lat]) => sum + lat, 0) / route.length
  const { toXY, toLonLat } = projection(referenceLat)
  const points = route.map(toXY)
  const cumulative = [0]
  const segmentBoxes: RouteIndex['segmentBoxes'] = []
  for (let i = 1; i < points.length; i += 1) {
    const [ax, ay] = points[i - 1]
    const [bx, by] = points[i]
    cumulative.push(cumulative[i - 1] + Math.hypot(bx - ax, by - ay))
    segmentBoxes.push([Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)])
  }
  return { toXY, toLonLat, points, cumulative, segmentBoxes }
}

function boxDistance(box: [number, number, number, number], [minX, minY, maxX, maxY]: [number, number, number, number]) {
  const dx = Math.max(0, box[0] - maxX, minX - box[2])
  const dy = Math.max(0, box[1] - maxY, minY - box[3])
  return Math.hypot(dx, dy)
}

/** Nearest approach of the works to the route, or null when it is further than `limit` metres away. */
function nearest(geometry: RoadworksGeometry, route: RouteIndex, limit: number): Omit<RouteMatch, 'work'> | null {
  const { points: lonePoints, lines, rings } = geometryParts(geometry)
  const vertices = [...lonePoints, ...lines.flat(), ...rings.flat()].map(route.toXY)
  if (!vertices.length) return null
  const workBox: [number, number, number, number] = [
    Math.min(...vertices.map((p) => p[0])), Math.min(...vertices.map((p) => p[1])),
    Math.max(...vertices.map((p) => p[0])), Math.max(...vertices.map((p) => p[1])),
  ]
  const segments: [XY, XY][] = []
  for (const part of [...lines, ...rings]) {
    const xy = part.map(route.toXY)
    for (let i = 1; i < xy.length; i += 1) segments.push([xy[i - 1], xy[i]])
  }
  const ringsXY = rings.map((ring) => ring.map(route.toXY))

  let best: { distance: number; segment: number; t: number } | null = null
  const consider = (distance: number, segment: number, t: number) => {
    if (!best || distance < best.distance) best = { distance, segment, t }
  }
  for (let s = 0; s < route.segmentBoxes.length; s += 1) {
    if (boxDistance(route.segmentBoxes[s], workBox) > limit) continue
    const a = route.points[s]
    const b = route.points[s + 1]
    // Route crosses one of the works' lines or edges: distance 0.
    for (const [c, d] of segments) {
      if (segmentsCross(a, b, c, d)) {
        const denominator = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])
        const t = denominator === 0 ? 0 : ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / denominator
        consider(0, s, t)
      }
    }
    // Route runs inside a works area.
    if (ringsXY.some((ring) => pointInRing(a, ring))) consider(0, s, 0)
    // Works vertices to the route segment.
    for (const vertex of vertices) {
      const { distance, t } = closestOnSegment(vertex, a, b)
      consider(distance, s, t)
    }
    // Route vertices to the works' lines and edges (catches works that run alongside the route).
    for (const [c, d] of segments) {
      consider(closestOnSegment(a, c, d).distance, s, 0)
      consider(closestOnSegment(b, c, d).distance, s, 1)
    }
  }
  const found = best as { distance: number; segment: number; t: number } | null
  if (!found || found.distance > limit) return null
  const a = route.points[found.segment]
  const b = route.points[found.segment + 1]
  const segmentLength = route.cumulative[found.segment + 1] - route.cumulative[found.segment]
  return {
    distanceMetres: found.distance,
    alongRouteMetres: route.cumulative[found.segment] + found.t * segmentLength,
    nearestPoint: route.toLonLat([a[0] + found.t * (b[0] - a[0]), a[1] + found.t * (b[1] - a[1])]),
  }
}

/** Whether works of this kind matter for the travel mode (footway-only works don't hold up drivers or buses). */
export function affectsMode(work: Roadwork, mode: TravelMode) {
  if (mode === 'walking') return true
  return work.trafficManagement !== 'no_carriageway_incursion'
}

/** Works within `bufferMetres` of the route, active during the period and relevant to the mode, in route order. */
export function matchRoadworksToRoute(works: Roadwork[], route: LonLat[], options: MatchOptions): RouteMatch[] {
  if (route.length < 2) return []
  const buffer = options.bufferMetres ?? DEFAULT_BUFFER_METRES
  const index = indexRoute(route)
  const matches: RouteMatch[] = []
  for (const work of works) {
    if (!affectsMode(work, options.mode) || !isWorkActiveBetween(work, options.from, options.to)) continue
    const result = nearest(work.geometry, index, buffer)
    if (result) matches.push({ work, ...result })
  }
  return matches.sort((a, b) => a.alongRouteMetres - b.alongRouteMetres)
}

/** Bounding box of the route, widened by `bufferMetres`. */
export function routeBbox(route: LonLat[], bufferMetres = DEFAULT_BUFFER_METRES): Bbox {
  const lons = route.map(([lon]) => lon)
  const lats = route.map(([, lat]) => lat)
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2
  const padLat = bufferMetres / METRES_PER_DEGREE_LAT
  const padLon = bufferMetres / projection(midLat).metresPerDegreeLon
  return [Math.min(...lons) - padLon, Math.min(...lats) - padLat, Math.max(...lons) + padLon, Math.max(...lats) + padLat]
}

/** Data tiles (of `tileSize` degrees) that the route passes through or comes within `bufferMetres` of. */
export function tileKeysAlongRoute(route: LonLat[], tileSize: number, bufferMetres = DEFAULT_BUFFER_METRES): string[] {
  const keys = new Set<string>()
  const padLat = bufferMetres / METRES_PER_DEGREE_LAT
  const addAround = ([lon, lat]: LonLat) => {
    const padLon = bufferMetres / projection(lat).metresPerDegreeLon
    for (const x of [lon - padLon, lon + padLon]) {
      for (const y of [lat - padLat, lat + padLat]) keys.add(`${Math.floor(x / tileSize)}_${Math.floor(y / tileSize)}`)
    }
  }
  for (let i = 0; i < route.length; i += 1) {
    addAround(route[i])
    if (i === 0) continue
    // Sample long segments so tiles they cross between vertices are not missed.
    const [lon1, lat1] = route[i - 1]
    const [lon2, lat2] = route[i]
    const steps = Math.ceil(Math.max(Math.abs(lon2 - lon1), Math.abs(lat2 - lat1)) / (tileSize / 4))
    for (let step = 1; step < steps; step += 1) {
      const t = step / steps
      addAround([lon1 + t * (lon2 - lon1), lat1 + t * (lat2 - lat1)])
    }
  }
  return [...keys].sort()
}

/** Douglas-Peucker simplification of a route line, tolerance in metres, so it stays small in browser storage. */
export function simplifyRoute(route: LonLat[], toleranceMetres = 5): LonLat[] {
  if (route.length <= 2) return route
  const { toXY } = projection(route[0][1])
  const xy = route.map(toXY)
  const keep = new Array<boolean>(route.length).fill(false)
  keep[0] = keep[route.length - 1] = true
  const stack: [number, number][] = [[0, route.length - 1]]
  while (stack.length) {
    const [start, end] = stack.pop()!
    let worst = -1
    let worstIndex = -1
    for (let i = start + 1; i < end; i += 1) {
      const { distance } = closestOnSegment(xy[i], xy[start], xy[end])
      if (distance > worst) { worst = distance; worstIndex = i }
    }
    if (worstIndex >= 0 && worst > toleranceMetres) {
      keep[worstIndex] = true
      stack.push([start, worstIndex], [worstIndex, end])
    }
  }
  return route.filter((_, i) => keep[i]).map(([lon, lat]) => [Math.round(lon * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5])
}
