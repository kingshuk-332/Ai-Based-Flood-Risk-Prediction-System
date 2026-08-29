import axios from 'axios'
import {
  districts,
  overviewStats,
  topMetrics,
  rainfallTrend,
  riverLevelTrend,
  floodProbabilityTrend,
  monthlyFloodHistory,
  liveWeather,
  alerts,
  shelters,
  hospitals,
  historicalFloodEvents,
  rainfallComparisonByYear,
  newsFeed,
} from '@/data/dummyData.js'

// Base client, ready for a Flask/FastAPI backend.
// Set VITE_API_BASE_URL in a .env file to point at the real API.
export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 10000,
})

// ── Auth interceptor ──
// Automatically attach the JWT token to every request if available.
apiClient.interceptors.request.use((config) => {
  const stored = localStorage.getItem('floodguard_auth')
  if (stored) {
    try {
      const { token } = JSON.parse(stored)
      if (token) {
        config.headers.Authorization = `Bearer ${token}`
      }
    } catch {
      // ignore malformed storage
    }
  }
  return config
})

// ── 401 interceptor ──
// The JWT expires after 24h (backend/config.py: ACCESS_TOKEN_EXPIRE_MINUTES).
// Without this, an expired token just makes every request fail with a
// generic error and the user is stuck on a page that looks logged-in but
// isn't. On any 401 (bad/expired/missing token) — except the login/register
// endpoints themselves, where a 401/409 means "wrong credentials", not "your
// session expired" — clear the stored session and bounce to /login.
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status
    const url = error?.config?.url || ''
    const isAuthEndpoint = url.includes('/auth/login') || url.includes('/auth/register')

    if (status === 401 && !isAuthEndpoint) {
      localStorage.removeItem('floodguard_auth')
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.assign('/login?sessionExpired=1')
      }
    }
    return Promise.reject(error)
  }
)

// Toggle this to false once the backend endpoints below are live.
// When the backend is running, set USE_DUMMY_DATA = false to hit real APIs.
const USE_DUMMY_DATA = !(import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_USE_BACKEND === 'true')
// Lets the prediction screen call FastAPI without requiring the rest of the
// dashboard endpoints to be implemented yet.
const USE_ML_API = import.meta.env.VITE_USE_ML_API === 'true'

const delay = (data, ms = 400) =>
  new Promise((resolve) => setTimeout(() => resolve(data), ms))

