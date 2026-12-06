import { useState } from 'react'

const pages = [
  { council: 'Walsall', url: 'https://liveroad.app/roadworks/walsall-metropolitan-borough-council' },
  { council: 'Sandwell', url: 'https://liveroad.app/roadworks/sandwell-metropolitan-borough-council' },
] as const

type RecordItem = { name: string; kind: 'section58' | 'potentialWorks' | 'other' }
type Result = {
  council: string
  status: 'success' | 'blocked' | 'error'
  message: string
  title?: string
  contentType?: string
  textLength?: number
  preview?: string
  counts?: string[]
  records?: RecordItem[]
  scripts?: string[]
}

function RoadworksTest() {
  const [testing, setTesting] = useState(false)
  const [results, setResults] = useState<Result[]>([])
  const [message, setMessage] = useState('')

  async function runTests() {
    setTesting(true)
    setResults([])
    setMessage('')
    const next: Result[] = []
    for (const page of pages) {
      const controller = new AbortController()
      const timeout = window.setTimeout(() => controller.abort(), 15000)
      try {
        const response = await fetch(page.url, {
          method: 'GET', mode: 'cors', credentials: 'omit', cache: 'no-store',
          signal: controller.signal, headers: { Accept: 'text/html' },
        })
        const html = await response.text()
        const doc = new DOMParser().parseFromString(html, 'text/html')
        const scripts = Array.from(doc.querySelectorAll('script[type="application/ld+json"]'))
        const names = scripts.flatMap((script) => {
          try {
            const data = JSON.parse(script.textContent || 'null') as {
              '@type'?: string
              '@graph'?: Array<Record<string, unknown>>
              itemListElement?: Array<{ name?: string; item?: { name?: string } }>
            }
            return [data, ...(Array.isArray(data?.['@graph']) ? data['@graph'] : [])].flatMap((item) => {
              if (item['@type'] !== 'ItemList' || !Array.isArray(item.itemListElement)) return []
              return item.itemListElement.flatMap((entry) => {
                const name = entry.name || entry.item?.name
                return typeof name === 'string' && name.trim() ? [name.trim()] : []
              })
            })
          } catch { return [] }
        })
        const records: RecordItem[] = names.map((name) => ({
          name,
          kind: /section\\s*58/i.test(name) ? 'section58' : /utility|road works|street works|closure|carriageway|footway|highway improvement/i.test(name) ? 'potentialWorks' : 'other',
        }))
        const bodyText = (doc.body?.innerText || doc.body?.textContent || '').replace(/\\s+/g, ' ').trim()
        const counts = [
          `JSON-LD blocks: ${scripts.length}`,
          `JSON-LD roadwork titles: ${names.length}`,
          `Embedded JSON blocks: ${doc.querySelectorAll('script[type="application/json"]').length}`,
          `GeoJSON references: ${(html.match(/geojson/gi) || []).length}`,
          `Coordinate references: ${(html.match(/latitude|longitude|coordinates|\\blat\\b|\\blng\\b/gi) || []).length}`,
          `Permit references: ${(html.match(/permit|street manager/gi) || []).length}`,
        ]
        const scriptHints = Array.from(doc.querySelectorAll('script')).map((script) => (script.textContent || '').trim())
          .filter((value) => /roadwork|closure|permit|street.?manager|geojson|coordinates/i.test(value))
          .slice(0, 3).map((value) => value.slice(0, 1200))
        next.push({
          council: page.council, status: response.ok ? 'success' : 'error',
          message: response.ok ? 'The browser read the public council listing.' : `The page returned HTTP ${response.status}.`,
          title: doc.title || '(No title)', contentType: response.headers.get('content-type') || 'Not supplied',
          textLength: bodyText.length, preview: bodyText.slice(0, 1000), counts, records, scripts: scriptHints,
        })
      } catch (error) {
        const timeoutHit = error instanceof DOMException && error.name === 'AbortError'
        next.push({
          council: page.council, status: 'blocked',
          message: timeoutHit ? 'The request timed out.' : 'The browser could not read this page. This may be a CORS restriction or network error.',
        })
      } finally { window.clearTimeout(timeout) }
      setResults([...next])
    }
    setTesting(false)
  }

  async function copyRecords(result: Result) {
    const text = (result.records || []).map((item) => `[${item.kind}] ${item.name}`).join('\\n')
    try {
      await navigator.clipboard.writeText(text)
      setMessage(`Copied ${result.records?.length || 0} ${result.council} titles.`)
    } catch { setMessage('Clipboard access was unavailable. You can still inspect the list below.') }
  }

  return <main className="roadworks-lab-page">
    <div className="journeys-heading">
      <div><p className="eyebrow">TEMPORARY TEST AREA</p><h1>Roadworks Test Lab</h1></div>
      <p>Experiments for checking whether public roadworks information can be read and used safely. This page is separate from the main MyCouncil journeys feature.</p>
    </div>
    <p><a href="./">← Back to MyCouncil</a></p>
    <section className="liveroad-test">
      <div><strong>LiveRoad public data access</strong><p>Checks Walsall and Sandwell council listings directly from this browser. It does not read or transmit your saved journeys.</p></div>
      <button type="button" onClick={() => void runTests()} disabled={testing}>{testing ? 'Testing council pages…' : 'Run roadworks tests'}</button>
      {results.length > 0 && <div className="liveroad-test-results" aria-live="polite">
        {results.map((result) => <article className={`liveroad-test-result liveroad-test-${result.status}`} key={result.council}>
          <strong>{result.council}: {result.status === 'success' ? 'Browser access works' : result.status === 'blocked' ? 'Browser could not access page' : 'Page returned an error'}</strong>
          <p>{result.message}</p>
          {result.title && <p><b>Page:</b> {result.title}</p>}
          {result.contentType && <p><b>Content type:</b> {result.contentType}</p>}
          {typeof result.textLength === 'number' && <p><b>Readable text:</b> {result.textLength.toLocaleString()} characters</p>}
          {result.counts && <ul>{result.counts.map((item) => <li key={item}>{item}</li>)}</ul>}
          {result.records && result.records.length > 0 && <div className="liveroad-structured-list">
            <b>Structured titles ({result.records.length})</b>
            <p className="liveroad-analysis-summary">{result.records.filter((item) => item.kind === 'potentialWorks').length} potential works · {result.records.filter((item) => item.kind === 'section58').length} Section 58 restrictions · {result.records.filter((item) => item.kind === 'other').length} other / unclear</p>
            <button type="button" onClick={() => void copyRecords(result)}>Copy titles</button>
            <ol>{result.records.map((item, index) => <li className={`liveroad-entry liveroad-entry-${item.kind}`} key={index}><strong>{item.kind === 'section58' ? 'Section 58 · ' : item.kind === 'potentialWorks' ? 'Potential works · ' : 'Unclassified · '}{item.name}</strong></li>)}</ol>
          </div>}
          {result.preview && <details><summary>Show returned page text</summary><p className="liveroad-test-preview">{result.preview}</p></details>}
          {result.scripts && result.scripts.length > 0 && <details><summary>Inspect matching embedded scripts</summary>{result.scripts.map((script, index) => <pre className="liveroad-test-preview" key={index}>{script}</pre>)}</details>}
        </article>)}
      </div>}
      <p className="liveroad-test-note">A successful fetch does not mean the data is complete or suitable for route alerts. Titles alone are not enough to identify active works or dates. Section 58 restrictions are kept separate from active roadworks.</p>
    </section>
    {message && <p className="journey-feedback" role="status">{message}</p>}
    <p className="journey-footnote">Testing only. No account or backend is used. The browser contacts LiveRoad directly when you press the test button.</p>
  </main>
}

export default RoadworksTest
