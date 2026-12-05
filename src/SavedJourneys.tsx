import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'

type Journey = {
  id: string
  name: string
  origin: string
  destination: string
  mode: 'driving' | 'cycling' | 'walking' | 'public transport'
}

const STORAGE_KEY = 'mycouncil-saved-journeys'
const ROADWORKS_URL = 'https://one.network/'

function SavedJourneys() {
  const [journeys, setJourneys] = useState<Journey[]>([])
  const [loaded, setLoaded] = useState(false)
  const [name, setName] = useState('')
  const [origin, setOrigin] = useState('')
  const [destination, setDestination] = useState('')
  const [mode, setMode] = useState<Journey['mode']>('driving')
  const [privacyMessage, setPrivacyMessage] = useState('')

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) setJourneys(JSON.parse(saved) as Journey[])
    } catch {
      setJourneys([])
    }
    setLoaded(true)
  }, [])

  useEffect(() => {
    if (!loaded) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(journeys))
    } catch {
      setPrivacyMessage('Browser storage is unavailable. Your journeys may not be saved after you close this page.')
    }
  }, [journeys, loaded])

  function addJourney(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `journey-${Date.now()}`
    setJourneys((current) => [...current, { id, name: name.trim() || `${origin.trim()} to ${destination.trim()}`, origin: origin.trim(), destination: destination.trim(), mode }])
    setName('')
    setOrigin('')
    setDestination('')
    setPrivacyMessage('Journey saved on this device.')
  }

  function removeJourney(id: string) {
    setJourneys((current) => current.filter((journey) => journey.id !== id))
  }

  function clearJourneys() {
    setJourneys([])
    try { localStorage.removeItem(STORAGE_KEY) } catch { /* storage is optional */ }
    setPrivacyMessage('All saved journeys have been cleared from this browser.')
  }

  return (
    <section className="journeys-section" id="journeys">
      <div className="journeys-heading">
        <div><p className="eyebrow">YOUR REGULAR ROUTES</p><h2>Keep an eye on<br />the way ahead.</h2></div>
        <p>Save journeys such as Home to work, school or the shops. Your addresses stay in this browser; MyCouncil does not create an account or upload your routes.</p>
      </div>
      <div className="journeys-layout">
        <form className="journey-form" onSubmit={addJourney}>
          <h3>Add a regular journey</h3>
          <label className="journey-field">Journey name <span>Optional</span><input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Home to work" /></label>
          <label className="journey-field">Starting address<input value={origin} onChange={(event) => setOrigin(event.target.value)} placeholder="Enter a full address or postcode" required autoComplete="street-address" /></label>
          <label className="journey-field">Destination address<input value={destination} onChange={(event) => setDestination(event.target.value)} placeholder="Enter a full address or postcode" required /></label>
          <label className="journey-field">Travel mode<select value={mode} onChange={(event) => setMode(event.target.value as Journey['mode'])}><option value="driving">Driving</option><option value="cycling">Cycling</option><option value="walking">Walking</option><option value="public transport">Public transport</option></select></label>
          <button className="journey-submit" type="submit">Save this journey</button>
          <p className="journey-privacy">Saved locally in this browser only. Avoid using a shared device if you do not want other people using it to see these addresses.</p>
        </form>
        <div className="journey-list">
          <div className="journey-list-heading"><h3>Your saved journeys</h3><span>{journeys.length} saved</span></div>
          {journeys.length === 0 ? <div className="journey-empty">No journeys saved yet. Add the routes you make regularly.</div> : journeys.map((journey) => (
            <article className="journey-card" key={journey.id}>
              <div className="journey-card-top"><strong>{journey.name}</strong><button type="button" className="journey-remove" onClick={() => removeJourney(journey.id)}>Remove</button></div>
              <div className="journey-stops"><span><i />{journey.origin}</span><span><i />{journey.destination}</span></div>
              <span className="journey-mode">{journey.mode}</span>
              <div className="journey-alerts">
                <a href={ROADWORKS_URL} target="_blank" rel="noreferrer">Check roadworks on one.network ↗</a>
                <span>Set up route or area email alerts there</span>
              </div>
              <p className="journey-status"><strong>In-app alerts:</strong> automatic roadworks matching is not connected yet. This saved route is ready for that next stage; for now, use the live map and its alert tools.</p>
            </article>
          ))}
          {journeys.length > 0 && <button type="button" className="journey-clear" onClick={clearJourneys}>Clear all saved journeys</button>}
        </div>
      </div>
      {privacyMessage && <p className="journey-feedback" role="status">{privacyMessage}</p>}
      <p className="journey-footnote">Roadworks checks open one.network, an external service. If you create alerts there, that service may receive the route or area details you provide. MyCouncil does not send your saved addresses to it automatically. In-app alerts will need a reliable roadworks data source before they can be switched on.</p>
    </section>
  )
}

export default SavedJourneys
