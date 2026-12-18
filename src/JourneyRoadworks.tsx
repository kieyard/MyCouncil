import { useEffect, useMemo, useState } from 'react'
import { loadRoadworksInTiles, loadRoadworksManifest, TRAFFIC_MANAGEMENT, type Roadwork, type RoadworksManifest } from './roadworks'
import { matchRoadworksToRoute, tileKeysAlongRoute, type LonLat, type RouteMatch, type TravelMode } from './routeMatching'
import { fetchRoute, ROUTING_PROVIDER, RoutingError, routeMatchesJourney, type StoredRoute } from './routing'
import { downloadCalendar } from './calendar'
import { ReminderHelp } from './ReminderHelp'
import { roadworksCalendar } from './journeyAlerts'

export type RoutableJourney = {
  id: string
  name: string
  origin: string
  destination: string
  mode: TravelMode
  originPoint?: { lat: number; lon: number }
  destinationPoint?: { lat: number; lon: number }
  route?: StoredRoute
  seenRoadworks?: string[]
}

type Period = 'today' | 'week' | 'month'
const PERIODS: { id: Period; label: string; days: number }[] = [
  { id: 'today', label: 'Today', days: 0 },
  { id: 'week', label: 'Next 7 days', days: 7 },
  { id: 'month', label: 'Next 30 days', days: 30 },
]

const MODE_WORDS: Record<TravelMode, string> = { driving: 'by car', cycling: 'by bike', walking: 'on foot', 'public transport': 'by road (car route)' }

