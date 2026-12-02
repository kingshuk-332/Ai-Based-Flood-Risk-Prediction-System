/**
 * River Water Level API Service — Open-Meteo Flood API (free, no key)
 * Provides river discharge data for major Assam rivers.
 */

const FLOOD_API_BASE = 'https://flood-api.open-meteo.com/v1/flood'

// Major Assam river gauge points (latitude, longitude)
export const RIVER_STATIONS = [
  { id: 'brahmaputra_guwahati', name: 'Brahmaputra at Guwahati', river: 'Brahmaputra', lat: 26.1445, lng: 91.7362, dangerLevel: 49.68, warningLevel: 48.68 },
  { id: 'brahmaputra_dibrugarh', name: 'Brahmaputra at Dibrugarh', river: 'Brahmaputra', lat: 27.4728, lng: 94.9120, dangerLevel: 104.24, warningLevel: 103.24 },
  { id: 'brahmaputra_tezpur', name: 'Brahmaputra at Tezpur', river: 'Brahmaputra', lat: 26.6338, lng: 92.7926, dangerLevel: 64.89, warningLevel: 63.89 },
  { id: 'brahmaputra_dhubri', name: 'Brahmaputra at Dhubri', river: 'Brahmaputra', lat: 26.0200, lng: 89.9800, dangerLevel: 28.50, warningLevel: 27.50 },
  { id: 'barak_silchar', name: 'Barak at Silchar', river: 'Barak', lat: 24.8333, lng: 92.7789, dangerLevel: 21.49, warningLevel: 20.49 },
  { id: 'subansiri_north', name: 'Subansiri at N. Lakhimpur', river: 'Subansiri', lat: 27.2360, lng: 94.1070, dangerLevel: 83.36, warningLevel: 82.36 },
  { id: 'manas_jogighopa', name: 'Manas at Jogighopa', river: 'Manas', lat: 26.2200, lng: 90.5700, dangerLevel: 35.00, warningLevel: 34.00 },
  { id: 'jia_bharali', name: 'Jia Bharali at NT Road Crossing', river: 'Jia Bharali', lat: 26.7500, lng: 92.8500, dangerLevel: 89.00, warningLevel: 88.00 },
]

const cache = new Map()
const CACHE_TTL = 5 * 60 * 1000 // 5 minutes

function getCached(key) {
  const entry = cache.get(key)
  if (entry && Date.now() - entry.timestamp < CACHE_TTL) return entry.data
  cache.delete(key)
  return null
}

function setCache(key, data) {
  cache.set(key, { data, timestamp: Date.now() })
}

async function fetchWithRetry(url, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } catch (err) {
      if (i === retries - 1) throw err
      await new Promise((r) => setTimeout(r, 1000 * (i + 1)))
    }
  }
}

/**
 * Fetch river discharge data for a station
 */
export async function getRiverDischarge(station) {
  const cacheKey = `river_${station.id}`
  const cached = getCached(cacheKey)
  if (cached) return cached

  const params = new URLSearchParams({
    latitude: station.lat,
    longitude: station.lng,
    daily: 'river_discharge',
    past_days: '7',
    forecast_days: '3',
  })

  try {
    const data = await fetchWithRetry(`${FLOOD_API_BASE}?${params}`)
    const daily = data.daily

    if (!daily || !daily.river_discharge) {
      return createFallbackData(
        station,
        'Open-Meteo Flood API response missing daily river_discharge series'
      )
    }

    const dischargeData = daily.time.map((time, i) => ({
      date: time,
      discharge: daily.river_discharge[i],
    }))

    // Current is the latest non-null value
    const currentDischarge = [...dischargeData]
      .reverse()
      .find((d) => d.discharge !== null)?.discharge || 0

    // Determine trend from last 3 data points
    const recent = dischargeData
      .filter((d) => d.discharge !== null)
      .slice(-3)
      .map((d) => d.discharge)
    let trend = 'stable'
    if (recent.length >= 2) {
      const diff = recent[recent.length - 1] - recent[0]
      if (diff > recent[0] * 0.05) trend = 'rising'
      else if (diff < -recent[0] * 0.05) trend = 'falling'
    }

    const result = {
      ...station,
      currentDischarge,
      trend,
      history: dischargeData,
      lastUpdated: new Date().toISOString(),
      status: getStationStatus(currentDischarge, station),
      isLive: true,
    }

    setCache(cacheKey, result)
    return result
  } catch (err) {
    return createFallbackData(
      station,
      `Live river discharge feed unreachable (${err?.message || 'network error'})`
    )
  }
}

/**
 * Fetch all river station data
 */
export async function getAllRiverData() {
  const promises = RIVER_STATIONS.map((s) => getRiverDischarge(s))
  const results = await Promise.allSettled(promises)
  return results
    .filter((r) => r.status === 'fulfilled')
    .map((r) => r.value)
}

function getStationStatus(discharge, station) {
  // Using discharge thresholds as proxy (real-world danger levels are in meters,
  // discharge is m³/s — this maps conceptually)
  const normalizedLevel = discharge / 1000 // rough normalization
  if (normalizedLevel > station.dangerLevel * 0.6) return 'danger'
  if (normalizedLevel > station.warningLevel * 0.5) return 'warning'
  return 'normal'
}

function createFallbackData(station, reason = 'Live river discharge unavailable — displaying benchmark fallback') {
  // Generate plausible fallback data when API is unreachable — explicitly marked isLive: false
  const baseDischarge = 2000 + Math.random() * 5000
  const history = Array.from({ length: 10 }, (_, i) => ({
    date: new Date(Date.now() - (9 - i) * 86400000).toISOString().split('T')[0],
    discharge: baseDischarge + (Math.random() - 0.4) * 1000,
  }))

  return {
    ...station,
    currentDischarge: history[history.length - 1].discharge,
    trend: 'stable',
    history,
    lastUpdated: new Date().toISOString(),
    status: 'normal',
    isLive: false,
    reason,
  }
}

export default {
  getRiverDischarge,
  getAllRiverData,
  RIVER_STATIONS,
}
