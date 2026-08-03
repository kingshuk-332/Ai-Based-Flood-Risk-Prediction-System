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
          <h3 className="text-lg font-bold text-slate-800 dark:text-white">Live Weather Metrics</h3>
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
      bg: 'bg-orange-500/10',
    },
    {
      id: 'humidity',
      label: 'Humidity',
      value: `${weather.humidity}%`,
      subText: weather.humidity > 80 ? 'High Moisture' : 'Normal',
      icon: Droplets,
      color: '#2563EB',
      bg: 'bg-blue-500/10',
    },
    {
      id: 'rainfall',
      label: 'Rainfall',
      value: `${weather.rainfall} mm`,
      subText: weather.rainfall > 0 ? 'Active Rain' : 'No Rain',
      icon: CloudRain,
      color: '#0EA5E9',
      bg: 'bg-sky-500/10',
    },
    {
      id: 'windSpeed',
      label: 'Wind Speed',
      value: `${weather.windSpeed} km/h`,
      subText: `Gusts up to ${Math.round(weather.windGusts || weather.windSpeed)} km/h`,
      icon: Wind,
      color: '#6366F1',
      bg: 'bg-indigo-500/10',
    },
    {
      id: 'windDir',
      label: 'Wind Direction',
      value: getWindDirectionText(weather.windDirection),
      subText: `${weather.windDirection}°`,
      icon: Compass,
      color: '#8B5CF6',
      bg: 'bg-purple-500/10',
    },
    {
      id: 'cloudCover',
      label: 'Cloud Cover',
      value: `${weather.cloudCover}%`,
      subText: weather.cloudCover > 70 ? 'Overcast' : weather.cloudCover > 30 ? 'Partly Cloudy' : 'Clear',
      icon: Cloud,
      color: '#64748B',
      bg: 'bg-slate-500/10',
    },
    {
      id: 'pressure',
      label: 'Pressure',
      value: `${Math.round(weather.pressure)} hPa`,
      subText: weather.pressure < 1008 ? 'Low Pressure' : 'Normal',
      icon: Gauge,
      color: '#10B981',
      bg: 'bg-emerald-500/10',
    },
    {
      id: 'visibility',
      label: 'Visibility',
      value: `${weather.visibility} km`,
      subText: weather.visibility < 5 ? 'Poor' : 'Good',
      icon: Eye,
      color: '#14B8A6',
      bg: 'bg-teal-500/10',
    },
    {
      id: 'uvIndex',
      label: 'UV Index',
      value: weather.uvIndex != null ? Math.round(weather.uvIndex * 10) / 10 : 'N/A',
      subText: weather.uvIndex >= 6 ? 'High' : 'Moderate/Low',
      icon: Sun,
      color: '#EAB308',
      bg: 'bg-yellow-500/10',
    },
  ]

  return (
    <GlassCard className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h3 className="font-bold text-slate-800 dark:text-white">Live Weather Monitoring</h3>
          <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" /> Live (Open-Meteo)
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500">
          {secondsRemaining !== undefined && (
            <span>Next refresh in: <strong className="text-primary font-mono">{secondsRemaining}s</strong></span>
          )}
          <button
            onClick={onRefresh}
            disabled={isRefreshing}
            className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white/70 px-2.5 py-1 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-primary' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-9">
        {metrics.map((item) => (
          <div
            key={item.id}
            className="group relative flex flex-col justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-3 transition hover:border-primary/30 hover:bg-white dark:border-slate-800/80 dark:bg-slate-900/40 dark:hover:bg-slate-900/80"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${item.bg}`} style={{ color: item.color }}>
                <item.icon className="h-4 w-4" />
              </span>
            </div>
            <div>
              <p className="text-lg font-extrabold text-slate-800 dark:text-white">{item.value}</p>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">{item.label}</p>
              <p className="mt-0.5 text-[10px] text-slate-400 truncate">{item.subText}</p>
            </div>
          </div>
        ))}
      </div>
    </GlassCard>
  )
}
