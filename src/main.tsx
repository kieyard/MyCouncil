import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import RoadworksTest from './RoadworksTest'
import './styles.css'

const isRoadworksTest = window.location.pathname.replace(/\\/+$/, '').endsWith('/roadworks-test')

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isRoadworksTest ? <RoadworksTest /> : <App />}
  </React.StrictMode>,
)