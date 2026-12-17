#!/usr/bin/env node
// Validates the generated roadworks data in public/data/roadworks (see scripts/roadworks/build.py).
// The data is produced by a scheduled workflow and is not committed to main, so a missing directory
// is not an error locally; pass --require to fail when it is missing (the deploy workflow does).
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const dir = join(root, 'public/data/roadworks')
const requireData = process.argv.includes('--require')
const errors = []
const fail = (where, message) => { if (errors.length < 50) errors.push(`${where}: ${message}`) }

if (!existsSync(join(dir, 'manifest.json'))) {
  const message = 'No roadworks data in public/data/roadworks (run scripts/roadworks/build.py to generate it).'
  if (requireData) { console.error(`error    ${message}`); process.exit(1) }
  console.log(message)
  process.exit(0)
}

const GEOMETRY_TYPES = new Set(['Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon'])
const STATUSES = new Set(['planned', 'in_progress'])
const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'))
const { region, tileSizeDegrees: size } = manifest

if (manifest.schemaVersion !== '1.0') fail('manifest', `unexpected schemaVersion ${manifest.schemaVersion}`)
for (const field of ['generatedAt', 'asOf', 'dataCompleteUntil']) if (Number.isNaN(Date.parse(manifest[field]))) fail('manifest', `${field} is not a date`)
if (!manifest.source?.licence || !manifest.source?.attribution) fail('manifest', 'missing source licence or attribution')
if (!(size > 0)) fail('manifest', 'tileSizeDegrees must be positive')
if (!region || !(region.west < region.east && region.south < region.north)) fail('manifest', 'invalid region')

const ageDays = (Date.now() - Date.parse(manifest.dataCompleteUntil)) / 86_400_000
if (ageDays > 75) console.warn(`warning  roadworks data is only complete until ${manifest.dataCompleteUntil} (${Math.round(ageDays)} days ago)`)

const files = readdirSync(join(dir, 'tiles')).filter((file) => file.endsWith('.json'))
const listed = Object.keys(manifest.tiles ?? {})
if (files.length !== listed.length) fail('manifest', `lists ${listed.length} tiles but ${files.length} tile files exist`)

const margin = 0.5 // works can extend a little beyond the region box used to select them
const unique = new Set()
for (const file of files) {
  const key = file.replace(/\.json$/, '')
  const where = `tiles/${file}`
  const tile = JSON.parse(readFileSync(join(dir, 'tiles', file), 'utf8'))
  if (tile.tile !== key) fail(where, 'tile key does not match file name')
  if (manifest.tiles?.[key] !== tile.works?.length) fail(where, `manifest count ${manifest.tiles?.[key]} differs from ${tile.works?.length} works`)
  const [tx, ty] = key.split('_').map(Number)
  for (const work of tile.works ?? []) {
    const at = `${where} ${work.id}`
    unique.add(work.id)
    if (!work.id || !work.permit) fail(at, 'missing id or permit reference')
    if (!STATUSES.has(work.status)) fail(at, `unknown status ${work.status}`)
    if (work.start && Number.isNaN(Date.parse(work.start))) fail(at, `bad start ${work.start}`)
    if (work.end && Number.isNaN(Date.parse(work.end))) fail(at, `bad end ${work.end}`)
    if (!GEOMETRY_TYPES.has(work.geometry?.type)) fail(at, `unknown geometry ${work.geometry?.type}`)
    const [west, south, east, north] = work.bbox ?? []
    if (!(west <= east && south <= north)) fail(at, 'invalid bbox')
    if (west < region.west - margin || east > region.east + margin || south < region.south - margin || north > region.north + margin) fail(at, 'outside the region')
    if (Math.floor(east / size) < tx || Math.floor(west / size) > tx || Math.floor(north / size) < ty || Math.floor(south / size) > ty) fail(at, `bbox does not touch tile ${key}`)
  }
}
if (unique.size !== manifest.totalWorks) fail('manifest', `totalWorks ${manifest.totalWorks} differs from ${unique.size} unique works in tiles`)

for (const message of errors) console.error(`error    ${message}`)
console.log(`Checked roadworks data: ${unique.size} works in ${files.length} tiles, complete until ${manifest.dataCompleteUntil}: ${errors.length} errors.`)
process.exit(errors.length ? 1 : 0)
