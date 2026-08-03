import { useEffect, useState } from 'react'
import { Thermometer, Droplets, Wind, Gauge, Eye, CloudRain, AlertCircle } from 'lucide-react'
import GlassCard from '@/components/common/GlassCard.jsx'
import { liveWeather as fallbackWeather } from '@/data/dummyData.js'
import api from '@/services/api.js'

const ITEMS = [
  { key: 'temperature', label: 'Temperature', icon: Thermometer, suffix: '°C', color: '#F97316' },
  { key: 'humidity', label: 'Humidity', icon: Droplets, suffix: '%', color: '#2563EB' },
  { key: 'windSpeed', label: 'Wind Speed', icon: Wind, suffix: ' km/h', color: '#0EA5E9' },
  { key: 'pressure', label: 'Pressure', icon: Gauge, suffix: ' hPa', color: '#64748B' },
  { key: 'visibility', label: 'Visibility', icon: Eye, suffix: ' km', color: '#22C55E' },
]

export default function WeatherSection() {
  // Falls back to dummyData only if the live call fails, so the widget
  // never shows a blank state — but `isLive` tells the user which one
  // they're actually looking at.
  const [weather, setWeather] = useState(fallbackWeather)
  const [isLive, setIsLive] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => {
    let cancelled = false
    api
      .getLiveWeather()
      .then((data) => {
        if (cancelled) return
        setWeather(data)
        setIsLive(true)
      })
      .catch(() => {
        if (cancelled) return
        setError(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <GlassCard id="weather">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold text-slate-800 dark:text-white">Live Weather</h3>
          {error && (
            <span className="flex items-center gap-1 text-xs text-slate-400" title="Live weather unavailable — showing last known values">
              <AlertCircle className="h-3 w-3" /> offline
            </span>
          )}
        </div>
        <span className="flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          <CloudRain className="h-3.5 w-3.5" /> {weather.condition}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {ITEMS.map((item) => (
          <div key={item.key} className="rounded-xl bg-slate-50 p-4 text-center dark:bg-slate-800/50">
            <item.icon className="mx-auto mb-2 h-5 w-5" style={{ color: item.color }} />
            <p className="text-lg font-bold text-slate-800 dark:text-white">
              {weather[item.key] != null ? Math.round(weather[item.key] * 10) / 10 : '—'}{item.suffix}
            </p>
            <p className="text-xs text-slate-500">{item.label}</p>
          </div>
        ))}
      </div>
      {isLive && <p className="mt-3 text-[11px] text-slate-400">Live data via Open-Meteo</p>}
    </GlassCard>
  )
}
