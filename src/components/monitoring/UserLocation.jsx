import { useState, useEffect } from 'react'
import { MapPin, Navigation, Waves, Home, ShieldAlert, Thermometer, CloudRain } from 'lucide-react'
import GlassCard from '@/components/common/GlassCard.jsx'
import RiskBadge from '@/components/common/RiskBadge.jsx'
import { RIVER_STATIONS } from '@/services/riverApi.js'
import { RELIEF_CAMPS } from '@/services/emergencyApi.js'

export default function UserLocation({ location, weather }) {
  const [nearestRiver, setNearestRiver] = useState(null)
  const [nearestShelter, setNearestShelter] = useState(null)

  useEffect(() => {
    if (!location || !location.lat || !location.lng) return

    // Calculate nearest river station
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

    // Calculate nearest relief camp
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

  // Assess risk at user location based on weather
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
    <GlassCard className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MapPin className="h-5 w-5 text-red-500 animate-pulse" />
          <h3 className="font-bold text-slate-800 dark:text-white">Your Live Location Overview</h3>
        </div>

        <RiskBadge level={currentRisk} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Coordinates */}
        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800/80 dark:bg-slate-900/40">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
            <Navigation className="h-3.5 w-3.5 text-primary" /> Coordinates
          </div>
          <p className="text-base font-extrabold text-slate-800 dark:text-white">
            {location?.lat?.toFixed(4)}°, {location?.lng?.toFixed(4)}°
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">{location?.name || 'Guwahati Region'}</p>
        </div>

        {/* Nearest River */}
        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800/80 dark:bg-slate-900/40">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
            <Waves className="h-3.5 w-3.5 text-sky-500" /> Nearest River Gauge
          </div>
          <p className="text-sm font-bold text-slate-800 dark:text-white truncate">
            {nearestRiver?.name || 'Brahmaputra at Guwahati'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {nearestRiver?.distance ? `${nearestRiver.distance} km away` : '1.2 km away'}
          </p>
        </div>

        {/* Nearest Shelter */}
        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800/80 dark:bg-slate-900/40">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
            <Home className="h-3.5 w-3.5 text-emerald-500" /> Nearest Evacuation Shelter
          </div>
          <p className="text-sm font-bold text-slate-800 dark:text-white truncate">
            {nearestShelter?.name || 'Kamrup Relief Camp'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {nearestShelter?.distance ? `${nearestShelter.distance} km away` : '2.4 km away'}
          </p>
        </div>

        {/* Current Local Weather */}
        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800/80 dark:bg-slate-900/40">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
            <Thermometer className="h-3.5 w-3.5 text-orange-500" /> Local Conditions
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-base font-extrabold text-slate-800 dark:text-white">
              {weather?.temperature ? `${Math.round(weather.temperature)}°C` : '28°C'}
            </span>
            <span className="text-xs font-medium text-slate-500">{weather?.condition || 'Partly Cloudy'}</span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Rainfall: {weather?.rainfall || 0} mm/h
          </p>
        </div>
      </div>
    </GlassCard>
  )
}