export const api = {
  // ── Auth ──
  login: (credentials) =>
    apiClient.post('/auth/login', credentials).then((r) => r.data),

  register: (userData) =>
    apiClient.post('/auth/register', userData).then((r) => r.data),

  forgotPassword: (email) =>
    apiClient.post('/auth/forgot-password', { email }).then((r) => r.data),

  resetPassword: (token, newPassword) =>
    apiClient.post('/auth/reset-password', { token, new_password: newPassword }).then((r) => r.data),

  // Admin — requires an admin JWT (auto-attached by the interceptor above)
  listUsers: () => apiClient.get('/admin/users').then((r) => r.data),
  removeUser: (userId) => apiClient.delete(`/admin/users/${userId}`).then((r) => r.data),
  getSystemConfig: () => apiClient.get('/admin/config').then((r) => r.data),
  updateSystemConfig: (alertThreshold) =>
    apiClient.put('/admin/config', { alert_threshold: alertThreshold }).then((r) => r.data),
  runIngestion: () => apiClient.post('/admin/ingest').then((r) => r.data),
  getIngestionStatus: () => apiClient.get('/admin/ingest/status').then((r) => r.data),

  getOverviewStats: () =>
    USE_DUMMY_DATA ? delay(overviewStats) : apiClient.get('/overview').then((r) => r.data),

  getTopMetrics: () =>
    USE_DUMMY_DATA ? delay(topMetrics) : apiClient.get('/metrics/top').then((r) => r.data),

  getDistricts: () =>
    USE_DUMMY_DATA ? delay(districts) : apiClient.get('/districts').then((r) => r.data),

  getDistrictById: (id) =>
    USE_DUMMY_DATA
      ? delay(districts.find((d) => d.id === id))
      : apiClient.get(`/districts/${id}`).then((r) => r.data),

  getCharts: () =>
    USE_DUMMY_DATA
      ? delay({ rainfallTrend, riverLevelTrend, floodProbabilityTrend, monthlyFloodHistory })
      : apiClient.get('/charts').then((r) => r.data),

  getLiveWeather: () =>
    USE_DUMMY_DATA ? delay(liveWeather) : apiClient.get('/weather/live').then((r) => r.data),

  getAlerts: () =>
    USE_DUMMY_DATA ? delay(alerts) : apiClient.get('/alerts').then((r) => r.data),

  getShelters: () =>
    USE_DUMMY_DATA ? delay(shelters) : apiClient.get('/shelters').then((r) => r.data),

  getHospitals: () =>
    USE_DUMMY_DATA ? delay(hospitals) : apiClient.get('/hospitals').then((r) => r.data),

  getHistoricalEvents: () =>
    USE_DUMMY_DATA
      ? delay(historicalFloodEvents)
      : apiClient.get('/historical/events').then((r) => r.data),

  getRainfallComparison: () =>
    USE_DUMMY_DATA
      ? delay(rainfallComparisonByYear)
      : apiClient.get('/historical/rainfall').then((r) => r.data),

  getNewsFeed: () =>
    USE_DUMMY_DATA ? delay(newsFeed) : apiClient.get('/news').then((r) => r.data),

  getModelStatus: () =>
    USE_DUMMY_DATA
      ? delay({
          isAvailable: true,
          modelStatus: 'Active ML Engine (Verified)',
          algorithm: 'HistGradientBoostingClassifier (scikit-learn)',
          modelVersion: 'HGB-v2.4-Hydrology',
          lastTrained: '2026-08-15',
          trainRows: 54905,
          splitStrategy: 'temporal (train:2015-2021, val:2022-2023, test:2024-2025)',
          validationMetrics: {
            rows: 12144,
            f1_at_0_5: 0.25673,
            roc_auc: 0.8252,
            pr_auc: 0.18606,
          },
          testMetrics: {
            rows: 12144,
            f1_at_0_5: 0.11597,
            roc_auc: 0.95016,
            pr_auc: 0.14087,
          },
          riskThresholds: {
            moderate: 0.03,
            high: 0.1,
            extreme: 0.25,
          },
        })
      : apiClient.get('/model/status').then((r) => r.data),

  // Core ML prediction endpoint — POST payload matches the Prediction Panel form.
  predictFloodRisk: (payload) => {
    if (USE_ML_API || !USE_DUMMY_DATA) {
      return apiClient.post('/predict', payload).then((r) => r.data)
    }
    if (USE_DUMMY_DATA) {
      const { rainfall = 0, riverLevel = 0, soilMoisture = 0, forecastRainfall = 0 } = payload
      const score = Math.min(
        99,
        Math.round(
          rainfall * 0.18 + riverLevel * 6 + soilMoisture * 0.25 + forecastRainfall * 0.15
        )
      )
      const risk =
        score >= 80 ? 'extreme' : score >= 55 ? 'high' : score >= 30 ? 'moderate' : 'safe'
      const recommendations = {
        extreme: 'Evacuate low-lying areas immediately and move to the nearest designated shelter.',
        high: 'Prepare for possible evacuation. Move valuables and livestock to higher ground.',
        moderate: 'Stay alert and monitor official bulletins. Keep an emergency kit ready.',
        safe: 'No immediate action required. Continue routine monitoring.',
      }
      return delay(
        {
          floodProbability: score,
          riskCategory: risk,
          confidence: Math.round(85 + Math.random() * 10),
          recommendation: recommendations[risk],
          modelStatus: 'demo_frontend',
        },
        900
      )
    }
    return apiClient.post('/predict', payload).then((r) => r.data)
  },
}

export default api
