import { useEffect, useState } from 'react'

const PREFIX = 'mycouncil-'

function countSavedItems() {
  let count = 0
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index)
      if (key?.startsWith(PREFIX)) count += 1
    }
  } catch { return null }
  return count
}

function LocalDataControls() {
  const [savedItems, setSavedItems] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  useEffect(() => {
    setSavedItems(countSavedItems())
    function refresh() { setSavedItems(countSavedItems()) }
    window.addEventListener('storage', refresh)
    window.addEventListener('mycouncil-storage-change', refresh)
    return () => {
      window.removeEventListener('storage', refresh)
      window.removeEventListener('mycouncil-storage-change', refresh)
    }
  }, [])

  function clearLocalData() {
    if (!window.confirm('Clear all MyCouncil drafts, bin schedules and saved journeys from this browser? This cannot be undone.')) return
    try {
      const keys: string[] = []
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index)
        if (key?.startsWith(PREFIX)) keys.push(key)
      }
      keys.forEach((key) => localStorage.removeItem(key))
      window.dispatchEvent(new Event('mycouncil-storage-change'))
      setSavedItems(0)
      setMessage('All MyCouncil data stored in this browser has been cleared. Refresh the page if another section still shows an old item.')
    } catch {
      setMessage('Your browser did not allow MyCouncil to clear local storage. Check your browser privacy settings and try again.')
      setSavedItems(countSavedItems())
    }
  }

  return <section className="local-data-section" aria-labelledby="local-data-title">
    <div>
      <p className="eyebrow">YOUR DATA, YOUR DEVICE</p>
      <h2 id="local-data-title">Manage saved data.</h2>
      <p>MyCouncil keeps drafts, bin schedules and saved journeys in this browser. They are not uploaded to a MyCouncil account.</p>
      <span className="local-data-count">{savedItems === null ? 'Browser storage unavailable' : savedItems + ' MyCouncil ' + (savedItems === 1 ? 'item' : 'items') + ' saved in this browser'}</span>
      {message && <p className="local-data-feedback" role="status">{message}</p>}
    </div>
    <button type="button" onClick={clearLocalData} disabled={savedItems === 0}>Clear all MyCouncil data</button>
  </section>
}

export default LocalDataControls
