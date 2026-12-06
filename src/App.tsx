import { useEffect, useMemo, useState } from 'react'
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
}
type CouncilPack = {
  binCollection?: { binTypes?: string[]; lookup?: { type: 'external' | 'manual'; url?: string; label?: string; instructions?: string } }
  council: { id: string; name: string; officialWebsite: string }
  defaultReportHub: string
  services: Service[]
}
type Draft = { location: string; description: string; when: string; extra: string }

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

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/councils/walsall.json?v=20261205-3`)
      .then((response) => {
        if (!response.ok) throw new Error('Could not load the Walsall service directory.')
        return response.json() as Promise<CouncilPack>
      })
      .then(setPack)
      .catch((error: Error) => setLoadError(error.message))
  }, [])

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
    if (!pack) return []
    const term = query.trim().toLowerCase()
    return pack.services.filter((service) => {
      const categoryMatch = category === 'all' || service.category === category
      const searchable = [service.title, service.serviceLabel, ...service.aliases].join(' ').toLowerCase()
      return categoryMatch && (!term || searchable.includes(term))
    })
  }, [pack, query, category])

  const reportText = selected
    ? [
        `Issue: ${selected.title}`,
        `Location: ${draft.location || 'Please add the location'}`,
        `When noticed: ${draft.when || 'Not specified'}`,
        '',
        'Description:',
        draft.description || 'Please add a description.',
        draft.extra ? `\nAdditional details:\n${draft.extra}` : '',
      ].filter(Boolean).join('\n')
    : ''

  const canPrepareReport = Boolean(selected && (selected.route.emailTo || selected.route.type === "direct_form"))

  const officialRouteUrl = selected
    ? selected.route.emailTo
      ? `mailto:${selected.route.emailTo}?subject=${encodeURIComponent(`MyCouncil report: ${selected.title}`)}&body=${encodeURIComponent(reportText)}`
      : selected.route.url
    : '#'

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
        <span className="council-chip">Pilot area · Walsall</span>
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

        <section className="service-section" id="services">
          <div className="section-heading">
            <div><p className="eyebrow">START HERE</p><h2>What do you need help with?</h2></div>
            <p className="section-aside">Search in your own words, or browse the common issues below.</p>
          </div>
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
          {!pack && !loadError && <p className="loading">Loading Walsall services…</p>}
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
        </section>

        <BinReminders config={pack?.binCollection} />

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

      <footer><a className="brand footer-brand" href="#home"><span className="brand-mark">m</span><span>MyCouncil</span></a><span>Independent helper · Walsall pilot</span><div className="footer-links"><a href="https://github.com/kieyard/MyCouncil/issues/new?template=bug_report.yml" target="_blank" rel="noreferrer">Report a bug ↗</a><a href="https://go.walsall.gov.uk/" target="_blank" rel="noreferrer">Walsall Council website ↗</a></div></footer>

      {selected && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null) }}>
          <section className="report-panel" role="dialog" aria-modal="true" aria-labelledby="report-title">
            <div className="panel-top"><button className="back-button" onClick={() => setSelected(null)}>← Back to services</button><button className="close-button" onClick={() => setSelected(null)} aria-label="Close">×</button></div>
            <p className="eyebrow">REPORT PREPARATION · {selected.serviceLabel.toUpperCase()}</p>
            <h2 id="report-title">{selected.title}</h2>
            <p className="guidance">{selected.guidance}</p>
            <div className="official-route"><div><span className="route-label">OFFICIAL COUNCIL ROUTE</span><strong>{selected.route.emailTo ? "Email the council team" : selected.route.type === "direct_form" ? "Direct official reporting form" : selected.route.type === "official_guidance" ? "Official guidance and contact" : "Official service information"}</strong>{selected.route.emailTo && <span className="route-email">{selected.route.emailTo}</span>}</div><a href={officialRouteUrl} target={selected.route.emailTo ? undefined : "_blank"} rel="noreferrer">{selected.route.actionLabel ?? "Open official service"} ↗</a>{selected.route.emailTo && <a className="route-secondary" href={selected.route.url} target="_blank" rel="noreferrer">View council guidance ↗</a>}{selected.route.additionalRoutes?.map((route) => <a className="route-secondary" key={route.url} href={route.url} target={route.url.startsWith("tel:") ? undefined : "_blank"} rel="noreferrer">{route.label} ↗</a>)}</div>
            {canPrepareReport ? <>
              <div className="form-heading"><h3>Prepare your report</h3><span>Saved on this device</span></div>
              <label className="field-label">Where is the issue? <span>Required</span><input value={draft.location} onChange={(e) => updateDraft('location', e.target.value)} placeholder="Street, nearby landmark or postcode" /></label>
              <label className="field-label">When did you notice it?<input value={draft.when} onChange={(e) => updateDraft('when', e.target.value)} placeholder="e.g. This morning, or 12 June" /></label>
              <label className="field-label">Describe what happened <span>Required</span><textarea value={draft.description} onChange={(e) => updateDraft('description', e.target.value)} rows={4} placeholder="Explain what you saw, where it is, and why it needs attention…" /></label>
              <label className="field-label">Anything else the council should know?<textarea value={draft.extra} onChange={(e) => updateDraft('extra', e.target.value)} rows={3} placeholder="Optional details, hazards, access issues…" /></label>
              <div className="report-preview"><div className="preview-head"><strong>Your report summary</strong><span>Preview</span></div><pre>{reportText}</pre><button className="copy-button" onClick={copyReport}>{copied ? 'Copied to clipboard ✓' : 'Copy report text'}</button></div>
              <p className="privacy-note">Your draft is stored only in this browser on this device. MyCouncil does not submit reports or send your information to the council. Review the details and use the official council service to complete your report.</p>
              <a className="primary-button" href={officialRouteUrl} target={selected.route.emailTo ? undefined : "_blank"} rel="noreferrer">{selected.route.actionLabel ?? "Continue to official council service"} <span>↗</span></a>
              <button className="delete-draft" onClick={() => { setDraft(emptyDraft); try { localStorage.removeItem(`mycouncil-draft-${selected.id}`) } catch { /* no-op */ } }}>Clear this saved draft</button>
            </> : <div className="contact-only-note"><p><strong>No report form is provided here.</strong></p><p>Use the official contact or guidance links above to report this issue directly. MyCouncil has not asked you to enter details that cannot be handed on.</p></div>}
          </section>
        </div>
      )}
    </div>
  )
}

export default App