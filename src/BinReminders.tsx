import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'

type BinSchedule = {
  id: string
  binType: string
  nextDate: string
  interval: 1 | 2
}

const STORAGE_KEY = 'mycouncil-bin-schedules'
const DEFAULT_BIN_TYPES = ['General waste', 'Recycling', 'Garden waste', 'Other']

function formatDate(date: string) {
  if (!date) return ''
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${date}T12:00:00`))
}

function escapeIcs(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')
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

function localDateToIcs(date: string) {
  return date.replace(/-/g, '')
}

type BinCollectionConfig = { lookup?: { type: 'external' | 'manual'; url?: string; label?: string; instructions?: string }; binTypes?: string[] }

function BinReminders({ config, councilId }: { config?: BinCollectionConfig; councilId: string }) {
  const storageKey = councilId === 'walsall' ? STORAGE_KEY : `${STORAGE_KEY}-${councilId}`
  const binTypes = config?.binTypes?.length ? config.binTypes : DEFAULT_BIN_TYPES
  const lookup = config?.lookup
  const [schedules, setSchedules] = useState<BinSchedule[]>([])
  const [binType, setBinType] = useState(binTypes[0])
  const [nextDate, setNextDate] = useState('')
  const [interval, setInterval] = useState<'1' | '2'>('2')
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey)
      if (saved) setSchedules(JSON.parse(saved) as BinSchedule[])
    } catch {
      setSchedules([])
    }
    setLoaded(true)
  }, [])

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
    () => [...schedules].sort((a, b) => a.nextDate.localeCompare(b.nextDate)),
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
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
    const events = sortedSchedules.map((schedule) => {
      const intervalRule = schedule.interval === 1 ? '1' : '2'
      const summary = escapeIcs(`${schedule.binType} bin collection`)
      const description = escapeIcs('MyCouncil reminder. Check your council collection calendar if your schedule changes.')
      return [
        'BEGIN:VEVENT',
        `UID:${schedule.id}@mycouncil`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${localDateToIcs(nextOccurrence(schedule.nextDate, schedule.interval))}`,
        `SUMMARY:${summary}`,
        `DESCRIPTION:${description}`,
        `RRULE:FREQ=WEEKLY;INTERVAL=${intervalRule}`,
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        'DESCRIPTION:Bin collection tomorrow',
        'TRIGGER:-PT15H',
        'END:VALARM',
        'END:VEVENT',
      ].join('\r\n')
    })
    const calendar = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//MyCouncil//Bin Reminders//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      ...events,
      'END:VCALENDAR',
    ].join('\r\n')
    const blob = new Blob([calendar], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'mycouncil-bin-reminders.ics'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <section className="bin-reminders" id="bin-reminders">
      <div className="bin-heading">
        <div><p className="eyebrow">NEVER MISS COLLECTION DAY</p><h2>Bin reminders,<br />made simple.</h2></div>
        <p>Add the collection dates shown by your council. MyCouncil keeps them on this device and can create a calendar file with repeating reminders.</p>
      </div>
      <div className="bin-layout">
        <form className="bin-form" onSubmit={addSchedule}>
          <h3>Add a collection</h3>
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
                <div><strong>{schedule.binType}</strong><span>Next: {formatDate(schedule.nextDate)} · Every {schedule.interval === 1 ? 'week' : '2 weeks'}</span></div>
                <button className="bin-remove" type="button" onClick={() => setSchedules((current) => current.filter((item) => item.id !== schedule.id))}>Remove</button>
              </div>
            ))}
          <div className="bin-actions">
            <button className="ics-button" type="button" onClick={exportCalendar} disabled={!sortedSchedules.length}>Export calendar reminders (.ics)</button>
            {lookup?.type === 'external' && lookup.url && <a href={lookup.url} target="_blank" rel="noreferrer">{lookup.label ?? 'Find collection dates'} ↗</a>}
          </div>
        </div>
      </div>
      {lookup?.instructions && <p className="bin-note">{lookup.instructions}</p>}
      <p className="bin-note">Calendar export creates recurring all-day events with a reminder the day before. Import the file into your calendar app and check the imported dates. MyCouncil does not send notifications itself; if your collection schedule changes, update it here and export the calendar again.</p>
    </section>
  )
}

export default BinReminders
