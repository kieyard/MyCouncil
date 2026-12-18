import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { buildCalendar, downloadCalendar } from './calendar'
import { InstallHelp, ReminderHelp } from './ReminderHelp'
import BinLookup, { fetchSchedules, type SavedAddress } from './BinLookup'
import { patternExceptions, type FetchedSchedule } from './binLookup'

type BinSchedule = {
  id: string
  binType: string
  nextDate: string
  interval: 1 | 2
  /** Set when the dates came from the council's own lookup rather than being typed in. */
  source?: 'council'
  /** The council's exact upcoming dates, including bank holiday changes. */
  upcoming?: string[]
}

/** Refresh council dates in the background once they are this old. */
const REFRESH_AFTER_DAYS = 7

const STORAGE_KEY = 'mycouncil-bin-schedules'
const DEFAULT_BIN_TYPES = ['General waste', 'Recycling', 'Garden waste', 'Other']

function formatDate(date: string) {
  if (!date) return ''
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${date}T12:00:00`))
}

function todayIso() {
  const today = new Date()
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
}

function formatDay(date: string) {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${date}T12:00:00`))
}

/** The next collection: the council's own date if it gave one, else the repeating pattern. */
function nextCollection(schedule: BinSchedule) {
  const today = todayIso()
  const fromCouncil = schedule.upcoming?.find((date) => date >= today)
  return fromCouncil ?? nextOccurrence(schedule.nextDate, schedule.interval)
}

function nextOccurrence(date: string, interval: 1 | 2) {
  const today = new Date()
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  const startUtc = Date.parse(`${date}T00:00:00Z`)
  const stepDays = interval * 7
  const daysSinceStart = Math.max(0, Math.floor((todayUtc - startUtc) / 86400000))
  const steps = Math.ceil(daysSinceStart / stepDays)
  const next = new Date(startUtc + steps * stepDays * 86400000)
  return next.toISOString().slice(0, 10)
}

export type BinCollectionConfig = {
  lookup?: { type: 'external' | 'manual' | 'api'; provider?: string; url?: string; label?: string; instructions?: string }
  binTypes?: string[]
}

