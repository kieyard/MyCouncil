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
    } else if ((char === '\\n' || char === '\\r') && !quoted) {
      if (char === '\\r' && text[i + 1] === '\\n') i++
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

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setImporting(true)
    setImportResult(null)
    setMessage('')
    try {
      const content = await file.text()
      const isCsv = /\\.csv$/i.test(file.name) || file.type.includes('csv')
      const rows = isCsv ? parseCsv(content) : normaliseJson(JSON.parse(content))
      setImportResult(analyseRows(rows, file.name, isCsv ? 'CSV' : 'JSON / GeoJSON'))
    } catch {
      setImportResult({
        fileName: file.name, format: 'Unknown', rowCount: 0, fields: [],
        detected: { location: [], dates: [], status: [], coordinates: [], references: [] },
        samples: [], errors: ['This file could not be parsed. Choose a CSV, JSON or GeoJSON export from LiveRoad.'],
      })
    } finally {
      setImporting(false)
      event.target.value = ''
    }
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

    <section className="liveroad-test">
      <div><strong>Import a LiveRoad export</strong>
        <p>Open the public map, choose the Walsall area, then use Actions → Export CSV or Export GeoJSON. Import the downloaded file here. It is read locally in this browser and is not uploaded anywhere.</p>
        <p><a href="https://www.liveroad.app/app" target="_blank" rel="noreferrer">Open LiveRoad public map ↗</a></p>
      </div>
      <label className="roadworks-import-control">Choose CSV, JSON or GeoJSON file
        <input type="file" accept=".csv,.json,.geojson,application/json,text/csv,application/geo+json" onChange={(event) => void importFile(event)} />
      </label>
      {importing && <p>Reading file locally…</p>}
      {importResult && <article className="liveroad-test-result">
        <strong>Import analysis: {importResult.fileName}</strong>
        <p>{importResult.format} · {importResult.rowCount.toLocaleString()} records · {importResult.fields.length} fields detected</p>
        <div className="roadworks-import-groups">
          {(['location', 'dates', 'status', 'coordinates', 'references'] as const).map((group) => <div key={group}><b>{group[0].toUpperCase() + group.slice(1)} fields</b><p>{importResult.detected[group].length ? importResult.detected[group].join(', ') : 'None detected'}</p></div>)}
        </div>
        {importResult.errors.length > 0 && <ul>{importResult.errors.map((error) => <li key={error}>{error}</li>)}</ul>}
        {importResult.fields.length > 0 && <details><summary>All detected fields</summary><p>{importResult.fields.join(', ')}</p></details>}
        {importResult.samples.length > 0 && <details><summary>Preview first {importResult.samples.length} records</summary>{importResult.samples.map((sample, index) => <pre className="liveroad-test-preview" key={index}>{JSON.stringify(sample, null, 2)}</pre>)}</details>}
      </article>}
      <p className="liveroad-test-note">This is an exploratory importer, not a live feed. Export availability and the fields included depend on LiveRoad's current access and licence. We will only build route matching if the file contains usable locations and dates.</p>
    </section>
    {message && <p className="journey-feedback" role="status">{message}</p>}
    <p className="journey-footnote">Testing only. No account or backend is used by MyCouncil. The browser contacts LiveRoad only when you run the page test or open its map, and imported files stay on this device.</p>
  </main>
}

export default RoadworksTest
