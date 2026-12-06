import { useState, type ChangeEvent } from 'react'

const pages = [
  { council: 'Walsall', url: 'https://liveroad.app/roadworks/walsall-metropolitan-borough-council' },
  { council: 'Sandwell', url: 'https://liveroad.app/roadworks/sandwell-metropolitan-borough-council' },
] as const

type RecordItem = { name: string; kind: 'section58' | 'potentialWorks' | 'other' }
type DataRow = Record<string, unknown>
type ImportResult = {
  fileName: string
  format: string
  rowCount: number
  fields: string[]
  detected: { location: string[]; dates: string[]; status: string[]; coordinates: string[]; references: string[] }
  samples: DataRow[]
  errors: string[]
}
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

function parseCsv(text: string): DataRow[] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i++ }
      else quoted = !quoted
    } else if (char === ',' && !quoted) {
      row.push(cell); cell = ''
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[i + 1] === '\n') i++
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += char
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row) }
  const headers = (rows.shift() || []).map((value, index) => value.trim() || `column_${index + 1}`)
  return rows.filter((values) => values.some((value) => value.trim())).map((values) =>
    Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ''])))
}

function normaliseJson(value: unknown): DataRow[] {
  if (Array.isArray(value)) return value.filter((item): item is DataRow => !!item && typeof item === 'object' && !Array.isArray(item))
  if (!value || typeof value !== 'object') return []
  const object = value as Record<string, unknown>
  if (object.type === 'FeatureCollection' && Array.isArray(object.features)) {
    return object.features.map((feature) => {
      const f = feature as Record<string, unknown>
      return { ...((f.properties && typeof f.properties === 'object') ? f.properties as DataRow : {}), geometry: f.geometry ?? null }
    })
  }
  if (object.type === 'Feature') {
    return [{ ...((object.properties && typeof object.properties === 'object') ? object.properties as DataRow : {}), geometry: object.geometry ?? null }]
  }
  for (const key of ['features', 'records', 'data', 'items', 'results', 'works']) {
    if (Array.isArray(object[key])) return normaliseJson(object[key])
  }
  return [object]
}

function analyseRows(rows: DataRow[], fileName: string, format: string): ImportResult {
  const fields = Array.from(new Set(rows.flatMap((row) => Object.keys(row))))
  const match = (pattern: RegExp) => fields.filter((field) => pattern.test(field))
  const detected = {
    location: match(/street|road|location|address|place|town|highway/i),
    dates: match(/date|start|end|from|to|duration|time/i),
    status: match(/status|state|progress|traffic.?management|closure|impact|severity/i),
    coordinates: match(/lat|lon|lng|coord|geometry|easting|northing|shape/i),
    references: match(/permit|reference|work.?id|notice|record.?id|usrn/i),
  }
  const errors = rows.length ? [] : ['No tabular records were found in this file.']
  if (!detected.location.length) errors.push('No obvious road or location field was detected.')
  if (!detected.dates.length) errors.push('No obvious date field was detected.')
  if (!detected.coordinates.length) errors.push('No obvious coordinate or geometry field was detected.')
  return { fileName, format, rowCount: rows.length, fields, detected, samples: rows.slice(0, 5), errors }
}

