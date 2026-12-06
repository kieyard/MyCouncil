import { useState } from 'react'

const LIVEROAD_COUNCIL_PAGES = [
  { council: 'Walsall', url: 'https://liveroad.app/roadworks/walsall-metropolitan-borough-council' },
  { council: 'Sandwell', url: 'https://liveroad.app/roadworks/sandwell-metropolitan-borough-council' },
] as const

type LiveRoadworkEntry = {
  name: string
  detail: string
  kind: 'section58' | 'potentialWorks' | 'other'
  dates: string[]
  impact?: string
  links: Array<{ text: string; href: string }>
}
type LiveRoadTestResult = {
  council: string
  status: 'success' | 'blocked' | 'error'
  message: string
  title?: string
  contentType?: string
  textLength?: number
  preview?: string
  relevantLinks?: Array<{ text: string; href: string }>
  dataHints?: string[]
  scriptHints?: string[]
  structuredItems?: string[]
  structuredItemCount?: number
  roadworkEntries?: LiveRoadworkEntry[]
}

function RoadworksTest() {
  const [liveRoadTesting, setLiveRoadTesting] = useState(false)
  const [liveRoadTestResults, setLiveRoadTestResults] = useState<LiveRoadTestResult[]>([])
  const [privacyMessage, setPrivacyMessage] = useState('')



  return <main className="roadworks-lab-page">
    <div className="journeys-heading">
      <div><p className="eyebrow">TEMPORARY TEST AREA</p><h1>Roadworks Test Lab</h1></div>
      <p>Experiments for checking whether public roadworks information can be read and used safely. This page is separate from the main MyCouncil journeys feature.</p>
    </div>
    <p><a href="./">← Back to MyCouncil</a></p>

    {privacyMessage && <p className="journey-feedback" role="status">{privacyMessage}</p>}
    <p className="journey-footnote">Testing only. A successful page fetch does not mean the data is complete or suitable for live route alerts. Section 58 restrictions are kept separate from active roadworks. No saved journey addresses are read or transmitted by these tests.</p>
  </main>
}

export default RoadworksTest
