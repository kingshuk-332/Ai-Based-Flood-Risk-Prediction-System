import axios from 'axios'
import { API_BASE_URL, IS_DEMO_MODE, isAuthCookieMode } from '@/lib/runtimeConfig.js'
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
// Set VITE_API_URL or VITE_API_BASE_URL in a .env file to point at the real API.
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  withCredentials: isAuthCookieMode(),
})

const CSRF_STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export function readCsrfCookie() {
  if (typeof document === 'undefined' || !document.cookie) return null
  const prefix = 'floodpred_csrf='
  for (const rawPart of document.cookie.split(';')) {
    const part = rawPart.trim()
    if (part.startsWith(prefix)) {
      return decodeURIComponent(part.slice(prefix.length))
    }
  }
  return null
}

// ── Auth interceptor ──
// In default Bearer mode, attach the JWT token from localStorage.
// In opt-in cookie mode (VITE_AUTH_COOKIE_MODE=true), rely on the HttpOnly
// session cookie via withCredentials and attach X-CSRF-Token on mutating verbs.
apiClient.interceptors.request.use((config) => {
  if (isAuthCookieMode()) {
    config.withCredentials = true
    const method = String(config.method || 'get').toUpperCase()
    if (CSRF_STATE_CHANGING_METHODS.has(method)) {
      const csrfToken = readCsrfCookie()
      if (csrfToken) {
        config.headers['X-CSRF-Token'] = csrfToken
      }
    }
    return config
  }

  const stored =
    localStorage.getItem('floodpred_auth') ?? localStorage.getItem('floodguard_auth')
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
    const isAuthEndpoint =
      url.includes('/auth/login') || url.includes('/auth/register') || url.includes('/auth/logout')

    if (status === 401 && !isAuthEndpoint) {
      localStorage.removeItem('floodpred_auth')
      localStorage.removeItem('floodguard_auth')
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.assign('/login?sessionExpired=1')
      }
    }
    return Promise.reject(error)
  }
)

// Explicit demo mode: defaults to real backend unless VITE_USE_BACKEND === 'false'.
const USE_DUMMY_DATA = IS_DEMO_MODE
// Lets the prediction screen call FastAPI without requiring the rest of the
// dashboard endpoints to be implemented yet.
const USE_ML_API = import.meta.env.VITE_USE_ML_API !== 'false' && !IS_DEMO_MODE

const delay = (data, ms = 400) =>
  new Promise((resolve) => setTimeout(() => resolve(data), ms))

export const api = {
  // ── Auth ──
  login: (credentials) =>
    apiClient.post('/auth/login', credentials).then((r) => r.data),

  register: (userData) =>
    apiClient.post('/auth/register', userData).then((r) => r.data),

  logout: () =>
    apiClient.post('/auth/logout').then((r) => r.data),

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
          isAvailable: false,
          modelStatus: 'EXPERIMENTAL (Demo Mode)',
          algorithm: 'HistGradientBoostingClassifier (scikit-learn)',
          modelVersion: 'demo-offline',
          lastTrained: null,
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

  getDistrictLiveTelemetry: (districtId) =>
    USE_DUMMY_DATA
      ? delay({
          district: districtId,
          districtName: districtId,
          rainfall: 20.0,
          forecastRainfall: 25.0,
          riverDischargeM3s: 1200.0,
          temperature: 28.0,
          humidity: 80.0,
          soilMoisture: 45.0,
          isLive: false,
          reason: 'Offline demo mode active (VITE_USE_BACKEND=false)',
          source: 'Demo Baseline',
        })
      : apiClient.get(`/predict/live/${encodeURIComponent(districtId)}`).then((r) => r.data),

  // Core ML prediction endpoint — sends canonical `riverDischargeM3s` (m³/s).
  predictFloodRisk: (payload) => {
    const riverDischargeM3s =
      payload.riverDischargeM3s !== undefined
        ? payload.riverDischargeM3s
        : payload.riverLevel ?? 0
    const normalizedPayload = {
      district: payload.district,
      rainfall: payload.rainfall,
      riverDischargeM3s,
      humidity: payload.humidity,
      temperature: payload.temperature,
      soilMoisture: payload.soilMoisture,
      forecastRainfall: payload.forecastRainfall,
    }

    if (USE_ML_API || !USE_DUMMY_DATA) {
      return apiClient.post('/predict', normalizedPayload).then((r) => r.data)
    }
    if (USE_DUMMY_DATA) {
      const { rainfall = 0, soilMoisture = 0, forecastRainfall = 0 } = normalizedPayload
      const rainScore = Math.min(45, (Math.max(rainfall, forecastRainfall * 0.9) / 200) * 45)
      const dischargeScore = Math.min(40, (riverDischargeM3s / 30000) * 40)
      const soilScore = Math.min(15, Math.max(0, ((soilMoisture / 100 - 0.2) / 0.35) * 15))
      const score = Math.min(99, Math.max(2, Math.round(rainScore + dischargeScore + soilScore)))
      const risk =
        score >= 75 ? 'extreme' : score >= 50 ? 'high' : score >= 25 ? 'moderate' : 'safe'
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
          recommendation: recommendations[risk],
          modelStatus: 'EXPERIMENTAL (Demo Heuristic)',
          isMock: true,
          inputQuality: 'approximated',
        },
        900
      )
    }
    return apiClient.post('/predict', normalizedPayload).then((r) => r.data)
  },
}

export default api
