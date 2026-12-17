import React, { Suspense, lazy } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles.css'

// The roadworks test lab is a development-only experiment. It is excluded from production builds
// so the public site never probes third-party services on a visitor's behalf.
const RoadworksTest = import.meta.env.DEV ? lazy(() => import('./RoadworksTest')) : null
const isRoadworksTest = RoadworksTest !== null && new URLSearchParams(window.location.search).get('page') === 'roadworks-test'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isRoadworksTest && RoadworksTest ? <Suspense fallback={null}><RoadworksTest /></Suspense> : <App />}
  </React.StrictMode>,
)
