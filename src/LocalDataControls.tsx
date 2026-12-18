import { useEffect, useMemo, useState } from 'react'

type SavedItem = {
  id: string
  storageKey: string
  recordId?: string
  recordIndex?: number
  title: string
  detail: string
  kind: 'draft' | 'journey' | 'bin' | 'setting' | 'other'
}

function readSavedItems(): SavedItem[] | null {
  const items: SavedItem[] = []
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index)
      if (!key?.startsWith('mycouncil-')) continue
      const raw = localStorage.getItem(key)
      if (raw === null) continue
      if (key.startsWith('mycouncil-draft-')) {
        let detail = 'Saved report draft'
        try {
          const draft = JSON.parse(raw) as { location?: string; description?: string; when?: string }
          detail = [draft.location, draft.when, draft.description].filter(Boolean).join(' · ') || detail
        } catch { /* retain unreadable draft as a removable item */ }
        items.push({ id: key, storageKey: key, title: `Report draft · ${key.slice('mycouncil-draft-'.length)}`, detail, kind: 'draft' })
        continue
      }
      if (key.includes('bin-schedules') || key === 'mycouncil-saved-journeys') {
        try {
          const records = JSON.parse(raw) as Array<Record<string, unknown>>
          if (Array.isArray(records)) {
            records.forEach((record, recordIndex) => {
              const recordId = typeof record.id === 'string' ? record.id : undefined
              if (key.includes('bin-schedules')) {
                items.push({ id: `${key}::${recordId ?? recordIndex}`, storageKey: key, recordId, recordIndex, title: `Bin schedule · ${String(record.binType ?? 'Collection')}`, detail: [record.nextDate, record.interval === 1 ? 'weekly' : 'every 2 weeks'].filter(Boolean).join(' · '), kind: 'bin' })
              } else {
                items.push({ id: `${key}::${recordId ?? recordIndex}`, storageKey: key, recordId, recordIndex, title: `Saved journey · ${String(record.name ?? 'Unnamed journey')}`, detail: [record.origin, record.destination, record.mode].filter((value) => typeof value === 'string' && value).join(' → '), kind: 'journey' })
              }
            })
            continue
          }
        } catch { /* show malformed data as a removable entry */ }
      }
      if (key.startsWith('mycouncil-bin-address-')) {
        let detail = 'Address used to look up bin days'
        try { detail = String((JSON.parse(raw) as { address?: string }).address ?? detail) } catch { /* keep the generic label */ }
        items.push({ id: key, storageKey: key, title: 'Bin lookup address', detail, kind: 'bin' })
        continue
      }
      if (key === 'mycouncil-selected-council') items.push({ id: key, storageKey: key, title: 'Selected council preference', detail: raw === 'none' ? 'No council selected' : raw, kind: 'setting' })
      else items.push({ id: key, storageKey: key, title: key.replace('mycouncil-', '').replace(/-/g, ' '), detail: 'Stored MyCouncil data', kind: 'other' })
    }
    return items
  } catch { return null }
}

