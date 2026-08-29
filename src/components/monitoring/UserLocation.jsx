import { useState, useEffect } from 'react'
import { MapPin, Navigation, Waves, Home, Thermometer } from 'lucide-react'
import GlassCard from '@/components/common/GlassCard.jsx'
import RiskBadge from '@/components/common/RiskBadge.jsx'
import { RIVER_STATIONS } from '@/services/riverApi.js'
import { RELIEF_CAMPS } from '@/services/emergencyApi.js'

export default function UserLocation({ location, weather }) {
  const [nearestRiver, setNearestRiver] = useState(null)
  const [nearestShelter, setNearestShelter] = useState(null)

  useEffect(() => {
    if (!location || !location.lat || !location.lng) return

    let minRiverDist = Infinity
    let closestRiver = null
    RIVER_STATIONS.forEach((r) => {
      const d = calculateDistance(location.lat, location.lng, r.lat, r.lng)
      if (d < minRiverDist) {
        minRiverDist = d
        closestRiver = { ...r, distance: d }
      }
    })
    setNearestRiver(closestRiver)

    let minShelterDist = Infinity
    let closestShelter = null
    RELIEF_CAMPS.forEach((s) => {
      const d = calculateDistance(location.lat, location.lng, s.lat, s.lng)
      if (d < minShelterDist) {
        minShelterDist = d
        closestShelter = { ...s, distance: d }
      }
    })
    setNearestShelter(closestShelter)
  }, [location])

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

  const assessUserRisk = () => {
    if (!weather) return 'safe'
    const rain = weather.rainfall || 0
    if (rain >= 60) return 'extreme'
    if (rain >= 30) return 'high'
    if (rain >= 10) return 'moderate'
    return 'safe'
  }

  const currentRisk = assessUserRisk()

  return (
    <GlassCard className="p-5 space-y-4">
      <div className="flex items-center justify-between border-b border-eco-border pb-3">
        <div className="flex items-center gap-2">
          <MapPin className="h-5 w-5 text-eco-coral animate-pulse" />
          <h3 className="font-bold text-eco-text text-sm">Your Live Spatial Telemetry Overview</h3>
        </div>

        <RiskBadge level={currentRisk} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Coordinates */}
        <div className="rounded-xl border border-eco-border bg-eco-bg/60 p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-eco-muted">
            <Navigation className="h-3.5 w-3.5 text-eco-primary" /> GPS Coordinates
          </div>
          <p className="text-base font-extrabold font-mono text-eco-text">
            {location?.lat?.toFixed(4)}°, {location?.lng?.toFixed(4)}°
          </p>
          <p className="text-[10px] font-mono text-eco-muted">{location?.name || 'Guwahati Sector'}</p>
        </div>

        {/* Nearest River */}
        <div className="rounded-xl border border-eco-border bg-eco-bg/60 p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-eco-muted">
            <Waves className="h-3.5 w-3.5 text-sky-400" /> Nearest Gauge Station
          </div>
          <p className="text-sm font-bold text-eco-text truncate">
            {nearestRiver?.name || 'Brahmaputra at Guwahati'}
          </p>
          <p className="text-[10px] font-mono text-eco-muted">
            {nearestRiver?.distance ? `${nearestRiver.distance} km away` : '1.2 km away'}
          </p>
        </div>

        {/* Nearest Shelter */}
        <div className="rounded-xl border border-eco-border bg-eco-bg/60 p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-eco-muted">
            <Home className="h-3.5 w-3.5 text-emerald-400" /> Emergency Shelter
          </div>
          <p className="text-sm font-bold text-eco-text truncate">
            {nearestShelter?.name || 'Kamrup Relief Station'}
          </p>
          <p className="text-[10px] font-mono text-eco-muted">
            {nearestShelter?.distance ? `${nearestShelter.distance} km away` : '2.4 km away'}
          </p>
        </div>

        {/* Current Local Weather */}
        <div className="rounded-xl border border-eco-border bg-eco-bg/60 p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-eco-muted">
            <Thermometer className="h-3.5 w-3.5 text-eco-coral" /> Local Precipitation
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-base font-extrabold font-mono text-eco-text">
              {weather?.temperature ? `${Math.round(weather.temperature)}°C` : '28°C'}
            </span>
            <span className="text-xs font-medium text-eco-muted">{weather?.condition || 'Partly Cloudy'}</span>
          </div>
          <p className="text-[10px] font-mono text-eco-muted">
            Intensity: {weather?.rainfall || 0} mm/h
          </p>
        </div>
      </div>
    </GlassCard>
  )
}