function startOfToday() {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

const dayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const fullDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

function describeDates(work: Roadwork) {
  const start = work.start ? dayFormat.format(new Date(work.start)) : null
  const end = work.end ? dayFormat.format(new Date(work.end)) : null
  if (start && end) return start === end ? start : `${start} – ${end}`
  return start ? `From ${start}` : end ? `Until ${end}` : 'Dates not published'
}

function describeStatus(work: Roadwork) {
  if (work.status === 'in_progress') return 'In progress'
  if (work.permitStatus === 'submitted') return 'Applied for, not yet approved'
  return 'Planned'
}

function formatDistance(metres: number) {
  return metres < 1000 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(1)} km`
}

function formatDuration(seconds: number) {
  const minutes = Math.max(1, Math.round(seconds / 60))
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}

function RouteSketch({ route, matches }: { route: LonLat[]; matches: RouteMatch[] }) {
  const width = 320
  const height = 180
  const pad = 14
  const lons = route.map(([lon]) => lon)
  const lats = route.map(([, lat]) => lat)
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2
  const kx = Math.cos((midLat * Math.PI) / 180)
  const spanX = Math.max((Math.max(...lons) - Math.min(...lons)) * kx, 1e-6)
  const spanY = Math.max(Math.max(...lats) - Math.min(...lats), 1e-6)
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY)
  const offsetX = (width - spanX * scale) / 2
  const offsetY = (height - spanY * scale) / 2
  const project = ([lon, lat]: LonLat) => [
    offsetX + (lon - Math.min(...lons)) * kx * scale,
    height - offsetY - (lat - Math.min(...lats)) * scale,
  ]
  const path = route.map((point) => project(point).map((value) => value.toFixed(1)).join(',')).join(' ')
  const [sx, sy] = project(route[0])
  const [ex, ey] = project(route[route.length - 1])
  return (
    <svg className="route-sketch" viewBox={`0 0 ${width} ${height}`} role="img"
      aria-label={`Sketch of the route with ${matches.length} roadworks marked in the order listed below`}>
      <polyline points={path} className="route-sketch-line" />
      <circle cx={sx} cy={sy} r={6} className="route-sketch-start" /><text x={sx} y={sy + 3.5} className="route-sketch-label">A</text>
      <circle cx={ex} cy={ey} r={6} className="route-sketch-end" /><text x={ex} y={ey + 3.5} className="route-sketch-label">B</text>
      {matches.map((match, index) => {
        const [x, y] = project(match.nearestPoint)
        const impact = TRAFFIC_MANAGEMENT[match.work.trafficManagement ?? '']?.impact ?? 'low'
        return <g key={match.work.id}><circle cx={x} cy={y} r={7.5} className={`route-sketch-work impact-${impact}`} /><text x={x} y={y + 3.5} className="route-sketch-label">{index + 1}</text></g>
      })}
    </svg>
  )
}

function JourneyRoadworks({ journey, onRoute, onSeen }: { journey: RoutableJourney; onRoute: (route: StoredRoute) => void; onSeen: (workIds: string[]) => void }) {
  const from: LonLat | undefined = journey.originPoint ? [journey.originPoint.lon, journey.originPoint.lat] : undefined
  const to: LonLat | undefined = journey.destinationPoint ? [journey.destinationPoint.lon, journey.destinationPoint.lat] : undefined
  const route = routeMatchesJourney(journey.route, from, to, journey.mode) ? journey.route : undefined
  const [period, setPeriod] = useState<Period>('week')
  const [manifest, setManifest] = useState<RoadworksManifest | null | undefined>(undefined)
  const [works, setWorks] = useState<Roadwork[] | null>(null)
  const [error, setError] = useState('')
  const [routing, setRouting] = useState(false)

  useEffect(() => {
    if (!route) return
    let cancelled = false
    setError('')
    setWorks(null)
    loadRoadworksManifest().then(async (loaded) => {
      if (cancelled) return
      setManifest(loaded)
      if (!loaded) return
      const found = await loadRoadworksInTiles(loaded, tileKeysAlongRoute(route.coordinates, loaded.tileSizeDegrees))
      if (!cancelled) setWorks(found)
    }).catch(() => { if (!cancelled) setError('Roadworks data could not be loaded. Check your connection and try again.') })
    return () => { cancelled = true }
  }, [route])

  const matches = useMemo(() => {
    if (!route || !works) return []
    const fromDate = startOfToday()
    const days = PERIODS.find((item) => item.id === period)!.days
    const toDate = new Date(fromDate.getTime() + (days + 1) * 86_400_000 - 1)
    return matchRoadworksToRoute(works, route.coordinates, { from: fromDate, to: toDate, mode: journey.mode })
  }, [route, works, period, journey.mode])

  // Works shown here count as seen, so they no longer appear in the "new roadworks" banner.
  useEffect(() => {
    const seen = new Set(journey.seenRoadworks ?? [])
    const fresh = matches.map((match) => match.work.id).filter((id) => !seen.has(id))
    if (fresh.length) onSeen(fresh)
  }, [matches, journey.seenRoadworks, onSeen])

  function exportCalendar() {
    const slug = journey.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'journey'
    downloadCalendar(`mycouncil-roadworks-${slug}.ics`, roadworksCalendar(journey.name, journey.id, matches))
  }

  async function findRoute() {
    if (!from || !to) return
    setRouting(true)
    setError('')
    try {
      onRoute(await fetchRoute(from, to, journey.mode))
    } catch (caught) {
      setError(caught instanceof RoutingError ? caught.message : 'The route could not be calculated. Please try again.')
    } finally {
      setRouting(false)
    }
  }

  if (!from || !to) {
    return <div className="route-roadworks"><p>This journey was saved without map positions. Remove it and add it again, choosing both addresses from the suggestions, so MyCouncil can work out the route and check it for roadworks.</p></div>
  }

  if (!route) {
    return <div className="route-roadworks">
      <p>{journey.route ? 'The journey has changed since its route was worked out.' : 'MyCouncil needs this journey\'s route to check it for roadworks.'} Finding the route sends the start and destination map positions (not the addresses) to {ROUTING_PROVIDER.name}. The route is then stored on this device only.</p>
      <button type="button" className="route-roadworks-action" onClick={() => void findRoute()} disabled={routing}>{routing ? 'Finding the route…' : 'Find the route and check for roadworks'}</button>
      {error && <p className="route-roadworks-error" role="alert">{error}</p>}
    </div>
  }

  const periodLabel = PERIODS.find((item) => item.id === period)!.label.toLowerCase()
  return (
    <div className="route-roadworks">
      <div className="route-roadworks-heading">
        <div><strong>Roadworks on this route</strong><span>{formatDistance(route.distanceMetres)} · about {formatDuration(route.durationSeconds)} {MODE_WORDS[journey.mode]} on the suggested route</span></div>
        <div className="route-roadworks-periods" role="group" aria-label="Show roadworks for">
          {PERIODS.map((item) => <button type="button" key={item.id} aria-pressed={period === item.id} className={period === item.id ? 'active' : ''} onClick={() => setPeriod(item.id)}>{item.label}</button>)}
        </div>
      </div>

      {error && <p className="route-roadworks-error" role="alert">{error}</p>}
      {manifest === null && <p>Roadworks data is not available on this site yet.</p>}
      {manifest && !works && !error && <p role="status">Checking roadworks along your route…</p>}
      {manifest && works && <>
        <p className="route-roadworks-summary" role="status">
          {matches.length === 0 ? `No known roadworks on this route ${period === 'today' ? 'today' : `in the ${periodLabel}`}.`
            : `${matches.length} known ${matches.length === 1 ? 'roadwork' : 'roadworks'} on this route ${period === 'today' ? 'today' : `in the ${periodLabel}`}.`}
        </p>
        <RouteSketch route={route.coordinates} matches={matches} />
        {matches.length > 0 && <ol className="route-roadworks-list">
          {matches.map((match) => {
            const { work } = match
            const traffic = TRAFFIC_MANAGEMENT[work.trafficManagement ?? '']
            return <li key={work.id} className={`impact-${traffic?.impact ?? 'low'}`}>
              <div className="route-work-top"><strong>{[work.street, work.town].filter(Boolean).join(', ') || 'Unnamed street'}</strong><span>{formatDistance(match.alongRouteMetres)} into your journey</span></div>
              <span className="route-work-traffic">{traffic?.label ?? 'Roadworks'}</span>
              <span className="route-work-dates">{describeDates(work)} · {describeStatus(work)}</span>
              {(work.promoter || work.activity) && <span className="route-work-detail">{[work.activity, work.promoter].filter(Boolean).join(' · ')}</span>}
            </li>
          })}
        </ol>}
        {matches.length > 0 && <div className="route-roadworks-calendar">
          <button type="button" onClick={exportCalendar}>Add {matches.length === 1 ? 'this roadwork' : `these ${matches.length} roadworks`} to your calendar (.ics)</button>
          <span>Each works appears on its dates with a reminder at 9am the day before it starts. Download again after the monthly data update to pick up changes.</span>
          <ReminderHelp />
        </div>}
        <p className="route-roadworks-note">
          Shows works on or within a few metres of the suggested route. If you usually go a different way, works on your roads may not be listed.
          {' '}Roadworks are known up to {fullDate.format(new Date(manifest.dataCompleteUntil))}: works arranged since then, including most emergency repairs, are not shown yet.
          {' '}Check <a href="https://one.network/" target="_blank" rel="noreferrer">one.network ↗</a> or <a href="https://liveroad.app/app" target="_blank" rel="noreferrer">LiveRoad ↗</a> for live updates.
        </p>
        <p className="route-roadworks-attribution">Roadworks: Department for Transport Street Manager open data. {manifest.source.attribution} {ROUTING_PROVIDER.attribution}</p>
      </>}
      <button type="button" className="route-roadworks-recalculate" onClick={() => void findRoute()} disabled={routing}>{routing ? 'Recalculating…' : 'Recalculate route'}</button>
    </div>
  )
}

export default JourneyRoadworks
