import { useEffect, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'

type Journey = {
  id: string
  name: string
  origin: string
  destination: string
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
        const params = new URLSearchParams({ q: value.trim(), limit: '6', lang: 'en', bbox: '-8.7,49.8,1.8,60.9' })
        const response = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, { signal: controller.signal })
        if (!response.ok) throw new Error('Address search unavailable')
        const data = await response.json() as { features?: Array<{ geometry?: { coordinates?: [number, number] }; properties?: Record<string, string> }> }
        const results = (data.features ?? []).flatMap((feature) => {
          const coords = feature.geometry?.coordinates
          const p = feature.properties ?? {}
          if (!coords || typeof coords[0] !== 'number' || typeof coords[1] !== 'number') return []
          const parts = [p.name, p.housenumber, p.street, p.postcode, p.city, p.town, p.village, p.county].filter(Boolean)
          const unique = [...new Set(parts)]
          return [{ label: unique.join(', '), lon: coords[0], lat: coords[1] }]
        }).filter((item) => item.label)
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

  return <label className="journey-field journey-autocomplete">{label}<input value={value} onChange={(event) => { onChange(event.target.value); onSelect({ label: event.target.value, lat: 0, lon: 0 }) }} onFocus={() => suggestions.length > 0 && setOpen(true)} onKeyDown={handleKeyDown} placeholder="Start typing an address or postcode" required={required} autoComplete="off" aria-autocomplete="list" aria-expanded={open} />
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
  const [mode, setMode] = useState<Journey['mode']>('driving')
  const [privacyMessage, setPrivacyMessage] = useState('')
  const [aurouteOpenId, setAurouteOpenId] = useState<string | null>(null)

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
    setJourneys((current) => [...current, { id, name: name.trim() || `${origin.trim()} to ${destination.trim()}`, origin: origin.trim(), destination: destination.trim(), mode }])
    setName(''); setOrigin(''); setDestination('')
    setPrivacyMessage('Journey saved on this device.')
  }

  function removeJourney(id: string) { setJourneys((current) => current.filter((journey) => journey.id !== id)) }
  function clearJourneys() {
    setJourneys([])
    try { localStorage.removeItem(STORAGE_KEY) } catch { /* storage is optional */ }
    setPrivacyMessage('All saved journeys have been cleared from this browser.')
  }

  async function checkInAuroute(journey: Journey) {
    const routeText = `${journey.origin} to ${journey.destination}`
    setAurouteOpenId((current) => current === journey.id ? null : journey.id)
    try {
      await navigator.clipboard.writeText(routeText)
      setPrivacyMessage('Your start and destination have been copied. In the Auroute map, paste a place or road into its search to inspect the area. The route itself is not transferred automatically.')
    } catch {
      setPrivacyMessage(`Auroute is ready below. Copy these locations into its map search: ${routeText}`)
    }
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
        <AddressAutocomplete label="Starting address" value={origin} onChange={setOrigin} onSelect={() => undefined} required />
        <AddressAutocomplete label="Destination address" value={destination} onChange={setDestination} onSelect={() => undefined} required />
        <label className="journey-field">Travel mode<select value={mode} onChange={(event) => setMode(event.target.value as Journey['mode'])}><option value="driving">Driving</option><option value="cycling">Cycling</option><option value="walking">Walking</option><option value="public transport">Public transport</option></select></label>
        <button className="journey-submit" type="submit">Save this journey</button>
        <p className="journey-privacy">Saved locally in this browser only. Address suggestions are provided by Photon using OpenStreetMap data; the text you type is sent to that service to return matches. Manual entry remains available if suggestions are unavailable.</p>
      </form>
      <div className="journey-list"><div className="journey-list-heading"><h3>Your saved journeys</h3><span>{journeys.length} saved</span></div>
        {journeys.length === 0 ? <div className="journey-empty">No journeys saved yet. Add the routes you make regularly.</div> : journeys.map((journey) => <article className="journey-card" key={journey.id}>
          <div className="journey-card-top"><strong>{journey.name}</strong><button type="button" className="journey-remove" onClick={() => removeJourney(journey.id)}>Remove</button></div>
          <div className="journey-stops"><span><i />{journey.origin}</span><span><i />{journey.destination}</span></div>
          <span className="journey-mode">{journey.mode}</span>
          <div className="journey-alerts"><button type="button" onClick={() => void checkInAuroute(journey)}>{aurouteOpenId === journey.id ? "Hide Auroute map" : "Check disruption in Auroute ↗"}</button><a href={ROADWORKS_URL} target="_blank" rel="noreferrer">Open one.network ↗</a><a href={googleMapsUrl(journey)} target="_blank" rel="noreferrer">View full route in Google Maps ↗</a></div>
          <p className="journey-status"><strong>Auroute disruption check:</strong> the public map includes English streetworks and motorway / major A-road closures. MyCouncil copies your journey locations so you can search them in Auroute. It does not currently transfer or overlay your complete route automatically.</p>
          {aurouteOpenId === journey.id && <div className="auroute-embed-panel"><div className="auroute-embed-heading"><div><strong>Auroute public network map</strong><span>Free map · no sign-in · external map service</span></div><a href="https://app.auroute.uk/map/" target="_blank" rel="noreferrer">Open full map ↗</a></div><iframe title={`Auroute roadworks and closures map for ${journey.name}`} src="https://app.auroute.uk/map/" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" /><p>Use the map search to inspect the start and destination you copied. Turn on Streetworks and Closures / Diversions layers as needed. Auroute data may be incomplete or delayed; check the linked authority or road operator before travelling.</p></div>}
        </article>)}
        {journeys.length > 0 && <button type="button" className="journey-clear" onClick={clearJourneys}>Clear all saved journeys</button>}
      </div>
    </div>
    {privacyMessage && <p className="journey-feedback" role="status">{privacyMessage}</p>}
    <p className="journey-footnote">MyCouncil does not send your saved journeys to one.network automatically. When you choose to open an external map or geocoder, those providers receive the information you enter or search for. Auroute is an external service. MyCouncil does not receive its map data or verify whether a reported work affects your exact route. Address suggestions © OpenStreetMap contributors, via Photon.</p>
  </section>
}

export default SavedJourneys