function LocalDataControls() {
  const [items, setItems] = useState<SavedItem[] | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [message, setMessage] = useState('')

  function refresh() { setItems(readSavedItems()); setSelected([]) }
  useEffect(() => {
    refresh()
    window.addEventListener('storage', refresh)
    window.addEventListener('mycouncil-storage-change', refresh)
    return () => {
      window.removeEventListener('storage', refresh)
      window.removeEventListener('mycouncil-storage-change', refresh)
    }
  }, [])

  const groups = useMemo(() => ({
    drafts: items?.filter((item) => item.kind === 'draft') ?? [],
    bins: items?.filter((item) => item.kind === 'bin') ?? [],
    journeys: items?.filter((item) => item.kind === 'journey') ?? [],
    other: items?.filter((item) => item.kind === 'setting' || item.kind === 'other') ?? [],
  }), [items])

  function toggleItem(id: string) { setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]) }

  function removeSelected() {
    if (!items || !selected.length) return
    if (!window.confirm(`Remove ${selected.length} selected ${selected.length === 1 ? 'item' : 'items'} from this browser? This cannot be undone.`)) return
    try {
      const chosen = items.filter((item) => selected.includes(item.id))
      const byKey = new Map<string, SavedItem[]>()
      chosen.forEach((item) => byKey.set(item.storageKey, [...(byKey.get(item.storageKey) ?? []), item]))
      byKey.forEach((records, key) => {
        const all = items.filter((item) => item.storageKey === key)
        if (records.length === all.length) { localStorage.removeItem(key); return }
        const raw = localStorage.getItem(key)
        if (!raw) return
        const parsed = JSON.parse(raw) as unknown
        if (Array.isArray(parsed)) {
          const indexes = new Set(records.map((item) => item.recordIndex))
          const ids = new Set(records.map((item) => item.recordId).filter(Boolean))
          const remaining = parsed.filter((record, index) => {
            const id = record && typeof record === 'object' && 'id' in record && typeof record.id === 'string' ? record.id : undefined
            return !(id ? ids.has(id) : indexes.has(index))
          })
          if (remaining.length) localStorage.setItem(key, JSON.stringify(remaining))
          else localStorage.removeItem(key)
        } else localStorage.removeItem(key)
      })
      window.dispatchEvent(new Event('mycouncil-storage-change'))
      setMessage(`Removed ${chosen.length} selected ${chosen.length === 1 ? 'item' : 'items'} from this browser.`)
      refresh()
    } catch {
      setMessage('Your browser could not remove the selected data. Check your browser privacy settings and try again.')
      refresh()
    }
  }

  function clearLocalData() {
    if (!window.confirm('Clear all MyCouncil data from this browser? This cannot be undone.')) return
    try {
      const keys: string[] = []
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index)
        if (key?.startsWith('mycouncil-')) keys.push(key)
      }
      keys.forEach((key) => localStorage.removeItem(key))
      window.dispatchEvent(new Event('mycouncil-storage-change'))
      setMessage('All MyCouncil data stored in this browser has been cleared.')
      refresh()
    } catch {
      setMessage('Your browser did not allow MyCouncil to clear local storage. Check your browser privacy settings and try again.')
      refresh()
    }
  }

  function renderGroup(title: string, entries: SavedItem[]) {
    if (!entries.length) return null
    return <div className="saved-data-group">
      <h3>{title} <span>{entries.length}</span></h3>
      {entries.map((item) => <label className="saved-data-item" key={item.id}>
        <input type="checkbox" checked={selected.includes(item.id)} onChange={() => toggleItem(item.id)} />
        <span><strong>{item.title}</strong><small>{item.detail}</small></span>
      </label>)}
    </div>
  }

  return <section className="local-data-section" aria-labelledby="local-data-title">
    <div className="local-data-intro">
      <p className="eyebrow">YOUR DATA, YOUR DEVICE</p>
      <h2 id="local-data-title">Manage saved data.</h2>
      <p>Review individual drafts, bin schedules and journeys saved in this browser. Select only what you want to remove. Nothing here is uploaded to a MyCouncil account.</p>
      <span className="local-data-count">{items === null ? 'Browser storage unavailable' : `${items.length} MyCouncil ${items.length === 1 ? 'item' : 'items'} saved in this browser`}</span>
      {message && <p className="local-data-feedback" role="status">{message}</p>}
    </div>
    {items && items.length > 0 ? <div className="saved-data-manager">
      <div className="saved-data-toolbar"><span>{selected.length} selected</span><button type="button" onClick={removeSelected} disabled={!selected.length}>Remove selected</button></div>
      {renderGroup('Report drafts', groups.drafts)}
      {renderGroup('Bin schedules', groups.bins)}
      {renderGroup('Saved journeys', groups.journeys)}
      {renderGroup('Other saved settings', groups.other)}
      <button type="button" className="local-data-clear-all" onClick={clearLocalData}>Clear all MyCouncil data</button>
    </div> : <div className="saved-data-empty">{items === null ? 'Could not read this browser’s saved data.' : 'No MyCouncil data is currently saved in this browser.'}</div>}
  </section>
}

export default LocalDataControls
