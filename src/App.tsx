import { FormEvent, useEffect, useMemo, useState } from 'react'
import BinReminders from './BinReminders'
import SavedJourneys from './SavedJourneys'
import LocalDataControls from './LocalDataControls'

type Service = {
  id: string
  title: string
  category: string
  aliases: string[]
  serviceLabel: string
  route: { type: string; url: string; actionLabel?: string; emailTo?: string; additionalRoutes?: { label: string; url: string }[] }
  guidance: string
  requiredInformation: string[]
  sourceUrls: string[]
  status: string
  confidence: string
  responsibility?: { authorityType: string; authorityName: string; status: 'verified' | 'conditional' | 'unknown'; notes: string; sourceUrls: string[] }
}
type CouncilPack = {
  binCollection?: { binTypes?: string[]; lookup?: { type: 'external' | 'manual'; url?: string; label?: string; instructions?: string } }
  council: { id: string; name: string; officialWebsite: string }
  defaultReportHub: string
  services: Service[]
}
type Draft = { location: string; description: string; when: string; extra: string }
type AreaStatus = 'walsall' | 'sandwell' | 'wolverhampton' | 'dudley' | 'cannock-chase' | 'south-staffordshire' | 'stafford' | 'lichfield' | 'other' | 'unknown'
type PostcodeArea = {
  postcode: string
  latitude: number | null
  longitude: number | null
  country: string
  district: string | null
  districtCode: string | null
  county: string | null
  countyCode: string | null
  ward: string | null
  parish: string | null
  structure: 'single-tier' | 'two-tier' | 'unknown'
}

const emptyDraft: Draft = { location: '', description: '', when: '', extra: '' }
const categories: Record<string, string> = {
  animals: 'Animals',
  trees_and_parks: 'Parks & trees',
  waste_and_cleanliness: 'Waste & cleanliness',
  roads_and_pavements: 'Roads & pavements',
  bins_and_waste: 'Bins & waste',
  travel_and_roadworks: 'Travel & roadworks',
}

