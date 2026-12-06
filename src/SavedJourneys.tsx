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
const LIVEROAD_COUNCIL_PAGES = [
  { council: 'Walsall', url: 'https://liveroad.app/roadworks/walsall-metropolitan-borough-council' },
  { council: 'Sandwell', url: 'https://liveroad.app/roadworks/sandwell-metropolitan-borough-council' },
] as const

type LiveRoadworkEntry = {
  name: string
  detail: string
  kind: 'section58' | 'potentialWorks' | 'other'
  dates: string[]
  impact?: string
  links: Array<{ text: string; href: string }>
}
type LiveRoadTestResult = {
  council: string
  status: 'success' | 'blocked' | 'error'
  message: string
  title?: string
  contentType?: string
  textLength?: number
  preview?: string
  relevantLinks?: Array<{ text: string; href: string }>
  dataHints?: string[]
  scriptHints?: string[]
  structuredItems?: string[]
  structuredItemCount?: number
  roadworkEntries?: LiveRoadworkEntry[]
}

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
  const [liveRoadOpenId, setLiveRoadOpenId] = useState<string | null>(null)
  const [liveRoadTesting, setLiveRoadTesting] = useState(false)
  const [liveRoadTestResults, setLiveRoadTestResults] = useState<LiveRoadTestResult[]>([])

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

  async function testLiveRoadBrowserAccess() {
    setLiveRoadTesting(true)
    setLiveRoadTestResults([])
    const results: LiveRoadTestResult[] = []

    for (const page of LIVEROAD_COUNCIL_PAGES) {
      const controller = new AbortController()
      const timeout = window.setTimeout(() => controller.abort(), 15000)
      try {
        const response = await fetch(page.url, { method: 'GET', mode: 'cors', credentials: 'omit', cache: 'no-store', signal: controller.signal, headers: { Accept: 'text/html' } })
        const html = await response.text()
        const parsed = new DOMParser().parseFromString(html, 'text/html')
        const pageText = (parsed.body?.innerText || parsed.body?.textContent || '').replace(/\s+/g, ' ').trim()
        const relevantLinks = Array.from(parsed.querySelectorAll('a[href]')).map((anchor) => ({
          text: (anchor.textContent || '').replace(/\s+/g, ' ').trim(),
          href: (anchor as HTMLAnchorElement).href,
        })).filter((link) => /road|work|closure|permit|traffic|map/i.test(link.text + ' ' + link.href)).slice(0, 20)
        const dataHints = [
          ['JSON-LD', parsed.querySelectorAll('script[type="application/ld+json"]').length],
          ['JSON scripts', parsed.querySelectorAll('script[type="application/json"]').length],
          ['GeoJSON references', (html.match(/geojson/gi) || []).length],
          ['Coordinate references', (html.match(/latitude|longitude|coordinates|\blat\b|\blng\b/gi) || []).length],
          ['Permit references', (html.match(/permit|street manager/gi) || []).length],
        ].map(([label, count]) => `${label}: ${count}`)
        const scriptHints = Array.from(parsed.querySelectorAll('script')).map((script) => (script.textContent || '').trim()).filter((script) => /roadwork|closure|permit|street.?manager|geojson|coordinates/i.test(script)).slice(0, 3).map((script) => script.slice(0, 1200))
        const structuredItems = Array.from(parsed.querySelectorAll('script[type="application/ld+json"]')).flatMap((script) => {
          try {
            const data = JSON.parse(script.textContent || 'null') as { '@type'?: string; '@graph'?: Array<Record<string, unknown>>; itemListElement?: Array<{ name?: string; item?: { name?: string } }> }
            const candidates = [data, ...(Array.isArray(data?.['@graph']) ? data['@graph'] : [])]
            return candidates.flatMap((candidate) => {
              if (candidate['@type'] !== 'ItemList' || !Array.isArray(candidate.itemListElement)) return []
              return candidate.itemListElement.flatMap((entry) => {
                const itemName = entry.name || entry.item?.name
                return typeof itemName === 'string' && itemName.trim() ? [itemName.trim()] : []
              })
            })
          } catch { return [] }
        })
        const roadworkEntries: LiveRoadworkEntry[] = structuredItems.map((name) => {
          const normalizedName = name.toLowerCase().replace(/\s+/g, ' ').trim()
          const datePattern = /\b(?:\d{1,2}[\/-]\d{1,2}[\/-]20\d{2}|\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+20\d{2}|20\d{2}-\d{2}-\d{2})\b/i
          const body = parsed.body
          const cardCandidates = Array.from(body?.querySelectorAll('li, article, [class*="card"], [class*="work"], a[href]') ?? [])
          const contextualCandidates: Element[] = []
          for (const element of cardCandidates) {
            let current: Element | null = element
            for (let depth = 0; current && depth < 5 && current !== body; depth += 1, current = current.parentElement) {
              const text = (current.textContent || '').replace(/\s+/g, ' ').trim()
              if (text.toLowerCase().includes(normalizedName) && text.length <= 2400 && datePattern.test(text)) {
                contextualCandidates.push(current)
                break
              }
            }
          }
          const candidates = contextualCandidates.length ? contextualCandidates : Array.from(body?.querySelectorAll('*') ?? []).filter((element) => {
            if (/^(SCRIPT|STYLE|NOSCRIPT|NAV|HEADER|FOOTER)$/i.test(element.tagName)) return false
            const text = (element.textContent || '').replace(/\s+/g, ' ').trim()
            return text.toLowerCase().includes(normalizedName) && text.length >= name.length + 8 && text.length <= 2400
          })
          candidates.sort((a, b) => (a.textContent || '').length - (b.textContent || '').length)
          const selected = candidates[0]
          const detail = (selected?.textContent || name).replace(/\s+/g, ' ').trim().slice(0, 2400)
          const links = Array.from(selected?.querySelectorAll('a[href]') ?? []).map((anchor) => ({
            text: (anchor.textContent || '').replace(/\s+/g, ' ').trim(),
            href: (anchor as HTMLAnchorElement).href,
          })).filter((link) => link.href.startsWith('http')).slice(0, 5)
          const dates = [...new Set(detail.match(/\b(?:\d{1,2}[\/-]\d{1,2}[\/-]20\d{2}|\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+20\d{2}|20\d{2}-\d{2}-\d{2})\b/gi) || [])]
          const impactMatch = detail.match(/\b(high|medium|low)\b/i)
          const impact = impactMatch?.[1] ? impactMatch[1].charAt(0).toUpperCase() + impactMatch[1].slice(1).toLowerCase() : undefined
          const kind: LiveRoadworkEntry['kind'] = /section\s*58/i.test(name + ' ' + detail) ? 'section58' : /utility|works for road|highway improvement|hoarding|scaffolding|street works|road works|carriageway|footway|closure/i.test(name + ' ' + detail) ? 'potentialWorks' : 'other'
          return { name, detail, kind, dates, impact, links }
        })
        results.push({ council: page.council, status: response.ok ? 'success' : 'error', message: response.ok ? 'The browser can read this public page and inspect its visible listing.' : 'The page responded with HTTP ' + response.status + '.', title: parsed.title || '(No page title returned)', contentType: response.headers.get('content-type') || 'Not supplied', textLength: pageText.length, preview: pageText.slice(0, 1000) || 'The response contained no readable page text.', relevantLinks, dataHints, scriptHints, structuredItems, structuredItemCount: structuredItems.length, roadworkEntries })
      } catch (error) {
        const timedOut = error instanceof DOMException && error.name === 'AbortError'
        results.push({ council: page.council, status: 'blocked', message: timedOut ? 'The request timed out. The page may be blocking browser access or responding too slowly.' : 'The browser could not read this page. This is commonly caused by cross-origin (CORS) restrictions, but may also be a network error.' })
      } finally {
        window.clearTimeout(timeout)
      }
      setLiveRoadTestResults([...results])
    }
    setLiveRoadTesting(false)
  }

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

  async function checkInLiveRoad(journey: Journey) {
    const routeText = `${journey.origin}\n${journey.destination}`
    setLiveRoadOpenId((current) => current === journey.id ? null : journey.id)
    try {
      await navigator.clipboard.writeText(routeText)
      setPrivacyMessage('Your start and destination have been copied on separate lines. Open LiveRoad, choose Route, then paste each address into its matching field. The route is not transferred automatically.')
    } catch {
      setPrivacyMessage(`Open LiveRoad and enter these two locations separately: ${journey.origin} → ${journey.destination}`)
    }
  }

  function googleMapsUrl(journey: Journey) {
    const params = new URLSearchParams({ api: '1', origin: journey.origin, destination: journey.destination, travelmode: journey.mode === 'public transport' ? 'transit' : journey.mode === 'cycling' ? 'bicycling' : journey.mode })
    return `https://www.google.com/maps/dir/?${params.toString()}`
  }

  return <section className="journeys-section" id="journeys">
    <div className="journeys-heading"><div><p className="eyebrow">YOUR REGULAR ROUTES</p><h2>Keep an eye on<br />the way ahead.</h2></div><p>Save journeys such as Home to work, school or the shops. Your saved routes stay in this browser; MyCouncil does not create an account or upload them.</p></div>
    <div className="liveroad-test">
      <div>
        <strong>Help us test LiveRoad data access</strong>
        <p>This checks whether your browser can read the public Walsall and Sandwell roadworks pages directly. It does not save or send your journeys.</p>
      </div>
      <button type="button" onClick={() => void testLiveRoadBrowserAccess()} disabled={liveRoadTesting}>{liveRoadTesting ? "Testing council pages…" : "Test LiveRoad data access"}</button>
      {liveRoadTestResults.length > 0 && <div className="liveroad-test-results" aria-live="polite">
        {liveRoadTestResults.map((result) => <article className={"liveroad-test-result liveroad-test-" + result.status} key={result.council}>
          <strong>{result.council}: {result.status === "success" ? "Browser access works" : result.status === "blocked" ? "Browser could not access page" : "Page returned an error"}</strong>
          <p>{result.message}</p>
          {result.title && <p><b>Page:</b> {result.title}</p>}
          {result.contentType && <p><b>Content type:</b> {result.contentType}</p>}
          {typeof result.textLength === "number" && <p><b>Readable text:</b> {result.textLength.toLocaleString()} characters</p>}
          {result.preview && <details><summary>Show returned page text</summary><p className="liveroad-test-preview">{result.preview}</p></details>}
          {result.dataHints && <details><summary>Inspect possible data structures</summary><ul>{result.dataHints.map((hint) => <li key={hint}>{hint}</li>)}</ul>
            {result.relevantLinks && result.relevantLinks.length > 0 && <><b>Relevant page links</b><ul>{result.relevantLinks.map((link) => <li key={link.href}><a href={link.href} target="_blank" rel="noreferrer">{link.text || link.href}</a></li>)}</ul></>}
            {result.roadworkEntries && result.roadworkEntries.length > 0 && <div className="liveroad-structured-list">
              <b>Roadwork records inspected ({result.roadworkEntries.length})</b>
              <p className="liveroad-analysis-summary">{result.roadworkEntries.filter((entry) => entry.kind === 'potentialWorks').length} potential works · {result.roadworkEntries.filter((entry) => entry.kind === 'section58').length} Section 58 restrictions · {result.roadworkEntries.filter((entry) => entry.kind === 'other').length} other or unclear</p>
              <button type="button" onClick={() => { const exportText = result.roadworkEntries!.map((entry) => `[${entry.kind}] ${entry.name}\n${entry.detail}${entry.dates.length ? `\nDates: ${entry.dates.join(', ')}` : ''}${entry.links.length ? `\nLinks: ${entry.links.map((link) => link.href).join(', ')}` : ''}`).join('\n\n'); void navigator.clipboard.writeText(exportText).then(() => setPrivacyMessage(`Copied ${result.roadworkEntries!.length} detailed ${result.council} records.`)).catch(() => setPrivacyMessage('Clipboard access was unavailable. You can still inspect the records below.')) }}>Copy detailed records</button>
              <ol>{result.roadworkEntries.map((entry, index) => <li className={`liveroad-entry liveroad-entry-${entry.kind}`} key={index}>
                <strong>{entry.kind === 'section58' ? 'Section 58 restriction · ' : entry.kind === 'potentialWorks' ? 'Potential works · ' : 'Unclassified · '}{entry.name}</strong>
                <p>{entry.detail}</p>
                {entry.dates.length > 0 && <span><b>Dates found:</b> {entry.dates.join(' → ')}</span>}{entry.impact && <span><b>Impact:</b> {entry.impact}</span>}
                {entry.links.map((link) => <a key={link.href} href={link.href} target="_blank" rel="noreferrer">{link.text || 'Open record'} ↗</a>)}
              </li>)}</ol>
            </div>}
            {result.scriptHints && result.scriptHints.length > 0 && <><b>Matching embedded script snippets</b>{result.scriptHints.map((snippet, index) => <pre className="liveroad-test-preview" key={index}>{snippet}</pre>)}</>}
          </details>}
        </article>)}
      </div>}
      <p className="liveroad-test-note">A successful test means the browser can read the page, not that it contains a complete machine-readable feed. We will inspect the returned content before building route matching.</p>
    </div>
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
          <div className="journey-alerts"><button type="button" onClick={() => void checkInLiveRoad(journey)}>{liveRoadOpenId === journey.id ? "Hide LiveRoad details" : "Check disruption in LiveRoad ↗"}</button><a href={ROADWORKS_URL} target="_blank" rel="noreferrer">Open one.network ↗</a><a href={googleMapsUrl(journey)} target="_blank" rel="noreferrer">View full route in Google Maps ↗</a></div>
          <p className="journey-status"><strong>LiveRoad disruption check:</strong> use LiveRoad's public map to inspect roadworks and closures. MyCouncil copies your start and destination separately so you can enter them in LiveRoad's Route tool. It does not currently transfer or overlay your complete route automatically.</p>
          {liveRoadOpenId === journey.id && <div className="liveroad-panel"><div className="liveroad-heading"><div><strong>LiveRoad public roadworks map</strong><span>Browse the map without creating an account; sign-in is for saved places and commute alerts</span></div><a href="https://liveroad.app/app" target="_blank" rel="noreferrer">Open LiveRoad map ↗</a></div><p>Your start and destination have been copied on separate lines. In LiveRoad, select <strong>Route</strong>, paste the start address into Starting point and the destination into Destination, then choose Get Route. You can also use the map's filters for active or planned works. MyCouncil does not receive LiveRoad data or automatically verify whether a work affects your exact journey.</p></div>}
        </article>)}
        {journeys.length > 0 && <button type="button" className="journey-clear" onClick={clearJourneys}>Clear all saved journeys</button>}
      </div>
    </div>
    {privacyMessage && <p className="journey-feedback" role="status">{privacyMessage}</p>}
    <p className="journey-footnote">MyCouncil does not send your saved journeys to one.network automatically. When you choose to open an external map or geocoder, those providers receive the information you enter or search for. LiveRoad is an external service. MyCouncil does not receive its map data or verify whether a reported work affects your exact route. Address suggestions © OpenStreetMap contributors, via Photon.</p>
  </section>
}

export default SavedJourneys