function RoadworksTest() {
  const [testing, setTesting] = useState(false)
  const [results, setResults] = useState<Result[]>([])
  const [message, setMessage] = useState('')
  const [mapProbe, setMapProbe] = useState<{ status: string; title: string; scripts: string[]; links: string[]; endpoints: string[]; note: string } | null>(null)
  const [probingMap, setProbingMap] = useState(false)
  const [importResult, setImportResult] = useState<ImportResult | null>(null)
  const [importing, setImporting] = useState(false)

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
          kind: /section\s*58/i.test(name) ? 'section58' : /utility|road works|street works|closure|carriageway|footway|highway improvement/i.test(name) ? 'potentialWorks' : 'other',
        }))
        const bodyText = (doc.body?.innerText || doc.body?.textContent || '').replace(/\s+/g, ' ').trim()
        const counts = [
          `JSON-LD blocks: ${scripts.length}`,
          `JSON-LD roadwork titles: ${names.length}`,
          `Embedded JSON blocks: ${doc.querySelectorAll('script[type="application/json"]').length}`,
          `GeoJSON references: ${(html.match(/geojson/gi) || []).length}`,
          `Coordinate references: ${(html.match(/latitude|longitude|coordinates|\blat\b|\blng\b/gi) || []).length}`,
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

  async function inspectPublicMap() {
    setProbingMap(true)
    setMapProbe(null)
    try {
      const response = await fetch('https://www.liveroad.app/app', { mode: 'cors', credentials: 'omit', cache: 'no-store' })
      if (!response.ok) throw new Error('HTTP ' + response.status)
      const html = await response.text()
      const doc = new DOMParser().parseFromString(html, 'text/html')
      const scriptUrls = Array.from(doc.querySelectorAll('script[src]')).map((node) => (node as HTMLScriptElement).src).filter(Boolean).slice(0, 12)
      const links = Array.from(doc.querySelectorAll('a')).map((node) => ((node.textContent || '').trim().replace(/\\s+/g, ' ') + ' — ' + (node as HTMLAnchorElement).href)).filter((value) => value.length > 5).slice(0, 30)
      const sources: string[] = []
      for (const url of scriptUrls.slice(0, 8)) {
        try {
          const scriptResponse = await fetch(url, { mode: 'cors', credentials: 'omit', cache: 'no-store' })
          if (scriptResponse.ok) sources.push(await scriptResponse.text())
        } catch { /* A bundle may disallow cross-origin reads. */ }
      }
      const combined = sources.join('\\n')
      const endpointMatches = Array.from(new Set(combined.match(/(?:https?:\\/\\/[^"'\\s<>]+|\\/api\\/[A-Za-z0-9_?&=./{}-]+)/g) || [])).slice(0, 40)
      const routeHints = Array.from(new Set(combined.match(/.{0,70}(?:roadwork|permit|street.?manager|geojson|export|route|incident).{0,100}/gi) || [])).slice(0, 25)
      setMapProbe({
        status: 'success',
        title: doc.title || 'LiveRoad public map',
        scripts: scriptUrls,
        links,
        endpoints: [...endpointMatches, ...routeHints].slice(0, 50),
        note: 'The public map page was readable. This inspection only identifies publicly referenced scripts and endpoint hints; it does not call undocumented data endpoints or bypass access controls.',
      })
    } catch (error) {
      setMapProbe({
        status: 'blocked',
        title: 'LiveRoad public map could not be read',
        scripts: [], links: [], endpoints: [],
        note: error instanceof Error ? error.message + '. The browser may be blocking cross-origin access.' : 'A browser network or CORS restriction prevented inspection.',
      })
    } finally {
      setProbingMap(false)
    }
  }

  async function copyRecords(result: Result) {
    const text = (result.records || []).map((item) => `[${item.kind}] ${item.name}`).join('\n')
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

    <section className="liveroad-test">
      <div><strong>Automatic public map inspection</strong>
        <p>This checks LiveRoad's public map directly from MyCouncil, without you opening it or downloading anything. It looks for public page scripts, links and references to roadworks data and route features.</p>
      </div>
      <button type="button" onClick={() => void inspectPublicMap()} disabled={probingMap}>{probingMap ? 'Inspecting public map…' : 'Inspect LiveRoad public map automatically'}</button>
      {mapProbe && <article className="liveroad-test-result">
        <strong>{mapProbe.title} — {mapProbe.status === 'success' ? 'readable' : 'not accessible'}</strong>
        <p>{mapProbe.note}</p>
        {mapProbe.scripts.length > 0 && <details><summary>Public scripts found ({mapProbe.scripts.length})</summary><ul>{mapProbe.scripts.map((item) => <li key={item}>{item}</li>)}</ul></details>}
        {mapProbe.links.length > 0 && <details><summary>Public page links ({mapProbe.links.length})</summary><ul>{mapProbe.links.map((item) => <li key={item}>{item}</li>)}</ul></details>}
        {mapProbe.endpoints.length > 0 && <details open><summary>Roadworks / route code references ({mapProbe.endpoints.length})</summary><ul>{mapProbe.endpoints.map((item, index) => <li key={index}><code>{item}</code></li>)}</ul></details>}
      </article>}
      <p className="liveroad-test-note">No user file, account, saved journey or backend is involved. The inspection reads public web assets only; any future data integration will be checked against its published access terms.</p>
    </section>
    {message && <p className="journey-feedback" role="status">{message}</p>}
    <p className="journey-footnote">Testing only. No account or backend is used by MyCouncil. The browser contacts LiveRoad only when you run the page test or open its map, and imported files stay on this device.</p>
  </main>
}

export default RoadworksTest
