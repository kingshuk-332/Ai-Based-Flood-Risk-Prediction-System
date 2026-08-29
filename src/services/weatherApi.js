/**
 * Weather API Service — Open-Meteo (free, no API key required)
 * Provides current weather, hourly/daily forecasts with retry + caching.
 */

const OPEN_METEO_BASE = 'https://api.open-meteo.com/v1'

// Default coordinates: Guwahati, Assam
const DEFAULT_LAT = 26.1445
const DEFAULT_LNG = 91.7362

// Simple in-memory cache
const cache = new Map()
const CACHE_TTL = 2 * 60 * 1000 // 2 minutes

function getCached(key) {
  const entry = cache.get(key)
  if (entry && Date.now() - entry.timestamp < CACHE_TTL) {
    return entry.data
  }
  cache.delete(key)
  return null
}

function setCache(key, data) {
  cache.set(key, { data, timestamp: Date.now() })
}

async function fetchWithRetry(url, retries = 3, delayMs = 1000) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } catch (err) {
      if (i === retries - 1) throw err
      await new Promise((r) => setTimeout(r, delayMs * (i + 1)))
    }
  }
}

/**
 * Fetch current weather conditions
 */
export async function getCurrentWeather(lat = DEFAULT_LAT, lng = DEFAULT_LNG) {
  const cacheKey = `current_${lat}_${lng}`
  const cached = getCached(cacheKey)
  if (cached) return cached

  const params = new URLSearchParams({
    latitude: lat,
    longitude: lng,
    current: [
      'temperature_2m', 'relative_humidity_2m', 'apparent_temperature',
      'precipitation', 'rain', 'weather_code', 'cloud_cover',
      'surface_pressure', 'wind_speed_10m', 'wind_direction_10m',
      'wind_gusts_10m', 'uv_index',
    ].join(','),
    timezone: 'Asia/Kolkata',
  })

  const data = await fetchWithRetry(`${OPEN_METEO_BASE}/forecast?${params}`)
  const c = data.current

  const result = {
    temperature: c.temperature_2m,
    feelsLike: c.apparent_temperature,
    humidity: c.relative_humidity_2m,
    rainfall: c.precipitation,
    rain: c.rain,
    windSpeed: c.wind_speed_10m,
    windDirection: c.wind_direction_10m,
    windGusts: c.wind_gusts_10m,
    cloudCover: c.cloud_cover,
    pressure: c.surface_pressure,
    uvIndex: c.uv_index,
    weatherCode: c.weather_code,
    condition: getWeatherCondition(c.weather_code),
    icon: getWeatherIcon(c.weather_code),
    visibility: estimateVisibility(c.weather_code, c.precipitation),
    timestamp: c.time,
    location: { lat, lng },
  }

  setCache(cacheKey, result)
  return result
}

/**
 * Fetch hourly forecast (48 hours)
 */
export async function getHourlyForecast(lat = DEFAULT_LAT, lng = DEFAULT_LNG) {
  const cacheKey = `hourly_${lat}_${lng}`
  const cached = getCached(cacheKey)
  if (cached) return cached

  const params = new URLSearchParams({
    latitude: lat,
    longitude: lng,
    hourly: [
      'temperature_2m', 'relative_humidity_2m', 'precipitation_probability',
      'precipitation', 'weather_code', 'wind_speed_10m', 'wind_direction_10m',
    ].join(','),
    forecast_hours: '48',
    timezone: 'Asia/Kolkata',
  })

  const data = await fetchWithRetry(`${OPEN_METEO_BASE}/forecast?${params}`)
  const h = data.hourly

  const result = h.time.map((time, i) => ({
    time,
    temperature: h.temperature_2m[i],
    humidity: h.relative_humidity_2m[i],
    precipProbability: h.precipitation_probability[i],
    precipitation: h.precipitation[i],
    weatherCode: h.weather_code[i],
    condition: getWeatherCondition(h.weather_code[i]),
    icon: getWeatherIcon(h.weather_code[i]),
    windSpeed: h.wind_speed_10m[i],
    windDirection: h.wind_direction_10m[i],
  }))

  setCache(cacheKey, result)
  return result
}

