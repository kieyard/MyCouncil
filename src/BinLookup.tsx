import { useState } from 'react'
import type { FormEvent } from 'react'
import { findCollections, findProperties, schedulesFromCollections, type FetchedSchedule, type Property } from './binLookup'

export type SavedAddress = { postcode: string; uprn: string; address: string; fetchedAt: string }

export async function fetchSchedules(postcode: string, uprn: string): Promise<FetchedSchedule[]> {
  return schedulesFromCollections(await findCollections(postcode, uprn))
}

type Props = {
  councilName: string
  saved: SavedAddress | null
  onFound: (address: SavedAddress, schedules: FetchedSchedule[]) => void
}

/** Postcode → address → bin days, straight from the council's own lookup. */
export default function BinLookup({ councilName, saved, onFound }: Props) {
  const [postcode, setPostcode] = useState(saved?.postcode ?? '')
  const [properties, setProperties] = useState<Property[] | null>(null)
  const [uprn, setUprn] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function searchAddresses(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!postcode.trim()) return
    setBusy(true)
    setMessage('')
    setProperties(null)
    try {
      const found = await findProperties(postcode)
      setProperties(found)
      setUprn(found.length === 1 ? found[0].uprn : '')
      if (!found.length) setMessage(`${councilName} has no addresses for that postcode. Check it, or add your dates by hand below.`)
    } catch {
      setMessage(`${councilName}'s bin lookup isn't answering right now. Try again later, or add your dates by hand below.`)
    } finally {
      setBusy(false)
    }
  }

  async function getBinDays() {
    const property = properties?.find((item) => item.uprn === uprn)
    if (!property) return
    setBusy(true)
    setMessage('')
    try {
      const schedules = await fetchSchedules(postcode, property.uprn)
      if (!schedules.length) {
        setMessage(`${councilName} has no collections listed for that address. Add your dates by hand below.`)
        return
      }
      onFound({ postcode: postcode.trim().toUpperCase(), uprn: property.uprn, address: property.address, fetchedAt: new Date().toISOString() }, schedules)
      setProperties(null)
    } catch {
      setMessage(`${councilName}'s bin lookup isn't answering right now. Try again later, or add your dates by hand below.`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="bin-lookup">
      <h3>Find your bin days</h3>
      <p>Get your collection dates straight from {councilName}, including changes for bank holidays.</p>
      <form className="bin-lookup-row" onSubmit={searchAddresses}>
        <label className="bin-field">Postcode
          <input value={postcode} onChange={(event) => setPostcode(event.target.value)} autoComplete="postal-code" placeholder="e.g. WS11 1BG" />
        </label>
        <button className="bin-submit" type="submit" disabled={busy || !postcode.trim()}>{busy && !properties ? 'Searching…' : 'Find address'}</button>
      </form>
      {properties && properties.length > 0 && <div className="bin-lookup-row">
        <label className="bin-field">Your address
          <select value={uprn} onChange={(event) => setUprn(event.target.value)}>
            <option value="">Choose your address</option>
            {properties.map((property) => <option key={property.uprn} value={property.uprn}>{property.address}</option>)}
          </select>
        </label>
        <button className="bin-submit" type="button" onClick={getBinDays} disabled={busy || !uprn}>{busy ? 'Getting dates…' : 'Get bin days'}</button>
      </div>}
      {message && <p className="bin-lookup-message" role="status">{message}</p>}
      <p className="bin-note">Your postcode and the address you choose are sent to {councilName}'s bin collection service to look up your dates, and saved only on this device.</p>
    </div>
  )
}
