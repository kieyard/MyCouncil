import { useCallback, useEffect, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import JourneyRoadworks from './JourneyRoadworks'
import { fetchRoute, ROUTING_PROVIDER, type StoredRoute } from './routing'
import { TRAFFIC_MANAGEMENT } from './roadworks'
import { UPDATE_WINDOW_DAYS, useUnseenRoadworks } from './journeyAlerts'

type Journey = {
  id: string
  name: string
  origin: string
  destination: string
  originPoint?: Suggestion
  destinationPoint?: Suggestion
  mode: 'driving' | 'cycling' | 'walking' | 'public transport'
  /** Route line from the routing service, stored on this device to match roadworks against. */
  route?: StoredRoute
  /** Roadworks already shown for this journey, so only new ones are flagged. */
  seenRoadworks?: string[]
}
type Suggestion = { label: string; lat: number; lon: number }

const STORAGE_KEY = 'mycouncil-saved-journeys'

function AddressAutocomplete({ label, value, onChange, onSelect, required = false }: {
  label: string
  value: string
  onChange: (value: string) => void
  onSelect: (suggestion: Suggestion) => void
  required?: boolean
}) {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(-1)

  useEffect(() => {
    if (value.trim().length < 3) {
      setSuggestions([])
      setOpen(false)
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setLoading(true)
      try {
        const query = value.trim()
        const compactPostcode = query.toUpperCase().replace(/\s+/g, '')
        const looksLikePostcode = /^[A-Z]{1,2}[0-9][A-Z0-9]?\s*[0-9][A-Z]{2}$/.test(compactPostcode)
        let results: Suggestion[] = []
        if (looksLikePostcode) {
          const postcodeResponse = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(compactPostcode)}`, { signal: controller.signal })
          if (postcodeResponse.ok) {
            const postcodeData = await postcodeResponse.json() as { status?: number; result?: { postcode?: string; latitude?: number; longitude?: number; admin_district?: string } | null }
            const found = postcodeData.result
            if (found && typeof found.latitude === 'number' && typeof found.longitude === 'number') {
              results = [{ label: [found.postcode, found.admin_district].filter(Boolean).join(', '), lat: found.latitude, lon: found.longitude }]
            }
          }
        }
        if (results.length === 0) {
          const params = new URLSearchParams({ q: query, limit: '6', lang: 'en', bbox: '-8.7,49.8,1.8,60.9' })
          const response = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, { signal: controller.signal })
          if (!response.ok) throw new Error('Address search unavailable')
          const data = await response.json() as { features?: Array<{ geometry?: { coordinates?: [number, number] }; properties?: Record<string, string> }> }
          results = (data.features ?? []).flatMap((feature) => {
            const coords = feature.geometry?.coordinates
            const p = feature.properties ?? {}
            if (!coords || typeof coords[0] !== 'number' || typeof coords[1] !== 'number') return []
            const parts = [p.name, p.housenumber, p.street, p.postcode, p.city, p.town, p.village, p.county].filter(Boolean)
            const unique = [...new Set(parts)]
            return [{ label: unique.join(', '), lon: coords[0], lat: coords[1] }]
          }).filter((item) => item.label)
        }
        setSuggestions(results)
        setOpen(results.length > 0)
        setActive(-1)
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) setSuggestions([])
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 350)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [value])

  function choose(item: Suggestion) {
    onChange(item.label)
    onSelect(item)
    setSuggestions([])
    setOpen(false)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) return
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive((current) => Math.min(current + 1, suggestions.length - 1)) }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActive((current) => Math.max(current - 1, 0)) }
    if (event.key === 'Escape') setOpen(false)
    if (event.key === 'Enter' && active >= 0) { event.preventDefault(); choose(suggestions[active]) }
  }

  return <label className="journey-field journey-autocomplete">{label}<input value={value} onChange={(event) => onChange(event.target.value)} onFocus={() => suggestions.length > 0 && setOpen(true)} onKeyDown={handleKeyDown} placeholder="Start typing an address or postcode" required={required} autoComplete="off" aria-autocomplete="list" aria-expanded={open} />
    {loading && <span className="address-search-status">Finding addresses…</span>}
    {open && <div className="address-suggestions" role="listbox">{suggestions.map((item, index) => <button type="button" role="option" aria-selected={active === index} className={active === index ? 'active' : ''} key={`${item.label}-${index}`} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(item)}>{item.label}</button>)}</div>}
  </label>
}

function SavedJourneys() {
  const [journeys, setJourneys] = useState<Journey[]>([])
  const [loaded, setLoaded] = useState(false)
  const [name, setName] = useState('')
  const [origin, setOrigin] = useState('')
  const [destination, setDestination] = useState('')
  const [originPoint, setOriginPoint] = useState<Suggestion | null>(null)
  const [destinationPoint, setDestinationPoint] = useState<Suggestion | null>(null)
  const [mode, setMode] = useState<Journey['mode']>('driving')
  const [privacyMessage, setPrivacyMessage] = useState('')
  const [roadworksOpenId, setRoadworksOpenId] = useState<string | null>(null)

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) setJourneys(JSON.parse(saved) as Journey[])
    } catch { setJourneys([]) }
    setLoaded(true)
  }, [])

  useEffect(() => {
    if (!loaded) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(journeys))
      window.dispatchEvent(new Event('mycouncil-storage-change'))
    }
    catch { setPrivacyMessage('Browser storage is unavailable. Your journeys may not be saved after you close this page.') }
  }, [journeys, loaded])


  function addJourney(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `journey-${Date.now()}`
    setJourneys((current) => [...current, { id, name: name.trim() || `${origin.trim()} to ${destination.trim()}`, origin: origin.trim(), destination: destination.trim(), originPoint: originPoint ?? undefined, destinationPoint: destinationPoint ?? undefined, mode }])
    setName(''); setOrigin(''); setDestination(''); setOriginPoint(null); setDestinationPoint(null)
    if (originPoint && destinationPoint) {
      setPrivacyMessage('Journey saved on this device. Working out its route…')
      fetchRoute([originPoint.lon, originPoint.lat], [destinationPoint.lon, destinationPoint.lat], mode)
        .then((route) => { setRoute(id, route); setPrivacyMessage('Journey and route saved on this device.') })
        .catch(() => setPrivacyMessage('Journey saved on this device. Its route could not be worked out yet; you can try again from "Check roadworks on this route".'))
    } else {
      setPrivacyMessage('Journey saved on this device. Choose both addresses from the suggestions to check it for roadworks.')
    }
  }

  function setRoute(id: string, route: StoredRoute) {
    setJourneys((current) => current.map((journey) => journey.id === id ? { ...journey, route } : journey))
  }

  const markSeen = useCallback((id: string, workIds: string[]) => {
    setJourneys((current) => current.map((journey) => {
      if (journey.id !== id) return journey
      // Keep the most recent references only; old works drop out of the data anyway.
      const seenRoadworks = [...new Set([...(journey.seenRoadworks ?? []), ...workIds])].slice(-500)
      return { ...journey, seenRoadworks }
    }))
  }, [])

  const updates = useUnseenRoadworks(journeys, loaded)
  const unseenCount = (id: string) => updates.find((update) => update.journeyId === id)?.unseen.length ?? 0

  function showJourneyRoadworks(id: string) {
    setRoadworksOpenId(id)
    window.setTimeout(() => document.getElementById(`journey-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  function removeJourney(id: string) { setJourneys((current) => current.filter((journey) => journey.id !== id)) }
  function clearJourneys() {
    setJourneys([])
    try { localStorage.removeItem(STORAGE_KEY) } catch { /* storage is optional */ }
    setPrivacyMessage('All saved journeys have been cleared from this browser.')
  }

  function googleMapsUrl(journey: Journey) {
    const params = new URLSearchParams({ api: '1', origin: journey.origin, destination: journey.destination, travelmode: journey.mode === 'public transport' ? 'transit' : journey.mode === 'cycling' ? 'bicycling' : journey.mode })
    return `https://www.google.com/maps/dir/?${params.toString()}`
  }

  return <section className="journeys-section" id="journeys">
    <div className="journeys-heading"><div><p className="eyebrow">YOUR REGULAR ROUTES</p><h2>Keep an eye on<br />the way ahead.</h2></div><p>Save journeys such as Home to work, school or the shops. Your saved routes stay in this browser; MyCouncil does not create an account or upload them.</p></div>
    <div className="journeys-layout">
      <form className="journey-form" onSubmit={addJourney}>
        <h3>Add a regular journey</h3>
        <label className="journey-field">Journey name <span>Optional</span><input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Home to work" /></label>
        <AddressAutocomplete label="Starting address" value={origin} onChange={(value) => { setOrigin(value); setOriginPoint(null) }} onSelect={setOriginPoint} required />
        <AddressAutocomplete label="Destination address" value={destination} onChange={(value) => { setDestination(value); setDestinationPoint(null) }} onSelect={setDestinationPoint} required />
        <label className="journey-field">Travel mode<select value={mode} onChange={(event) => setMode(event.target.value as Journey['mode'])}><option value="driving">Driving</option><option value="cycling">Cycling</option><option value="walking">Walking</option><option value="public transport">Public transport</option></select></label>
        <button className="journey-submit" type="submit">Save this journey</button>
        <p className="journey-privacy">Saved locally in this browser only. Address suggestions are provided by Photon using OpenStreetMap data; the text you type is sent to that service to return matches. When you choose both addresses from the suggestions, their map positions (not the addresses) are sent once to {ROUTING_PROVIDER.name} to work out the route, which is then stored in this browser to check for roadworks.</p>
      </form>
      <div className="journey-list"><div className="journey-list-heading"><h3>Your saved journeys</h3><span>{journeys.length} saved</span></div>
        {updates.length > 0 && <div className="journey-updates" role="status">
          <strong>New roadworks on your journeys</strong>
          <ul>{updates.map((update) => {
            const first = update.unseen[0].work
            return <li key={update.journeyId}><span><b>{update.journeyName}</b>: {update.unseen.length} new {update.unseen.length === 1 ? 'roadwork' : 'roadworks'} in the next {UPDATE_WINDOW_DAYS} days, including {(TRAFFIC_MANAGEMENT[first.trafficManagement ?? '']?.label ?? 'roadworks').toLowerCase()} on {first.street ?? 'an unnamed street'}.</span><button type="button" onClick={() => showJourneyRoadworks(update.journeyId)}>Show</button></li>
          })}</ul>
        </div>}
        {journeys.length === 0 ? <div className="journey-empty">No journeys saved yet. Add the routes you make regularly.</div> : journeys.map((journey) => <article className="journey-card" key={journey.id} id={`journey-${journey.id}`}>
          <div className="journey-card-top"><strong>{journey.name}</strong><button type="button" className="journey-remove" onClick={() => removeJourney(journey.id)}>Remove</button></div>
          <div className="journey-stops"><span><i />{journey.origin}</span><span><i />{journey.destination}</span></div>
          <span className="journey-mode">{journey.mode}</span>
          <div className="journey-alerts"><button type="button" aria-expanded={roadworksOpenId === journey.id} onClick={() => setRoadworksOpenId((current) => current === journey.id ? null : journey.id)}>{roadworksOpenId === journey.id ? 'Hide roadworks' : unseenCount(journey.id) ? `Check roadworks on this route (${unseenCount(journey.id)} new)` : 'Check roadworks on this route'}</button><a href={googleMapsUrl(journey)} target="_blank" rel="noreferrer">View route in Google Maps ↗</a></div>
          {roadworksOpenId === journey.id && <JourneyRoadworks journey={journey} onRoute={(route) => setRoute(journey.id, route)} onSeen={(ids) => markSeen(journey.id, ids)} />}
        </article>)}
        {journeys.length > 0 && <button type="button" className="journey-clear" onClick={clearJourneys}>Clear all saved journeys</button>}
      </div>
    </div>
    {privacyMessage && <p className="journey-feedback" role="status">{privacyMessage}</p>}
    <p className="journey-footnote">Roadworks are checked on this device against Department for Transport open data, refreshed monthly. When you open an external map or use address search, those providers receive what you enter or search for. Address suggestions © OpenStreetMap contributors, via Photon. {ROUTING_PROVIDER.attribution}</p>
  </section>
}

export default SavedJourneys
