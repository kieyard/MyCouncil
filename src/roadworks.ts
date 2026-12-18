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

/** Returns every work whose bounding box overlaps `bbox`, each once. */
export async function loadRoadworksInBbox(manifest: RoadworksManifest, bbox: Bbox): Promise<Roadwork[]> {
  const tiles = await Promise.all(tileKeysForBbox(manifest, bbox).map((key) => loadTile(key, manifest.generatedAt)))
  const [west, south, east, north] = bbox
  const unique = new Map<string, Roadwork>()
  for (const work of tiles.flat()) {
    const [w, s, e, n] = work.bbox
    if (e >= west && w <= east && n >= south && s <= north) unique.set(work.id, work)
  }
  return [...unique.values()]
}

/** True when the work overlaps the period from `from` to `to` (inclusive), using its published dates. */
export function isWorkActiveBetween(work: Roadwork, from: Date, to: Date = from): boolean {
  const start = work.start ? Date.parse(work.start) : Number.NEGATIVE_INFINITY
  const end = work.end ? Date.parse(work.end) + 86_399_999 : Number.POSITIVE_INFINITY
  return start <= to.getTime() && end >= from.getTime()
}
