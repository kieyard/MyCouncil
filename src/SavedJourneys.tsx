import { useEffect, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'

type Journey = {
  id: string
  name: string
  origin: string
  destination: string
  originPoint?: Suggestion
  destinationPoint?: Suggestion
  mode: 'driving' | 'cycling' | 'walking' | 'public transport'
}
type Suggestion = { label: string; lat: number; lon: number }

const STORAGE_KEY = 'mycouncil-saved-journeys'
const ROADWORKS_URL = 'https://one.network/'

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
        const compactPostcode = query.toUpperCase().replace(/\\s+/g, '')
        const looksLikePostcode = /^[A-Z]{1,2}[0-9][A-Z0-9]?\\s*[0-9][A-Z]{2}$/.test(compactPostcode)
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
  const [liveRoadOpenId, setLiveRoadOpenId] = useState<string | null>(null)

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
    setPrivacyMessage('Journey saved on this device.')
  }

  function removeJourney(id: string) { setJourneys((current) => current.filter((journey) => journey.id !== id)) }
  function clearJourneys() {
    setJourneys([])
    try { localStorage.removeItem(STORAGE_KEY) } catch { /* storage is optional */ }
    setPrivacyMessage('All saved journeys have been cleared from this browser.')
  }

  function checkInLiveRoad(journey: Journey) {
    setLiveRoadOpenId((current) => current === journey.id ? null : journey.id)
    setPrivacyMessage(journey.originPoint && journey.destinationPoint
      ? 'Nearby LiveRoad map opened for this journey. It shows the selected map radius around the midpoint, not a verified match to the route.'
      : 'This saved journey has no stored address coordinates yet. Re-add it and select both addresses from the suggestions to centre the nearby map.')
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
        <p className="journey-privacy">Saved locally in this browser only. Address suggestions are provided by Photon using OpenStreetMap data; the text you type is sent to that service to return matches. Manual entry remains available if suggestions are unavailable.</p>
      </form>
      <div className="journey-list"><div className="journey-list-heading"><h3>Your saved journeys</h3><span>{journeys.length} saved</span></div>
        {journeys.length === 0 ? <div className="journey-empty">No journeys saved yet. Add the routes you make regularly.</div> : journeys.map((journey) => <article className="journey-card" key={journey.id}>
          <div className="journey-card-top"><strong>{journey.name}</strong><button type="button" className="journey-remove" onClick={() => removeJourney(journey.id)}>Remove</button></div>
          <div className="journey-stops"><span><i />{journey.origin}</span><span><i />{journey.destination}</span></div>
          <span className="journey-mode">{journey.mode}</span>
          <div className="journey-alerts"><button type="button" onClick={() => void checkInLiveRoad(journey)}>{liveRoadOpenId === journey.id ? "Hide nearby roadworks map" : "Show nearby roadworks map"}</button><a href={ROADWORKS_URL} target="_blank" rel="noreferrer">Open one.network ↗</a><a href={googleMapsUrl(journey)} target="_blank" rel="noreferrer">View full route in Google Maps ↗</a></div>
          <p className="journey-status"><strong>Possible travel disruption:</strong> open the nearby map to see LiveRoad markers around the middle of this journey. These are indicators to investigate, not a confirmed route match or a prediction of delay. Selecting both addresses from the suggestions stores their coordinates on this device so MyCouncil can centre the map; manually typed addresses can still be saved but will not have a map centre.</p>
          {liveRoadOpenId === journey.id && <div className="liveroad-panel"><div className="liveroad-heading"><div><strong>LiveRoad public roadworks map</strong><span>Nearby map markers from LiveRoad; no account needed to browse</span></div><a href="https://liveroad.app/app" target="_blank" rel="noreferrer">Open LiveRoad map ↗</a></div>{journey.originPoint && journey.destinationPoint ? <><p>This map is centred approximately halfway between your saved start and destination, using LiveRoad's radius setting of 5. It helps you spot possible nearby disruption, but it does <strong>not</strong> follow your exact route or confirm that a work will affect your journey.</p><div style={{ width: '100%', overflow: 'hidden', borderRadius: '8px', border: '1px solid #dfe7dc', background: '#f3f4f6' }}><iframe title={`LiveRoad map near ${journey.name}`} src={`https://liveroad.app/embed?lat=${((journey.originPoint.lat + journey.destinationPoint.lat) / 2).toFixed(6)}&lng=${((journey.originPoint.lon + journey.destinationPoint.lon) / 2).toFixed(6)}&radius=5`} width="100%" height="360" style={{ border: 0, display: 'block' }} loading="lazy" /></div></> : <p>This saved journey was added before MyCouncil stored address coordinates. Remove and add it again, selecting both addresses from the suggestions, to show a nearby LiveRoad map here. You can still <a href="https://liveroad.app/app" target="_blank" rel="noreferrer">open LiveRoad</a> and enter the two locations manually.</p>}</div>}
        </article>)}
        {journeys.length > 0 && <button type="button" className="journey-clear" onClick={clearJourneys}>Clear all saved journeys</button>}
      </div>
    </div>
    {privacyMessage && <p className="journey-feedback" role="status">{privacyMessage}</p>}
    <p className="journey-footnote">MyCouncil does not send your saved journeys to one.network automatically. When you choose to open an external map or geocoder, those providers receive the information you enter or search for. LiveRoad is an external service. MyCouncil does not receive its map data or verify whether a reported work affects your exact route. Address suggestions © OpenStreetMap contributors, via Photon.</p>
  </section>
}

export default SavedJourneys
