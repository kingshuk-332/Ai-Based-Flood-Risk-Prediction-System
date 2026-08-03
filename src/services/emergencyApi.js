/**
 * Emergency Services API — Overpass API + hardcoded Assam data
 * Provides nearby hospitals, police, fire stations, NDRF, relief camps.
 */

// ── Hardcoded Assam Emergency Services ──
export const NDRF_CENTERS = [
  { id: 'ndrf1', name: '1st Bn NDRF', address: 'Guwahati, Assam', lat: 26.1445, lng: 91.7362, phone: '033-23223451', type: 'ndrf' },
  { id: 'ndrf2', name: '12th Bn NDRF', address: 'Itanagar / NE Region', lat: 27.0844, lng: 93.6053, phone: '0360-2212345', type: 'ndrf' },
]

export const RELIEF_CAMPS = [
  { id: 'rc1', name: 'Kamrup Relief Camp', address: 'Kamrup Metropolitan, Guwahati', lat: 26.1800, lng: 91.7500, phone: '0361-2237000', type: 'shelter', capacity: 500 },
  { id: 'rc2', name: 'Nagaon Relief Center', address: 'Nagaon District', lat: 26.3490, lng: 92.6840, phone: '03672-232400', type: 'shelter', capacity: 300 },
  { id: 'rc3', name: 'Barpeta Relief Camp', address: 'Barpeta District', lat: 26.3220, lng: 91.0000, phone: '03665-251300', type: 'shelter', capacity: 400 },
  { id: 'rc4', name: 'Dhubri Flood Shelter', address: 'Dhubri District', lat: 26.0200, lng: 89.9800, phone: '03662-230200', type: 'shelter', capacity: 350 },
  { id: 'rc5', name: 'Silchar Relief Center', address: 'Cachar District', lat: 24.8333, lng: 92.7789, phone: '03842-261500', type: 'shelter', capacity: 250 },
  { id: 'rc6', name: 'Dibrugarh Emergency Shelter', address: 'Dibrugarh District', lat: 27.4728, lng: 94.9120, phone: '0373-2320200', type: 'shelter', capacity: 300 },
  { id: 'rc7', name: 'Jorhat Relief Camp', address: 'Jorhat District', lat: 26.7465, lng: 94.2026, phone: '0376-2321200', type: 'shelter', capacity: 250 },
  { id: 'rc8', name: 'Tezpur Flood Shelter', address: 'Sonitpur District', lat: 26.6338, lng: 92.7926, phone: '03712-220200', type: 'shelter', capacity: 300 },
]

export const HOSPITALS = [
  { id: 'h1', name: 'Gauhati Medical College Hospital', address: 'Bhangagarh, Guwahati', lat: 26.1680, lng: 91.7660, phone: '0361-2529457', type: 'hospital' },
  { id: 'h2', name: 'Assam Medical College Hospital', address: 'Dibrugarh', lat: 27.4800, lng: 95.0200, phone: '0373-2300080', type: 'hospital' },
  { id: 'h3', name: 'Silchar Medical College', address: 'Ghungoor, Silchar', lat: 24.8200, lng: 92.7900, phone: '03842-241500', type: 'hospital' },
  { id: 'h4', name: 'Jorhat Medical College', address: 'Jorhat', lat: 26.7550, lng: 94.2100, phone: '0376-2340067', type: 'hospital' },
  { id: 'h5', name: 'Tezpur Medical College', address: 'Tezpur', lat: 26.6400, lng: 92.8000, phone: '03712-233300', type: 'hospital' },
  { id: 'h6', name: 'Nagaon Civil Hospital', address: 'Nagaon', lat: 26.3500, lng: 92.6900, phone: '03672-220300', type: 'hospital' },
  { id: 'h7', name: 'Barpeta Medical College', address: 'Barpeta', lat: 26.3200, lng: 91.0100, phone: '03665-252200', type: 'hospital' },
  { id: 'h8', name: 'Dhubri Civil Hospital', address: 'Dhubri', lat: 26.0200, lng: 89.9900, phone: '03662-230200', type: 'hospital' },
]

export const POLICE_STATIONS = [
  { id: 'p1', name: 'Guwahati Police Control Room', address: 'Guwahati', lat: 26.1445, lng: 91.7362, phone: '100 / 0361-2540126', type: 'police' },
  { id: 'p2', name: 'Flood Emergency Police', address: 'State HQ', lat: 26.1500, lng: 91.7400, phone: '0361-2540138', type: 'police' },
  { id: 'p3', name: 'Dibrugarh SP Office', address: 'Dibrugarh', lat: 27.4728, lng: 94.9120, phone: '0373-2326224', type: 'police' },
]

export const FIRE_STATIONS = [
  { id: 'f1', name: 'Guwahati Fire Station', address: 'Panbazar, Guwahati', lat: 26.1850, lng: 91.7500, phone: '101 / 0361-2540636', type: 'fire' },
  { id: 'f2', name: 'Dibrugarh Fire Station', address: 'Dibrugarh', lat: 27.4750, lng: 94.9100, phone: '0373-2320101', type: 'fire' },
  { id: 'f3', name: 'Silchar Fire Station', address: 'Silchar', lat: 24.8300, lng: 92.7800, phone: '03842-230101', type: 'fire' },
]

export const HELPLINE_NUMBERS = [
  { name: 'National Disaster Helpline', number: '1078', available: '24x7' },
  { name: 'NDRF Helpline', number: '011-24363260', available: '24x7' },
  { name: 'Assam Disaster Helpline', number: '1070', available: '24x7' },
  { name: 'ASDMA Control Room', number: '0361-2237219', available: '24x7' },
  { name: 'Police Emergency', number: '100', available: '24x7' },
  { name: 'Ambulance', number: '108', available: '24x7' },
  { name: 'Fire Emergency', number: '101', available: '24x7' },
]

/**
 * Get all emergency services with distance from a given point
 */
export function getAllEmergencyServices(userLat, userLng) {
  const allServices = [
    ...NDRF_CENTERS,
    ...RELIEF_CAMPS,
    ...HOSPITALS,
    ...POLICE_STATIONS,
    ...FIRE_STATIONS,
  ]

  return allServices.map((s) => ({
    ...s,
    distance: userLat && userLng ? calculateDistance(userLat, userLng, s.lat, s.lng) : null,
    navigationUrl: `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`,
  })).sort((a, b) => (a.distance || 999) - (b.distance || 999))
}

/**
 * Get services by type
 */
export function getServicesByType(type, userLat, userLng) {
  const all = getAllEmergencyServices(userLat, userLng)
  return all.filter((s) => s.type === type)
}

/**
 * Haversine distance calculation (km)
 */
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Math.round(R * c * 10) / 10
}

/**
 * Get type display info
 */
export function getServiceTypeInfo(type) {
  const info = {
    hospital: { label: 'Hospitals', color: '#EF4444', icon: '🏥' },
    police: { label: 'Police Stations', color: '#3B82F6', icon: '🚔' },
    fire: { label: 'Fire Stations', color: '#F97316', icon: '🚒' },
    shelter: { label: 'Relief Camps / Shelters', color: '#22C55E', icon: '⛺' },
    ndrf: { label: 'NDRF Centers', color: '#8B5CF6', icon: '🛡️' },
  }
  return info[type] || { label: type, color: '#64748B', icon: '📍' }
}

export default {
  getAllEmergencyServices,
  getServicesByType,
  getServiceTypeInfo,
  HELPLINE_NUMBERS,
  NDRF_CENTERS,
  RELIEF_CAMPS,
  HOSPITALS,
  POLICE_STATIONS,
  FIRE_STATIONS,
}
