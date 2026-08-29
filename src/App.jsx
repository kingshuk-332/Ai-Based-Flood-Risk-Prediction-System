import { useEffect, useState } from 'react'
import { Routes, Route } from 'react-router-dom'
import AppLayout from '@/components/layout/AppLayout.jsx'
import { ToastProvider } from '@/components/common/Toast.jsx'
import { AuthProvider } from '@/context/AuthContext.jsx'
import { LanguageProvider } from '@/context/LanguageContext.jsx'
import ProtectedRoute from '@/components/auth/ProtectedRoute.jsx'

import Login from '@/pages/Login.jsx'
import Register from '@/pages/Register.jsx'
import ForgotPassword from '@/pages/ForgotPassword.jsx'
import ResetPassword from '@/pages/ResetPassword.jsx'
import Landing from '@/pages/Landing.jsx'
import Dashboard from '@/pages/Dashboard.jsx'
import FloodMap from '@/pages/FloodMap.jsx'
import Predictions from '@/pages/Predictions.jsx'
import WeatherPage from '@/pages/WeatherPage.jsx'
import RiverLevelsPage from '@/pages/RiverLevelsPage.jsx'
import EmergencyPage from '@/pages/EmergencyPage.jsx'
import LiveCamerasPage from '@/pages/LiveCamerasPage.jsx'
import DistrictDetails from '@/pages/DistrictDetails.jsx'
import HistoricalAnalysis from '@/pages/HistoricalAnalysis.jsx'
import Alerts from '@/pages/Alerts.jsx'
import Reports from '@/pages/Reports.jsx'
import SettingsPage from '@/pages/Settings.jsx'
import AdminPanel from '@/pages/AdminPanel.jsx'
import About from '@/pages/About.jsx'
import NotFound from '@/pages/NotFound.jsx'

export default function App() {
  // Themes: 'eco-teal' | 'ocean-navy' | 'cyber-matrix'
  const [theme, setTheme] = useState(
    () => localStorage.getItem('floodguard_theme') || 'eco-teal'
  )

  useEffect(() => {
    document.documentElement.classList.remove('dark', 'theme-eco-teal', 'theme-ocean-navy', 'theme-cyber-matrix', 'light', 'high-contrast')
    
    // Always add dark class + specific theme class
    document.documentElement.classList.add('dark')
    if (theme === 'ocean-navy') {
      document.documentElement.classList.add('theme-ocean-navy')
    } else if (theme === 'cyber-matrix') {
      document.documentElement.classList.add('theme-cyber-matrix')
    } else {
      document.documentElement.classList.add('theme-eco-teal')
    }
    
    localStorage.setItem('floodguard_theme', theme)
  }, [theme])

  return (
    <AuthProvider>
      <LanguageProvider>
        <ToastProvider>
          <Routes>
            {/* Public — no layout, no auth required */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            {/* Everything else requires login */}
            <Route
              element={
                <ProtectedRoute>
                  <AppLayout theme={theme} setTheme={setTheme} />
                </ProtectedRoute>
              }
            >
              <Route path="/" element={<Landing />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/flood-map" element={<FloodMap />} />
              <Route path="/predictions" element={<Predictions />} />
              <Route path="/weather" element={<WeatherPage />} />
              <Route path="/river-levels" element={<RiverLevelsPage />} />
              <Route path="/emergency" element={<EmergencyPage />} />
              <Route path="/live-cameras" element={<LiveCamerasPage />} />
              <Route path="/district/:id" element={<DistrictDetails />} />
              <Route path="/historical-data" element={<HistoricalAnalysis />} />
              <Route path="/alerts" element={<Alerts />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/about" element={<About />} />

              {/* Admin-only */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute adminOnly>
                    <AdminPanel />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </ToastProvider>
      </LanguageProvider>
    </AuthProvider>
  )
}