/**
 * Fetch daily forecast (7 days)
 */
export async function getDailyForecast(lat = DEFAULT_LAT, lng = DEFAULT_LNG) {
  const cacheKey = `daily_${lat}_${lng}`
  const cached = getCached(cacheKey)
  if (cached) return cached

  const params = new URLSearchParams({
    latitude: lat,
    longitude: lng,
    daily: [
      'temperature_2m_max', 'temperature_2m_min', 'precipitation_sum',
      'precipitation_probability_max', 'weather_code', 'wind_speed_10m_max',
      'wind_direction_10m_dominant', 'uv_index_max',
    ].join(','),
    forecast_days: '7',
    timezone: 'Asia/Kolkata',
  })

  const data = await fetchWithRetry(`${OPEN_METEO_BASE}/forecast?${params}`)
  const d = data.daily

  const result = d.time.map((time, i) => ({
    date: time,
    tempMax: d.temperature_2m_max[i],
    tempMin: d.temperature_2m_min[i],
    precipitation: d.precipitation_sum[i],
    precipProbability: d.precipitation_probability_max[i],
    weatherCode: d.weather_code[i],
    condition: getWeatherCondition(d.weather_code[i]),
    icon: getWeatherIcon(d.weather_code[i]),
    windSpeed: d.wind_speed_10m_max[i],
    windDirection: d.wind_direction_10m_dominant[i],
    uvIndex: d.uv_index_max[i],
  }))

  setCache(cacheKey, result)
  return result
}

/**
 * Fetch weather for multiple Assam district locations
 */
export async function getMultiLocationWeather(locations) {
  const promises = locations.map((loc) =>
    getCurrentWeather(loc.lat, loc.lng)
      .then((w) => ({ ...w, name: loc.name, district: loc.id }))
      .catch(() => null)
  )
  const results = await Promise.allSettled(promises)
  return results
    .filter((r) => r.status === 'fulfilled' && r.value)
    .map((r) => r.value)
}

// ── Weather code interpreters ──

function getWeatherCondition(code) {
  const conditions = {
    0: 'Clear Sky', 1: 'Mainly Clear', 2: 'Partly Cloudy', 3: 'Overcast',
    45: 'Foggy', 48: 'Rime Fog', 51: 'Light Drizzle', 53: 'Moderate Drizzle',
    55: 'Dense Drizzle', 56: 'Freezing Drizzle', 57: 'Heavy Freezing Drizzle',
    61: 'Slight Rain', 63: 'Moderate Rain', 65: 'Heavy Rain',
    66: 'Freezing Rain', 67: 'Heavy Freezing Rain',
    71: 'Slight Snow', 73: 'Moderate Snow', 75: 'Heavy Snow',
    77: 'Snow Grains', 80: 'Light Showers', 81: 'Moderate Showers',
    82: 'Violent Showers', 85: 'Snow Showers', 86: 'Heavy Snow Showers',
    95: 'Thunderstorm', 96: 'Thunderstorm + Hail', 99: 'Severe Thunderstorm',
  }
  return conditions[code] || 'Unknown'
}

function getWeatherIcon(code) {
  if (code === 0) return '☀️'
  if (code <= 3) return '⛅'
  if (code <= 48) return '🌫️'
  if (code <= 57) return '🌦️'
  if (code <= 67) return '🌧️'
  if (code <= 77) return '🌨️'
  if (code <= 82) return '🌧️'
  if (code <= 86) return '🌨️'
  if (code >= 95) return '⛈️'
  return '🌤️'
}

function estimateVisibility(weatherCode, precipitation) {
  if (weatherCode >= 95) return 2
  if (weatherCode >= 80 || precipitation > 10) return 4
  if (weatherCode >= 61 || precipitation > 2) return 7
  if (weatherCode >= 45) return 3
  if (weatherCode >= 51) return 8
  return 10
}

/**
 * Get wind direction as compass text
 */
export function getWindDirectionText(degrees) {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
  const idx = Math.round(degrees / 22.5) % 16
  return dirs[idx]
}

export default {
  getCurrentWeather,
  getHourlyForecast,
  getDailyForecast,
  getMultiLocationWeather,
  getWindDirectionText,
}
