// Client for the static roadworks data built by scripts/roadworks/build.py from DfT Street Manager open data.
// Data is split into tiles of `tileSizeDegrees` so the browser fetches only the area around a journey.
// See docs/decisions/0002-roadworks-data-source.md.

export type Bbox = [west: number, south: number, east: number, north: number]

export type RoadworksGeometry =
  | { type: 'Point'; coordinates: [number, number] }
  | { type: 'MultiPoint'; coordinates: [number, number][] }
  | { type: 'LineString'; coordinates: [number, number][] }
  | { type: 'MultiLineString'; coordinates: [number, number][][] }
  | { type: 'Polygon'; coordinates: [number, number][][] }
  | { type: 'MultiPolygon'; coordinates: [number, number][][][] }

export type Roadwork = {
  id: string
  permit: string
  street: string | null
  town: string | null
  highwayAuthority: string | null
  promoter: string | null
  activity: string | null
  /** Street Manager work category, e.g. minor, standard, major, immediate_urgent. */
  category: string | null
  /** Street Manager traffic management type, e.g. road_closure, two_way_signals, lane_closure. */
  trafficManagement: string | null
  locationType: string | null
  trafficSensitive: boolean
  status: 'planned' | 'in_progress'
  /** submitted means applied for but not yet granted. */
  permitStatus: string | null
  start: string | null
  end: string | null
  updated: string
  bbox: Bbox
  geometry: RoadworksGeometry
}

export type RoadworksManifest = {
  schemaVersion: string
  generatedAt: string
  asOf: string
  /** Newest event in the archive: anything submitted after this is not in the data yet. */
  dataCompleteUntil: string
  source: { name: string; url: string; licence: string; licenceUrl: string; attribution: string; months: string[] }
  region: { west: number; south: number; east: number; north: number }
  coverageNote: string
  tileSizeDegrees: number
  tiles: Record<string, number>
  totalWorks: number
}

/** Plain-English labels and impact for Street Manager traffic management types. */
export const TRAFFIC_MANAGEMENT: Record<string, { label: string; impact: 'high' | 'medium' | 'low' }> = {
  road_closure: { label: 'Road closure', impact: 'high' },
  contra_flow: { label: 'Contraflow', impact: 'medium' },
  convoy_workings: { label: 'Convoy working', impact: 'medium' },
  lane_closure: { label: 'Lane closure', impact: 'medium' },
  multi_way_signals: { label: 'Temporary traffic lights (multi-way)', impact: 'medium' },
  two_way_signals: { label: 'Temporary traffic lights (two-way)', impact: 'medium' },
  stop_go_boards: { label: 'Stop/go boards', impact: 'medium' },
  priority_working: { label: 'Priority working', impact: 'low' },
  give_and_take: { label: 'Narrowed road (give and take)', impact: 'low' },
  temp_obstruction_15_minute_delay: { label: 'Temporary obstruction (short delays)', impact: 'low' },
  some_carriageway_incursion: { label: 'Works partly in the road', impact: 'low' },
  no_carriageway_incursion: { label: 'Pavement or verge works', impact: 'low' },
}

const baseUrl = `${import.meta.env.BASE_URL}data/roadworks`
const tileCache = new Map<string, Promise<Roadwork[]>>()
let manifestPromise: Promise<RoadworksManifest | null> | null = null

/** Loads the manifest, or null when this deployment has no roadworks data. */
export function loadRoadworksManifest(): Promise<RoadworksManifest | null> {
  manifestPromise ??= fetch(`${baseUrl}/manifest.json`, { cache: 'no-cache' })
    .then((response) => response.ok ? response.json() as Promise<RoadworksManifest> : null)
    .catch(() => null)
  return manifestPromise
}

export function tileKeysForBbox(manifest: RoadworksManifest, [west, south, east, north]: Bbox): string[] {
  const size = manifest.tileSizeDegrees
  const keys: string[] = []
  for (let x = Math.floor(west / size); x <= Math.floor(east / size); x += 1) {
    for (let y = Math.floor(south / size); y <= Math.floor(north / size); y += 1) {
      const key = `${x}_${y}`
      if (manifest.tiles[key]) keys.push(key)
    }
  }
  return keys
}

function loadTile(key: string, version: string): Promise<Roadwork[]> {
  let tile = tileCache.get(key)
  if (!tile) {
    tile = fetch(`${baseUrl}/tiles/${key}.json?v=${encodeURIComponent(version)}`)
      .then((response) => {
        if (!response.ok) throw new Error(`Roadworks tile ${key} could not be loaded.`)
        return response.json() as Promise<{ works: Roadwork[] }>
      })
      .then((data) => data.works)
    tile.catch(() => tileCache.delete(key))
    tileCache.set(key, tile)
  }
  return tile
}

/** Returns every work in the given tiles, each once. Tiles the manifest doesn't list (no works) are skipped. */
export async function loadRoadworksInTiles(manifest: RoadworksManifest, keys: string[]): Promise<Roadwork[]> {
  const tiles = await Promise.all(keys.filter((key) => manifest.tiles[key]).map((key) => loadTile(key, manifest.generatedAt)))
  const unique = new Map<string, Roadwork>()
  for (const work of tiles.flat()) unique.set(work.id, work)
  return [...unique.values()]
}

/** Returns every work whose bounding box overlaps `bbox`, each once. */
export async function loadRoadworksInBbox(manifest: RoadworksManifest, bbox: Bbox): Promise<Roadwork[]> {
  const [west, south, east, north] = bbox
  return (await loadRoadworksInTiles(manifest, tileKeysForBbox(manifest, bbox))).filter(({ bbox: [w, s, e, n] }) =>
    e >= west && w <= east && n >= south && s <= north)
}

/** End of the works in milliseconds. A date with no time (midnight exactly) means the works run until the end of that day. */
export function workEndTime(work: Roadwork): number {
  if (!work.end) return Number.POSITIVE_INFINITY
  const end = Date.parse(work.end)
  return work.end.includes('T00:00:00') ? end + 86_399_999 : end
}

/** True when the work overlaps the period from `from` to `to` (inclusive), using its published dates. */
export function isWorkActiveBetween(work: Roadwork, from: Date, to: Date = from): boolean {
  const start = work.start ? Date.parse(work.start) : Number.NEGATIVE_INFINITY
  return start <= to.getTime() && workEndTime(work) >= from.getTime()
}
