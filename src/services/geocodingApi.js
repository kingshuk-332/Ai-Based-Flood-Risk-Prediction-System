/**
 * Geocoding API Service — OpenStreetMap Nominatim (free, no key)
 * Provides location search for villages, districts, rivers, dams, etc.
 */

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org'

const cache = new Map()
const CACHE_TTL = 10 * 60 * 1000 // 10 minutes

function getCached(key) {
  const entry = cache.get(key)
  if (entry && Date.now() - entry.timestamp < CACHE_TTL) return entry.data
  cache.delete(key)
  return null
}

function setCache(key, data) {
  cache.set(key, { data, timestamp: Date.now() })
}

// Rate limit: max 1 request per second for Nominatim
let lastRequestTime = 0

async function rateLimitedFetch(url) {
  const now = Date.now()
  const timeSinceLast = now - lastRequestTime
  if (timeSinceLast < 1100) {
    await new Promise((r) => setTimeout(r, 1100 - timeSinceLast))
  }
  lastRequestTime = Date.now()

  const res = await fetch(url, {
    headers: { 'Accept-Language': 'en', 'User-Agent': 'FloodGuard-Assam/1.0' },
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

/**
 * Search for locations by query
 * @param {string} query - Search term
 * @param {Object} options - Search options
 * @returns {Promise<Array>} Search results
 */
export async function searchLocation(query, options = {}) {
  if (!query || query.length < 2) return []

  const cacheKey = `search_${query}_${JSON.stringify(options)}`
  const cached = getCached(cacheKey)
  if (cached) return cached

  const params = new URLSearchParams({
    q: `${query} Assam India`,
    format: 'json',
    limit: options.limit || '8',
    addressdetails: '1',
    extratags: '1',
  })

  if (options.bounded) {
    // Assam bounding box
    params.set('viewbox', '89.5,24.0,97.0,28.5')
    params.set('bounded', '1')
  }

  try {
    const data = await rateLimitedFetch(`${NOMINATIM_BASE}/search?${params}`)
    const results = data.map((item) => ({
      id: item.place_id,
      name: item.display_name.split(',')[0],
      fullName: item.display_name,
      lat: parseFloat(item.lat),
      lng: parseFloat(item.lon),
      type: categorizeResult(item),
      icon: getTypeIcon(categorizeResult(item)),
      address: item.address,
      importance: item.importance,
    }))

    setCache(cacheKey, results)
    return results
  } catch {
    return searchLocally(query)
  }
}

/**
 * Reverse geocode coordinates to address
 */
export async function reverseGeocode(lat, lng) {
  const cacheKey = `reverse_${lat}_${lng}`
  const cached = getCached(cacheKey)
  if (cached) return cached

  const params = new URLSearchParams({
    lat, lon: lng, format: 'json', addressdetails: '1',
  })

  try {
    const data = await rateLimitedFetch(`${NOMINATIM_BASE}/reverse?${params}`)
    const result = {
      name: data.display_name,
      district: data.address?.county || data.address?.state_district || '',
      state: data.address?.state || '',
      country: data.address?.country || '',
      lat, lng,
    }
    setCache(cacheKey, result)
    return result
  } catch {
    return { name: 'Unknown Location', district: '', state: 'Assam', country: 'India', lat, lng }
  }
}

// Categorize search result type
function categorizeResult(item) {
  const type = item.type || ''
  const cls = item.class || ''
  if (type === 'river' || type === 'stream' || type === 'water') return 'river'
  if (type === 'dam' || type === 'weir') return 'dam'
  if (type === 'lake' || type === 'reservoir') return 'lake'
  if (cls === 'boundary' || type === 'administrative') return 'district'
  if (type === 'village' || type === 'hamlet') return 'village'
  if (type === 'city' || type === 'town') return 'city'
  if (type === 'state') return 'state'
  return 'place'
}

function getTypeIcon(type) {
  const icons = {
    river: '🏞️', dam: '🚧', lake: '💧', district: '🗺️',
    village: '🏘️', city: '🏙️', state: '📍', place: '📌',
  }
  return icons[type] || '📌'
}

/**
 * Local search fallback using Assam districts data
 */
function searchLocally(query) {
  const { districts } = require('@/data/dummyData.js')
  const q = query.toLowerCase()
  return districts
    .filter((d) => d.name.toLowerCase().includes(q) || d.river?.toLowerCase().includes(q))
    .map((d) => ({
      id: d.id,
      name: d.name,
      fullName: `${d.name}, Assam, India`,
      lat: d.lat,
      lng: d.lng,
      type: 'district',
      icon: '🗺️',
    }))
}

export default { searchLocation, reverseGeocode }
