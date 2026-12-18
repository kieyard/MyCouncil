// Roadworks reminders for saved journeys without a server: a calendar file of upcoming works, and a check when the
// app opens for works the resident hasn't seen yet. Everything is worked out on the device.
import { useEffect, useState } from 'react'
import { buildCalendar, type CalendarEvent } from './calendar'
import { loadRoadworksInTiles, loadRoadworksManifest, TRAFFIC_MANAGEMENT } from './roadworks'
import { matchRoadworksToRoute, tileKeysAlongRoute, type RouteMatch, type TravelMode } from './routeMatching'
import { routeMatchesJourney, type StoredRoute } from './routing'

/** How far ahead the "new roadworks" check looks. */
export const UPDATE_WINDOW_DAYS = 14

export type AlertableJourney = {
  id: string
  name: string
  mode: TravelMode
  originPoint?: { lat: number; lon: number }
  destinationPoint?: { lat: number; lon: number }
  route?: StoredRoute
  /** Roadworks the resident has already been shown for this journey (Street Manager work references). */
  seenRoadworks?: string[]
}

const londonDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' })

/** The UK calendar date (YYYY-MM-DD) of an ISO timestamp. */
export function ukDate(iso: string) {
  return londonDate.format(new Date(iso))
}

export function roadworksCalendarEvents(journeyName: string, journeyId: string, matches: RouteMatch[]): CalendarEvent[] {
  return matches.filter(({ work }) => work.start).map(({ work, alongRouteMetres }) => {
    const traffic = TRAFFIC_MANAGEMENT[work.trafficManagement ?? '']?.label ?? 'Roadworks'
    const place = [work.street, work.town].filter(Boolean).join(', ') || 'Unnamed street'
    const startDate = ukDate(work.start!)
    const endDate = work.end ? ukDate(work.end) : startDate
    return {
      uid: `${work.id}.${journeyId}@mycouncil`,
      summary: `${traffic}: ${place}`,
      location: place,
      description: [
        `On your "${journeyName}" journey, about ${(alongRouteMetres / 1000).toFixed(1)} km in.`,
        [work.activity, work.promoter].filter(Boolean).join(' by '),
        work.permitStatus === 'submitted' ? 'Permit applied for but not yet approved: dates may change.' : '',
        'Source: Department for Transport Street Manager open data via MyCouncil. Check one.network before travelling.',
      ].filter(Boolean).join('\n'),
      startDate,
      endDate: endDate < startDate ? startDate : endDate,
      alarm: { trigger: '-PT15H', description: `${traffic} on your ${journeyName} route from tomorrow` },
    }
  })
}

export function roadworksCalendar(journeyName: string, journeyId: string, matches: RouteMatch[]) {
  return buildCalendar(`MyCouncil roadworks: ${journeyName}`, roadworksCalendarEvents(journeyName, journeyId, matches))
}

function startOfToday() {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

export type JourneyUpdate = { journeyId: string; journeyName: string; unseen: RouteMatch[] }

/** Works in the next UPDATE_WINDOW_DAYS on each journey's route that the resident hasn't been shown yet. */
export async function findUnseenRoadworks(journeys: AlertableJourney[]): Promise<JourneyUpdate[]> {
  const routable = journeys.filter((journey) => routeMatchesJourney(
    journey.route,
    journey.originPoint && [journey.originPoint.lon, journey.originPoint.lat],
    journey.destinationPoint && [journey.destinationPoint.lon, journey.destinationPoint.lat],
    journey.mode,
  ))
  if (!routable.length) return []
  const manifest = await loadRoadworksManifest()
  if (!manifest) return []
  const from = startOfToday()
  const to = new Date(from.getTime() + (UPDATE_WINDOW_DAYS + 1) * 86_400_000 - 1)
  const updates: JourneyUpdate[] = []
  for (const journey of routable) {
    const route = journey.route!.coordinates
    const works = await loadRoadworksInTiles(manifest, tileKeysAlongRoute(route, manifest.tileSizeDegrees))
    const seen = new Set(journey.seenRoadworks ?? [])
    const unseen = matchRoadworksToRoute(works, route, { from, to, mode: journey.mode }).filter((match) => !seen.has(match.work.id))
    if (unseen.length) updates.push({ journeyId: journey.id, journeyName: journey.name, unseen })
  }
  return updates
}

/** Runs the unseen-roadworks check once when journeys are loaded and again whenever what has been seen changes. */
export function useUnseenRoadworks(journeys: AlertableJourney[], ready: boolean) {
  const [updates, setUpdates] = useState<JourneyUpdate[]>([])
  const signature = journeys.map((journey) => `${journey.id}:${journey.route?.calculatedAt ?? ''}:${journey.seenRoadworks?.length ?? 0}`).join('|')
  useEffect(() => {
    if (!ready) return
    let cancelled = false
    findUnseenRoadworks(journeys).then((found) => { if (!cancelled) setUpdates(found) }).catch(() => { if (!cancelled) setUpdates([]) })
    return () => { cancelled = true }
    // `signature` captures every change to `journeys` that affects the result.
  }, [signature, ready])
  return updates
}