function BinReminders({ config, councilId, councilName }: { config?: BinCollectionConfig; councilId: string; councilName: string }) {
  const storageKey = councilId === 'walsall' ? STORAGE_KEY : `${STORAGE_KEY}-${councilId}`
  const addressKey = `mycouncil-bin-address-${councilId}`
  const binTypes = config?.binTypes?.length ? config.binTypes : DEFAULT_BIN_TYPES
  const lookup = config?.lookup
  const [schedules, setSchedules] = useState<BinSchedule[]>([])
  const [binType, setBinType] = useState(binTypes[0])
  const [nextDate, setNextDate] = useState('')
  const [interval, setInterval] = useState<'1' | '2'>('2')
  const [loaded, setLoaded] = useState(false)
  const [address, setAddress] = useState<SavedAddress | null>(null)
  const [changingAddress, setChangingAddress] = useState(false)
  const [refreshNote, setRefreshNote] = useState('')
  const canLookUp = lookup?.type === 'api' && lookup.provider === 'cannock-chase'

  useEffect(() => {
    let savedAddress: SavedAddress | null = null
    try {
      const saved = localStorage.getItem(storageKey)
      if (saved) setSchedules(JSON.parse(saved) as BinSchedule[])
      const savedAddressText = localStorage.getItem(addressKey)
      if (savedAddressText) savedAddress = JSON.parse(savedAddressText) as SavedAddress
    } catch {
      setSchedules([])
    }
    setAddress(savedAddress)
    setLoaded(true)
    // Keep council dates current without the resident having to ask.
    const ageDays = savedAddress ? (Date.now() - Date.parse(savedAddress.fetchedAt)) / 86_400_000 : 0
    if (canLookUp && savedAddress && ageDays > REFRESH_AFTER_DAYS) void refresh(savedAddress, true)
  }, [])

  function applyCouncilDates(found: SavedAddress, fetched: FetchedSchedule[]) {
    setAddress(found)
    setChangingAddress(false)
    try {
      localStorage.setItem(addressKey, JSON.stringify(found))
    } catch { /* storage is optional */ }
    setSchedules((current) => [
      ...current.filter((schedule) => schedule.source !== 'council'),
      ...fetched.map((item) => ({ id: `council-${item.binType.toLowerCase().replace(/\W+/g, '-')}`, source: 'council' as const, ...item })),
    ])
  }

  async function refresh(saved: SavedAddress, quiet = false) {
    setRefreshNote(quiet ? '' : 'Checking for changes…')
    try {
      const fetched = await fetchSchedules(saved.postcode, saved.uprn)
      if (fetched.length) applyCouncilDates({ ...saved, fetchedAt: new Date().toISOString() }, fetched)
      setRefreshNote(quiet ? '' : 'Up to date.')
    } catch {
      setRefreshNote(quiet ? '' : `${councilName}'s bin lookup isn't answering right now. Showing the dates saved on ${formatDate(saved.fetchedAt.slice(0, 10))}.`)
    }
  }

  function forgetAddress() {
    setAddress(null)
    setChangingAddress(false)
    setSchedules((current) => current.filter((schedule) => schedule.source !== 'council'))
    try { localStorage.removeItem(addressKey) } catch { /* storage is optional */ }
  }

  useEffect(() => {
    if (!loaded) return
    try {
      localStorage.setItem(storageKey, JSON.stringify(schedules))
      window.dispatchEvent(new Event('mycouncil-storage-change'))
    } catch {
      // Schedules remain available in this session if storage is unavailable.
    }
  }, [schedules, loaded, storageKey])

  const sortedSchedules = useMemo(
    () => [...schedules].sort((a, b) => nextCollection(a).localeCompare(nextCollection(b))),
    [schedules],
  )

  function addSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!nextDate) return
    const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `bin-${Date.now()}`
    setSchedules((current) => [...current, { id, binType, nextDate, interval: Number(interval) as 1 | 2 }])
    setNextDate('')
  }

  function exportCalendar() {
    if (!sortedSchedules.length) return
    const calendar = buildCalendar('MyCouncil bin collections', sortedSchedules.map((schedule) => {
      // Council dates carry their bank holiday changes into the calendar.
      const exceptions = schedule.upcoming ? patternExceptions({ nextDate: schedule.nextDate, interval: schedule.interval, upcoming: schedule.upcoming }) : null
      const today = todayIso()
      return {
        uid: `${schedule.id}@mycouncil`,
        summary: `${schedule.binType} bin collection`,
        description: schedule.source === 'council'
          ? `Dates from ${councilName}. Open MyCouncil after bank holidays to pick up changes, then download this file again.`
          : 'MyCouncil reminder. Check your council collection calendar if your schedule changes, for example around bank holidays.',
        startDate: schedule.nextDate >= today ? schedule.nextDate : nextOccurrence(schedule.nextDate, schedule.interval),
        recurrence: `FREQ=WEEKLY;INTERVAL=${schedule.interval}`,
        exceptDates: exceptions?.skip.filter((date) => date >= today),
        extraDates: exceptions?.extra.filter((date) => date >= today),
        alarm: { trigger: '-PT15H', description: `Put your ${schedule.binType.toLowerCase()} bin out for tomorrow` },
      }
    }))
    downloadCalendar('mycouncil-bin-reminders.ics', calendar)
  }

  return (
    <section className="bin-reminders" id="bin-reminders">
      <div className="bin-heading">
        <div><p className="eyebrow">NEVER MISS COLLECTION DAY</p><h2>Bin reminders,<br />made simple.</h2></div>
        <p>{canLookUp
          ? 'Find your collection days from your council, or add them yourself. MyCouncil keeps them on this device and can create a calendar file with reminders.'
          : 'Add the collection dates shown by your council. MyCouncil keeps them on this device and can create a calendar file with repeating reminders.'}</p>
      </div>
      {canLookUp && (address && !changingAddress
        ? <div className="bin-address" role="status">
          <span>Bin days for <strong>{address.address}</strong>, from {councilName}. Updated {formatDate(address.fetchedAt.slice(0, 10))}.</span>
          <div>
            <button type="button" onClick={() => refresh(address)}>Check for changes</button>
            <button type="button" onClick={() => setChangingAddress(true)}>Change address</button>
            <button type="button" onClick={forgetAddress}>Forget this address</button>
          </div>
          {refreshNote && <small>{refreshNote}</small>}
        </div>
        : <BinLookup councilName={councilName} saved={address} onFound={applyCouncilDates} />)}
      <div className="bin-layout">
        <form className="bin-form" onSubmit={addSchedule}>
          <h3>{canLookUp ? 'Or add a collection yourself' : 'Add a collection'}</h3>
          <label className="bin-field">Which bin is it?
            <select value={binType} onChange={(event) => setBinType(event.target.value)}>
              {binTypes.map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
          </label>
          <label className="bin-field">Next collection date
            <input type="date" value={nextDate} onChange={(event) => setNextDate(event.target.value)} required />
          </label>
          <label className="bin-field">How often is it collected?
            <select value={interval} onChange={(event) => setInterval(event.target.value as '1' | '2')}>
              <option value="1">Every week</option>
              <option value="2">Every 2 weeks</option>
            </select>
          </label>
          <button className="bin-submit" type="submit">Save collection schedule</button>
          <p className="bin-note">Enter the next date from your council's calendar. Schedules are stored only in this browser on this device.</p>
        </form>
        <div className="bin-schedule-list">
          <h3>Your collection schedules</h3>
          {sortedSchedules.length === 0
            ? <div className="bin-empty">No collections added yet. Check your council calendar, then add your next collection date.</div>
            : sortedSchedules.map((schedule) => (
              <div className="bin-schedule-card" key={schedule.id}>
                <div>
                  <strong>{schedule.binType}</strong>
                  <span>Next: {formatDate(nextCollection(schedule))} · Every {schedule.interval === 1 ? 'week' : '2 weeks'}{schedule.source === 'council' ? ` · from ${councilName}` : ''}</span>
                  {schedule.upcoming && <BinDateChanges schedule={schedule} />}
                </div>
                {schedule.source !== 'council' && <button className="bin-remove" type="button" onClick={() => setSchedules((current) => current.filter((item) => item.id !== schedule.id))}>Remove</button>}
              </div>
            ))}
          <div className="bin-actions">
            <button className="ics-button" type="button" onClick={exportCalendar} disabled={!sortedSchedules.length}>Export calendar reminders (.ics)</button>
            {lookup?.url && lookup.type !== 'manual' && <a href={lookup.url} target="_blank" rel="noreferrer">{lookup.label ?? 'Find collection dates'} ↗</a>}
          </div>
        </div>
      </div>
      {lookup?.instructions && <p className="bin-note">{lookup.instructions}</p>}
      <p className="bin-note">Calendar export creates recurring all-day events with a reminder the day before. Import the file into your calendar app and check the imported dates. MyCouncil does not send notifications itself; if your collection schedule changes, update it here and export the calendar again.</p>
      <ReminderHelp />
      <InstallHelp />
    </section>
  )
}

/** Upcoming council dates that differ from the usual pattern, e.g. at Christmas. */
function BinDateChanges({ schedule }: { schedule: BinSchedule }) {
  const today = todayIso()
  const { skip, extra } = patternExceptions({ nextDate: schedule.nextDate, interval: schedule.interval, upcoming: schedule.upcoming ?? [] })
  const moved = extra.filter((date) => date >= today)
  const missed = skip.filter((date) => date >= today)
  if (!moved.length && !missed.length) return null
  return <span className="bin-change">
    Changed days: {[...moved.map((date) => `collected ${formatDay(date)}`), ...missed.map((date) => `none on ${formatDay(date)}`)].join(', ')}
  </span>
}

export default BinReminders
