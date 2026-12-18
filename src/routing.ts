// Fetches a journey's route line once, when the journey is saved, so roadworks can be matched to it on the device.
// Uses the public OSRM servers run by FOSSGIS for OpenStreetMap (the same ones openstreetmap.org uses for directions).
// Only the start and destination coordinates are sent. See docs/decisions/0003-journey-routing.md.
import { simplifyRoute, type LonLat, type TravelMode } from './routeMatching'

export type StoredRoute = {
  provider: 'fossgis-osrm'
  /** OSRM profile used. Public transport uses the car profile, as buses mostly follow the main roads. */
  profile: 'car' | 'bike' | 'foot'
  coordinates: LonLat[]
  distanceMetres: number
  durationSeconds: number
  calculatedAt: string
  /** The start and destination the route was calculated for, so a changed journey is recalculated. */
  from: LonLat
  to: LonLat
}

export const ROUTING_PROVIDER = {
  name: 'FOSSGIS OSRM routing (OpenStreetMap data)',
  attribution: 'Route © OpenStreetMap contributors, routing by FOSSGIS e.V.',
  usagePolicyUrl: 'https://fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/',
}

const BASE_URL = 'https://routing.openstreetmap.de'

export function profileForMode(mode: TravelMode): StoredRoute['profile'] {
  if (mode === 'cycling') return 'bike'
  if (mode === 'walking') return 'foot'
  return 'car'
}

type OsrmResponse = {
  code: string
  message?: string
  routes?: { distance: number; duration: number; geometry: { type: 'LineString'; coordinates: LonLat[] } }[]
}

export class RoutingError extends Error {}

export async function fetchRoute(from: LonLat, to: LonLat, mode: TravelMode, signal?: AbortSignal): Promise<StoredRoute> {
  const profile = profileForMode(mode)
  const points = [from, to].map(([lon, lat]) => `${lon.toFixed(6)},${lat.toFixed(6)}`).join(';')
  const url = `${BASE_URL}/routed-${profile}/route/v1/driving/${points}?overview=full&geometries=geojson&alternatives=false&steps=false`
  let response: Response
  try {
    response = await fetch(url, { signal })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new RoutingError('The route service could not be reached. Check your connection and try again.')
  }
  const data = await response.json().catch(() => null) as OsrmResponse | null
  const route = data?.routes?.[0]
  if (!response.ok || data?.code !== 'Ok' || !route || route.geometry.coordinates.length < 2) {
    throw new RoutingError(data?.code === 'NoRoute'
      ? 'No route could be found between these two places for this travel mode.'
      : 'The route service could not calculate this journey right now. Please try again later.')
  }
  return {
    provider: 'fossgis-osrm',
    profile,
    coordinates: simplifyRoute(route.geometry.coordinates),
    distanceMetres: Math.round(route.distance),
    durationSeconds: Math.round(route.duration),
    calculatedAt: new Date().toISOString(),
    from,
    to,
  }
}

/** True when a stored route still belongs to the journey's current start, destination and travel mode. */
export function routeMatchesJourney(route: StoredRoute | undefined, from: LonLat | undefined, to: LonLat | undefined, mode: TravelMode) {
  if (!route || !from || !to) return false
  const same = (a: LonLat, b: LonLat) => Math.abs(a[0] - b[0]) < 1e-5 && Math.abs(a[1] - b[1]) < 1e-5
  return route.profile === profileForMode(mode) && same(route.from, from) && same(route.to, to)
}
