import { useEffect, useState } from 'react'
import { Routes, Route } from 'react-router-dom'
import AppLayout from '@/components/layout/AppLayout.jsx'
import { ToastProvider } from '@/components/common/Toast.jsx'

import Landing from '@/pages/Landing.jsx'
import Dashboard from '@/pages/Dashboard.jsx'
import FloodMap from '@/pages/FloodMap.jsx'
import Predictions from '@/pages/Predictions.jsx'
import DistrictDetails from '@/pages/DistrictDetails.jsx'
import HistoricalAnalysis from '@/pages/HistoricalAnalysis.jsx'
import Alerts from '@/pages/Alerts.jsx'
import Reports from '@/pages/Reports.jsx'
import SettingsPage from '@/pages/Settings.jsx'
import About from '@/pages/About.jsx'
import Contact from '@/pages/Contact.jsx'
import NotFound from '@/pages/NotFound.jsx'

export default function App() {
  const [darkMode, setDarkMode] = useState(false)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode)
  }, [darkMode])

  return (
    <ToastProvider>
      <Routes>
        <Route element={<AppLayout darkMode={darkMode} setDarkMode={setDarkMode} />}>
          <Route path="/" element={<Landing />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/flood-map" element={<FloodMap />} />
          <Route path="/predictions" element={<Predictions />} />
          <Route path="/district/:id" element={<DistrictDetails />} />
          <Route path="/historical-data" element={<HistoricalAnalysis />} />
          <Route path="/alerts" element={<Alerts />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </ToastProvider>
  )
}
