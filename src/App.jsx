import { Suspense, useEffect, useState } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import AppLayout from '@/components/layout/AppLayout.jsx'
import { ToastProvider } from '@/components/common/Toast.jsx'
import { AuthProvider } from '@/context/AuthContext.jsx'
import { LanguageProvider } from '@/context/LanguageContext.jsx'
import ProtectedRoute from '@/components/auth/ProtectedRoute.jsx'
import SkeletonLoader from '@/components/common/SkeletonLoader.jsx'
import ChunkErrorBoundary, { lazyWithRetry } from '@/components/common/ChunkErrorBoundary.jsx'

const Login = lazyWithRetry(() => import('@/pages/Login.jsx'))
const Register = lazyWithRetry(() => import('@/pages/Register.jsx'))
const ForgotPassword = lazyWithRetry(() => import('@/pages/ForgotPassword.jsx'))
const ResetPassword = lazyWithRetry(() => import('@/pages/ResetPassword.jsx'))
const Landing = lazyWithRetry(() => import('@/pages/Landing.jsx'))
const Dashboard = lazyWithRetry(() => import('@/pages/Dashboard.jsx'))
const FloodMap = lazyWithRetry(() => import('@/pages/FloodMap.jsx'))
const Predictions = lazyWithRetry(() => import('@/pages/Predictions.jsx'))
const WeatherPage = lazyWithRetry(() => import('@/pages/WeatherPage.jsx'))
const RiverLevelsPage = lazyWithRetry(() => import('@/pages/RiverLevelsPage.jsx'))
const EmergencyPage = lazyWithRetry(() => import('@/pages/EmergencyPage.jsx'))
const LiveCamerasPage = lazyWithRetry(() => import('@/pages/LiveCamerasPage.jsx'))
const LiveMonitoring = lazyWithRetry(() => import('@/pages/LiveMonitoring.jsx'))
const DistrictDetails = lazyWithRetry(() => import('@/pages/DistrictDetails.jsx'))
const HistoricalAnalysis = lazyWithRetry(() => import('@/pages/HistoricalAnalysis.jsx'))
const Alerts = lazyWithRetry(() => import('@/pages/Alerts.jsx'))
const Reports = lazyWithRetry(() => import('@/pages/Reports.jsx'))
const SettingsPage = lazyWithRetry(() => import('@/pages/Settings.jsx'))
const AdminPanel = lazyWithRetry(() => import('@/pages/AdminPanel.jsx'))
const About = lazyWithRetry(() => import('@/pages/About.jsx'))
const NotFound = lazyWithRetry(() => import('@/pages/NotFound.jsx'))

function RouteLoader() {
  return (
    <div className="container py-10 space-y-4">
      <SkeletonLoader variant="card" lines={4} />
    </div>
  )
}

export default function App() {
  const location = useLocation()
  // Themes: 'eco-teal' | 'ocean-navy' | 'cyber-matrix'
  const [theme, setTheme] = useState(() => {
    const current = localStorage.getItem('floodpred_theme')
    if (current) return current
    const legacy = localStorage.getItem('floodguard_theme')
    if (legacy) {
      localStorage.setItem('floodpred_theme', legacy)
      localStorage.removeItem('floodguard_theme')
      return legacy
    }
    return 'eco-teal'
  })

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

    localStorage.setItem('floodpred_theme', theme)
  }, [theme])

  return (
    <AuthProvider>
      <LanguageProvider>
        <ToastProvider>
          <ChunkErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<RouteLoader />}>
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
                <Route path="/live-monitoring" element={<LiveMonitoring />} />
                <Route path="/live-cameras" element={<LiveCamerasPage />} />
                <Route path="/district/:id" element={<DistrictDetails />} />
                <Route path="/historical" element={<HistoricalAnalysis />} />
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
            </Suspense>
          </ChunkErrorBoundary>
        </ToastProvider>
      </LanguageProvider>
    </AuthProvider>
  )
}
