import {
  Thermometer, Droplets, CloudRain, Wind, Compass, Cloud,
  Gauge, Eye, Sun, RefreshCw, AlertCircle
} from 'lucide-react'
import GlassCard from '@/components/common/GlassCard.jsx'
import { getWindDirectionText } from '@/services/weatherApi.js'

export default function WeatherDashboard({ weather, secondsRemaining, isRefreshing, onRefresh }) {
  if (!weather) {
    return (
      <GlassCard className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-eco-text">Live Weather Metrics</h3>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-9">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="skeleton h-24 w-full rounded-xl" />
          ))}
        </div>
      </GlassCard>
    )
  }

  const metrics = [
    {
      id: 'temp',
      label: 'Temperature',
      value: `${Math.round(weather.temperature * 10) / 10}°C`,
      subText: `Feels like ${Math.round(weather.feelsLike)}°C`,
      icon: Thermometer,
      color: '#F97316',
      bg: 'bg-eco-coral/15',
    },
    {
      id: 'humidity',
      label: 'Humidity',
      value: `${weather.humidity}%`,
      subText: weather.humidity > 80 ? 'High Moisture' : 'Normal',
      icon: Droplets,
      color: '#06B6D4',
      bg: 'bg-eco-primary/15',
    },
    {
      id: 'rainfall',
      label: 'Rainfall',
      value: `${weather.rainfall} mm`,
      subText: weather.rainfall > 0 ? 'Active Rain' : 'No Rain',
      icon: CloudRain,
      color: '#0EA5E9',
      bg: 'bg-sky-500/15',
    },
    {
      id: 'windSpeed',
      label: 'Wind Speed',
      value: `${weather.windSpeed} km/h`,
      subText: `Gusts up to ${Math.round(weather.windGusts || weather.windSpeed)} km/h`,
      icon: Wind,
      color: '#818CF8',
      bg: 'bg-indigo-500/15',
    },
    {
      id: 'windDir',
      label: 'Wind Direction',
      value: getWindDirectionText(weather.windDirection),
      subText: `${weather.windDirection}°`,
      icon: Compass,
      color: '#A78BFA',
      bg: 'bg-purple-500/15',
    },
    {
      id: 'cloudCover',
      label: 'Cloud Cover',
      value: `${weather.cloudCover}%`,
      subText: weather.cloudCover > 70 ? 'Overcast' : weather.cloudCover > 30 ? 'Partly Cloudy' : 'Clear',
      icon: Cloud,
      color: '#94A3B8',
      bg: 'bg-slate-500/15',
    },
    {
      id: 'pressure',
      label: 'Pressure',
      value: `${Math.round(weather.pressure)} hPa`,
      subText: weather.pressure < 1008 ? 'Low Pressure' : 'Normal',
      icon: Gauge,
      color: '#10B981',
      bg: 'bg-emerald-500/15',
    },
    {
      id: 'visibility',
      label: 'Visibility',
      value: `${weather.visibility} km`,
      subText: weather.visibility < 5 ? 'Poor' : 'Good',
      icon: Eye,
      color: '#14B8A6',
      bg: 'bg-teal-500/15',
    },
    {
      id: 'uvIndex',
      label: 'UV Index',
      value: weather.uvIndex != null ? Math.round(weather.uvIndex * 10) / 10 : 'N/A',
      subText: weather.uvIndex >= 6 ? 'High' : 'Moderate/Low',
      icon: Sun,
      color: '#FACC15',
      bg: 'bg-yellow-500/15',
    },
  ]

  return (
    <GlassCard className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-eco-border pb-3">
        <div className="flex items-center gap-2.5">
          <h3 className="font-bold text-eco-text text-sm">Live Atmospheric &amp; Catchment Telemetry</h3>
          {weather.isLive === false ? (
            <span
              title={weather.reason || 'Fallback weather telemetry'}
              className="flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/40 px-2.5 py-0.5 text-xs font-bold text-amber-300"
            >
              <AlertCircle className="h-3.5 w-3.5 text-amber-400" />
              <span>NOT LIVE / Fallback{weather.reason ? ` (${weather.reason})` : ''}</span>
            </span>
          ) : (
            <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-xs font-semibold text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" /> Live IMD / Open-Meteo
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs text-eco-muted font-mono">
          {secondsRemaining !== undefined && (
            <span>Refresh cycle: <strong className="text-eco-primary font-bold">{secondsRemaining}s</strong></span>
          )}
          <button
            onClick={onRefresh}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 rounded-lg border border-eco-border bg-eco-surface px-2.5 py-1 text-eco-text hover:bg-eco-surface-light hover:text-eco-primary transition"
          >
            <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin text-eco-primary' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-9">
        {metrics.map((item) => (
          <div
            key={item.id}
            className="flex flex-col justify-between rounded-xl border border-eco-border bg-eco-bg/60 p-3 transition hover:border-eco-primary/40 hover:bg-eco-surface-light"
          >
            <div className="mb-2 flex items-center justify-between">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-lg ${item.bg}`}
                style={{ color: item.color }}
              >
                <item.icon className="h-4 w-4" />
              </span>
            </div>
            <div>
              <p className="text-lg font-extrabold font-mono text-eco-text">{item.value}</p>
              <p className="text-[11px] font-semibold text-eco-muted truncate">{item.label}</p>
              <p className="mt-0.5 text-[9px] text-eco-muted/70 truncate">{item.subText}</p>
            </div>
          </div>
        ))}
      </div>
    </GlassCard>
  )
}