function App() {
  const [pack, setPack] = useState<CouncilPack | null>(null)
  const [loadError, setLoadError] = useState('')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [selected, setSelected] = useState<Service | null>(null)
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [copied, setCopied] = useState(false)
  const [postcode, setPostcode] = useState('')
  const [activeCouncilId, setActiveCouncilId] = useState<'walsall' | 'sandwell' | 'wolverhampton' | 'dudley' | 'cannock-chase' | 'south-staffordshire' | 'stafford' | 'lichfield' | null>(() => {
    try {
      const saved = localStorage.getItem('mycouncil-selected-council')
      if (saved === 'sandwell' || saved === 'walsall' || saved === 'wolverhampton' || saved === 'dudley' || saved === 'south-staffordshire' || saved === 'stafford' || saved === 'lichfield') return saved
      if (saved === 'none') return null
    } catch { /* local storage may be unavailable */ }
    return 'walsall'
  })
  const [areaStatus, setAreaStatus] = useState<AreaStatus>(() => activeCouncilId ?? 'unknown')
  const [detectedCouncil, setDetectedCouncil] = useState('')
  const [areaMessage, setAreaMessage] = useState('Walsall is the current pilot area. Check a postcode to see whether this directory covers your address.')
  const [lookingUp, setLookingUp] = useState(false)
  const [locating, setLocating] = useState(false)
  const [postcodeArea, setPostcodeArea] = useState<PostcodeArea | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem('mycouncil-selected-council', activeCouncilId ?? 'none')
    } catch {
      // The council choice remains available for this session if storage is disabled.
    }
  }, [activeCouncilId])

  useEffect(() => {
    if (!activeCouncilId) {
      setPack(null)
      setLoadError('')
      return
    }
    setPack(null)
    setLoadError('')
    fetch(`${import.meta.env.BASE_URL}data/councils/${activeCouncilId}.json?v=20261210-1`)
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load the ${activeCouncilId} service directory.`)
        return response.json() as Promise<CouncilPack>
      })
      .then(setPack)
      .catch((error: Error) => setLoadError(error.message))
  }, [activeCouncilId])

  useEffect(() => {
    if (!selected) return
    const key = `mycouncil-draft-${selected.id}`
    try {
      const saved = localStorage.getItem(key)
      setDraft(saved ? { ...emptyDraft, ...JSON.parse(saved) as Draft } : emptyDraft)
    } catch {
      setDraft(emptyDraft)
    }
    setCopied(false)
  }, [selected])

  useEffect(() => {
    if (!selected) return
    try {
      localStorage.setItem(`mycouncil-draft-${selected.id}`, JSON.stringify(draft))
      window.dispatchEvent(new Event('mycouncil-storage-change'))
    } catch {
      // Storage is optional; the report can still be prepared in this session.
    }
  }, [draft, selected])

  const filtered = useMemo(() => {
    if (!pack || !activeCouncilId) return []
    const term = query.trim().toLowerCase()
    return pack.services.filter((service) => {
      const categoryMatch = category === 'all' || service.category === category
      const searchable = [service.title, service.serviceLabel, ...service.aliases].join(' ').toLowerCase()
      return categoryMatch && (!term || searchable.includes(term))
    })
  }, [pack, query, category, activeCouncilId])

  const reportText = selected
    ? [
        `Issue: ${selected.title}`,
        `Location: ${draft.location || 'Please add the location'}`,
        `When noticed: ${draft.when || 'Not specified'}`,
        '',
        'Description:',
        draft.description || 'Please add a description.',
        draft.extra ? `\
Additional details:\
${draft.extra}` : '',
      ].filter(Boolean).join('\
')
    : ''

  const canPrepareReport = Boolean(selected && (selected.route.emailTo || selected.route.type === 'direct_form'))

  const officialRouteUrl = selected
    ? selected.route.emailTo
      ? `mailto:${selected.route.emailTo}?subject=${encodeURIComponent(`MyCouncil report: ${selected.title}`)}&body=${encodeURIComponent(reportText)}`
      : selected.route.url
    : '#'

  async function lookupPostcodeValue(value: string) {
    const cleaned = value.trim().toUpperCase().replace(/\\s+/g, '')
    if (!cleaned) {
      setAreaMessage('Enter a UK postcode to check the relevant council area.')
      return
    }
    setLookingUp(true)
    setAreaMessage('Checking the postcode…')
    setDetectedCouncil('')
    try {
      const response = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(cleaned)}`)
      const data = await response.json() as {
        status: number
        error?: string
        result?: {
          postcode?: string; latitude?: number; longitude?: number; country?: string; admin_district?: string | null; admin_county?: string | null
          admin_ward?: string | null; parish?: string | null
          codes?: { admin_district?: string | null; admin_county?: string | null }
        }
      }
      if (!response.ok || data.status !== 200 || !data.result?.admin_district) {
        throw new Error(data.error || 'That postcode could not be found. Check it and try again.')
      }
      const result = data.result
      const district = result.admin_district ?? null
      const countyRaw = result.admin_county ?? null
      const countyCode = result.codes?.admin_county ?? null
      const county = countyRaw && !countyRaw.toLowerCase().includes('pseudo') && countyCode !== 'E99999999' ? countyRaw : null
      const districtCode = result.codes?.admin_district ?? null
      const isEnglandTwoTier = Boolean(result.country === 'England' && county && districtCode?.startsWith('E07'))
      const area: PostcodeArea = {
        postcode: result.postcode ?? cleaned,
        latitude: typeof result.latitude === 'number' ? result.latitude : null,
        longitude: typeof result.longitude === 'number' ? result.longitude : null,
        country: result.country ?? 'Unknown',
        district,
        districtCode,
        county,
        countyCode,
        ward: result.admin_ward ?? null,
        parish: result.parish && !result.parish.toLowerCase().includes('unparished area') ? result.parish : null,
        structure: isEnglandTwoTier ? 'two-tier' : districtCode && (districtCode.startsWith('E06') || districtCode.startsWith('E08') || districtCode.startsWith('E09') || districtCode.startsWith('W06') || districtCode.startsWith('S12') || districtCode.startsWith('N09')) ? 'single-tier' : 'unknown',
      }
      setPostcodeArea(area)
      const council = district ?? county ?? 'Local authority not identified'
      setDetectedCouncil(council)
      if (districtCode === 'E08000030') {
        setAreaStatus('walsall')
        setActiveCouncilId('walsall')
        setAreaMessage(`This postcode is in ${council}. The Walsall service directory is available for this area.`)
      } else if (districtCode === 'E08000028') {
        setAreaStatus('sandwell')
        setActiveCouncilId('sandwell')
        setAreaMessage(`This postcode is in ${council}. The Sandwell service directory is available for this area.`)
      } else if (districtCode === 'E08000027') {
        setAreaStatus('dudley')
        setActiveCouncilId('dudley')
        setAreaMessage(`This postcode is in ${council}. The Dudley service directory is available for this area.`)
      } else if (districtCode === 'E07000196') {
        setAreaStatus('south-staffordshire')
        setActiveCouncilId('south-staffordshire')
        setAreaMessage(`This postcode is in ${council}. The South Staffordshire service directory is available for this area.`)
      } else if (districtCode === 'E07000192') {
        setAreaStatus('cannock-chase')
        setActiveCouncilId('cannock-chase')
        setAreaMessage(`This postcode is in ${council}. The Cannock Chase service directory is available for this area.`)
      } else if (districtCode === 'E07000197') {
        setAreaStatus('stafford')
        setActiveCouncilId('stafford')
        setAreaMessage(`This postcode is in ${council}. The Stafford Borough service directory is available for this area.`)
      } else if (districtCode === 'E07000194') {
        setAreaStatus('lichfield')
        setActiveCouncilId('lichfield')
        setAreaMessage(`This postcode is in ${council}. The Lichfield District service directory is available for this area.`)
      } else if (districtCode === 'E08000031') {
        setAreaStatus('wolverhampton')
        setActiveCouncilId('wolverhampton')
        setAreaMessage(`This postcode is in ${council}. The City of Wolverhampton service directory is available for this area.`)
      } else {
        setAreaStatus('other')
        setActiveCouncilId(null)
        setSelected(null)
        setAreaMessage(`This postcode is in ${council}. MyCouncil does not have a verified service directory for this council yet.`)
      }
    } catch (error) {
      setPostcodeArea(null)
      setAreaStatus('unknown')
      setActiveCouncilId(null)
      setAreaMessage(error instanceof Error ? error.message : 'Postcode lookup failed. Please check the postcode and try again.')
    } finally {
      setLookingUp(false)
    }
  }

  async function lookupPostcode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await lookupPostcodeValue(postcode)
  }

  async function useMyLocation() {
    if (!navigator.geolocation) {
      setAreaMessage('Location is not available in this browser. You can enter a postcode instead.')
      return
    }
    setLocating(true)
    setAreaMessage('Waiting for your browser location permission…')
    navigator.geolocation.getCurrentPosition(async (position) => {
      try {
        const response = await fetch(`https://api.postcodes.io/postcodes?lon=${position.coords.longitude}&lat=${position.coords.latitude}`)
        const data = await response.json() as {
          status: number
          error?: string
          result?: { postcode?: string }[]
        }
        const nearestPostcode = data.result?.[0]?.postcode
        if (!response.ok || data.status !== 200 || !nearestPostcode) {
          throw new Error(data.error || 'We could not find a nearby postcode. Please enter one instead.')
        }
        setPostcode(nearestPostcode)
        await lookupPostcodeValue(nearestPostcode)
      } catch (error) {
        setAreaMessage(error instanceof Error ? error.message : 'Location lookup failed. Please enter a postcode instead.')
      } finally {
        setLocating(false)
      }
    }, (error) => {
      setLocating(false)
      setAreaMessage(error.code === error.PERMISSION_DENIED
        ? 'Location permission was declined. You can still enter a postcode to find your council.'
        : 'We could not get your location. Check your device settings or enter a postcode instead.')
    }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 })
  }


  async function copyReport() {
    try {
      await navigator.clipboard.writeText(reportText)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      setCopied(false)
      window.prompt('Copy your report text:', reportText)
    }
  }

  function updateDraft(field: keyof Draft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }))
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#home" onClick={() => setSelected(null)} aria-label="MyCouncil home">
          <span className="brand-mark">m</span><span>MyCouncil</span>
        </a>
        <span className="council-chip">{activeCouncilId ? `Service area · ${activeCouncilId === 'walsall' ? 'Walsall' : activeCouncilId === 'sandwell' ? 'Sandwell' : activeCouncilId === 'dudley' ? 'Dudley' : activeCouncilId === 'cannock-chase' ? 'Cannock Chase' : activeCouncilId === 'south-staffordshire' ? 'South Staffordshire' : activeCouncilId === 'stafford' ? 'Stafford Borough' : activeCouncilId === 'lichfield' ? 'Lichfield' : 'Wolverhampton'}` : detectedCouncil ? `Detected · ${detectedCouncil}` : 'Council area not confirmed'}</span>
      </header>

      <main id="home">
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow">YOUR PLACE. YOUR COUNCIL.</p>
            <h1>Let’s get the<br /><em>right thing</em> sorted.</h1>
            <p className="hero-intro">Find the right council service, understand what to include, and get your report ready — without the runaround.</p>
            <a className="text-link hero-link" href="#services">Find a service <span aria-hidden="true">↓</span></a>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="sun"></div><div className="hill hill-back"></div><div className="hill hill-front"></div>
            <div className="house"><div className="roof"></div><div className="house-body"><div className="window"></div><div className="door"></div></div></div>
            <div className="tree tree-one"><i></i></div><div className="tree tree-two"><i></i></div>
            <div className="path"></div>
          </div>
          <div className="hero-note"><span className="note-dot"></span> Clear steps. Local information. Your report stays with you.</div>
        </section>

        <section className="area-section" aria-labelledby="area-title">
          <div className="area-copy">
            <p className="eyebrow">FIND YOUR COUNCIL</p>
            <h2 id="area-title">Which council covers your postcode?</h2>
            <p>Use your device location or enter a UK postcode to identify the local authority.</p>
          </div>
          <form className="area-lookup" onSubmit={lookupPostcode}>
            <label htmlFor="council-postcode">UK postcode</label>
            <div className="area-input-row">
              <input id="council-postcode" value={postcode} onChange={(event) => setPostcode(event.target.value)} placeholder="e.g. WS1 1TP" autoComplete="postal-code" />
              <button type="submit" disabled={lookingUp || locating}>{lookingUp ? 'Checking…' : 'Find my council'}</button>
            </div>
            <button className="area-location-button" type="button" onClick={useMyLocation} disabled={lookingUp || locating}>
              {locating ? 'Finding your location…' : '◎ Use my location'}
            </button>
            <p className={areaStatus === 'other' ? 'area-status area-status-warning' : 'area-status'} role="status" aria-live="polite">{areaMessage}</p>
            {postcodeArea && <div className="authority-summary" aria-label="Local authority details">
              <strong>Authorities identified</strong>
              <div className="authority-row"><span>{postcodeArea.structure === 'two-tier' ? 'District / borough council' : 'Local authority'}</span><b>{postcodeArea.district ?? 'Not identified'}</b></div>
              {postcodeArea.county && <div className="authority-row"><span>County council</span><b>{postcodeArea.county}</b></div>}
              {postcodeArea.ward && <div className="authority-row"><span>Ward</span><b>{postcodeArea.ward}</b></div>}
              {postcodeArea.parish && <div className="authority-row"><span>Parish / town council area</span><b>{postcodeArea.parish}</b></div>}
              <p>{postcodeArea.structure === 'two-tier' ? 'This is a two-tier area. District and county councils share responsibilities; the correct organisation depends on the service.' : postcodeArea.structure === 'single-tier' ? 'This appears to be a single-tier local authority area. Some services may still be provided by regional or joint authorities.' : 'The postcode service returned partial authority information. Check the council website before reporting.'}</p>
            </div>}
            <p className="area-privacy">Location is optional. If you allow it, your browser coordinates are used to find a nearby postcode through Postcodes.io; the coordinates are not saved by MyCouncil. You can also enter a postcode instead. Your council choice is saved in this browser so it is remembered next time.</p>
          </form>
        </section>

        {postcodeArea && postcodeArea.latitude !== null && postcodeArea.longitude !== null && (
          <section className="roadworks-map-section" aria-labelledby="roadworks-map-title">
            <div className="section-heading">
              <div><p className="eyebrow">LOCAL ROAD CONDITIONS</p><h2 id="roadworks-map-title">Roadworks near {postcodeArea.postcode}</h2></div>
              <p className="section-aside">LiveRoad's public map, centred on your postcode area.</p>
            </div>
            <div style={{ width: '100%', overflow: 'hidden', borderRadius: '18px', border: '1px solid #e5e7eb', background: '#f3f4f6' }}>
              <iframe
                src={`https://liveroad.app/embed?lat=${postcodeArea.latitude}&lng=${postcodeArea.longitude}&radius=5`}
                title={`Live roadworks map near ${postcodeArea.postcode}`}
                width="100%"
                height="500"
                style={{ display: 'block', width: '100%', border: 0 }}
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
            <p className="area-privacy">The map is provided by LiveRoad. Your postcode-derived map coordinates are sent to LiveRoad when the map loads. This displays nearby map information only; it does not check whether a saved journey is affected or provide MyCouncil with roadworks records.</p>
            <p><a className="text-link" href={`https://liveroad.app/app?lat=${postcodeArea.latitude}&lng=${postcodeArea.longitude}`} target="_blank" rel="noreferrer">Open the full LiveRoad map ↗</a></p>
          </section>
        )}

        <section className="service-section" id="services">
          <div className="section-heading">
            <div><p className="eyebrow">START HERE</p><h2>What do you need help with?</h2></div>
            <p className="section-aside">Search in your own words, or browse the common issues below.</p>
          </div>
          {activeCouncilId ? <>
            <label className="search-box">
              <span className="search-icon" aria-hidden="true">⌕</span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try “pothole”, “missed bin” or “stray dog”" aria-label="Search council services" />
              {query && <button className="clear-search" onClick={() => setQuery('')} aria-label="Clear search">×</button>}
            </label>
            <div className="filters" aria-label="Filter by category">
              <button className={category === 'all' ? 'filter active' : 'filter'} onClick={() => setCategory('all')}>All services</button>
              {Object.entries(categories).map(([id, label]) => <button key={id} className={category === id ? 'filter active' : 'filter'} onClick={() => setCategory(id)}>{label}</button>)}
            </div>
            {loadError && <p className="error-message">{loadError} Please refresh the page to try again.</p>}
            {!pack && !loadError && <p className="loading">Loading council services…</p>}
            {pack && filtered.length === 0 && <div className="empty-state"><strong>No exact match yet.</strong><span>Try a shorter search, or choose “All services”.</span></div>}
            {pack && filtered.length > 0 && (
              <div className="service-grid">
                {filtered.map((service, index) => (
                  <button className="service-card" key={service.id} onClick={() => setSelected(service)}>
                    <span className="card-number">{String(index + 1).padStart(2, '0')}</span>
                    <span className="card-category">{categories[service.category] ?? service.serviceLabel}</span>
                    <strong>{service.title}</strong>
                    <span className="card-action">Prepare a report <span aria-hidden="true">↗</span></span>
                  </button>
                ))}
              </div>
            )}
          </> : <div className="area-not-supported"><strong>{areaStatus === 'other' ? `We haven't added ${detectedCouncil} yet.` : 'Council lookup has not confirmed your area.'}</strong><p>{areaStatus === 'other' ? 'To avoid sending you to the wrong council, council-specific services and bin information are hidden. You can still use the general journey tools while we build support for more councils.' : 'Check the postcode and try again to identify the council covering your area.'}</p></div>}
        </section>

        {activeCouncilId && pack?.binCollection && <BinReminders config={pack.binCollection} councilId={activeCouncilId} />}

        <SavedJourneys />

        <LocalDataControls />

        <section className="how-section">
          <p className="eyebrow">A LITTLE LESS HASSLE</p>
          <h2>From problem to<br />prepared report.</h2>
          <div className="steps">
            <div><span>01</span><strong>Find the right route</strong><p>Search by the issue you’re seeing, not council department names.</p></div>
            <div><span>02</span><strong>Add the useful details</strong><p>Build a clear summary with the location and information the council may need.</p></div>
            <div><span>03</span><strong>Choose what happens next</strong><p>Copy your report and continue to the official council service to submit it.</p></div>
          </div>
        </section>
      </main>

      <footer><a className="brand footer-brand" href="#home"><span className="brand-mark">m</span><span>MyCouncil</span></a><span>Independent council services helper</span><div className="footer-links"><a href="https://github.com/kieyard/MyCouncil/issues/new?template=bug_report.yml" target="_blank" rel="noreferrer">Report a bug ↗</a>{pack && <a href={pack.council.officialWebsite} target="_blank" rel="noreferrer">{pack.council.name} website ↗</a>}</div></footer>

      {selected && activeCouncilId && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null) }}>
          <section className="report-panel" role="dialog" aria-modal="true" aria-labelledby="report-title">
            <div className="panel-top"><button className="back-button" onClick={() => setSelected(null)}>← Back to services</button><button className="close-button" onClick={() => setSelected(null)} aria-label="Close">×</button></div>
            <p className="eyebrow">REPORT PREPARATION · {selected.serviceLabel.toUpperCase()}</p>
            <h2 id="report-title">{selected.title}</h2>
            <p className="guidance">{selected.guidance}</p>
            {selected.responsibility && <section className={`responsibility-panel responsibility-${selected.responsibility.status}`} aria-label="Who is responsible for this service?"><div className="responsibility-heading"><span>WHO HANDLES THIS?</span><strong>{selected.responsibility.authorityName}</strong></div><p>{selected.responsibility.notes}</p><span className="responsibility-status">{selected.responsibility.status === 'verified' ? 'Responsibility checked against official guidance' : selected.responsibility.status === 'conditional' ? 'Depends on location, asset ownership or land management' : 'Responsibility not yet confirmed'}</span></section>}
            <div className="official-route"><div><span className="route-label">OFFICIAL COUNCIL ROUTE</span><strong>{selected.route.emailTo ? 'Email the council team' : selected.route.type === 'direct_form' ? 'Direct official reporting form' : selected.route.type === 'official_guidance' ? 'Official guidance and contact' : selected.route.type === 'phone' ? 'Call the council service' : 'Official service information'}</strong>{selected.route.emailTo && <span className="route-email">{selected.route.emailTo}</span>}</div><a href={officialRouteUrl} target={selected.route.emailTo || selected.route.type === 'phone' ? undefined : '_blank'} rel="noreferrer">{selected.route.actionLabel ?? 'Open official service'} ↗</a>{selected.route.emailTo && <a className="route-secondary" href={selected.route.url} target="_blank" rel="noreferrer">View council guidance ↗</a>}{selected.route.additionalRoutes?.map((route) => <a className="route-secondary" key={route.url} href={route.url} target={route.url.startsWith('tel:') ? undefined : '_blank'} rel="noreferrer">{route.label} ↗</a>)}</div>
            {canPrepareReport ? <>
              <div className="form-heading"><h3>Prepare your report</h3><span>Saved on this device</span></div>
              <label className="field-label">Where is the issue? <span>Required</span><input value={draft.location} onChange={(e) => updateDraft('location', e.target.value)} placeholder="Street, nearby landmark or postcode" /></label>
              <label className="field-label">When did you notice it?<input value={draft.when} onChange={(e) => updateDraft('when', e.target.value)} placeholder="e.g. This morning, or 12 June" /></label>
              <label className="field-label">Describe what happened <span>Required</span><textarea value={draft.description} onChange={(e) => updateDraft('description', e.target.value)} rows={4} placeholder="Explain what you saw, where it is, and why it needs attention…" /></label>
              <label className="field-label">Anything else the council should know?<textarea value={draft.extra} onChange={(e) => updateDraft('extra', e.target.value)} rows={3} placeholder="Optional details, hazards, access issues…" /></label>
              <div className="report-preview"><div className="preview-head"><strong>Your report summary</strong><span>Preview</span></div><pre>{reportText}</pre><button className="copy-button" onClick={copyReport}>{copied ? 'Copied to clipboard ✓' : 'Copy report text'}</button></div>
              <p className="privacy-note">Your draft is stored only in this browser on this device. MyCouncil does not submit reports or send your information to the council. Review the details and use the official council service to complete your report.</p>
              <a className="primary-button" href={officialRouteUrl} target={selected.route.emailTo ? undefined : '_blank'} rel="noreferrer">{selected.route.actionLabel ?? 'Continue to official council service'} <span>↗</span></a>
              <button className="delete-draft" onClick={() => { setDraft(emptyDraft); try { localStorage.removeItem(`mycouncil-draft-${selected.id}`) } catch { /* no-op */ } }}>Clear this saved draft</button>
            </> : <div className="contact-only-note"><p><strong>No report form is provided here.</strong></p><p>Use the official contact or guidance links above to report this issue directly. MyCouncil has not asked you to enter details that cannot be handed on.</p></div>}
          </section>
        </div>
      )}
    </div>
  )
}

export default App
