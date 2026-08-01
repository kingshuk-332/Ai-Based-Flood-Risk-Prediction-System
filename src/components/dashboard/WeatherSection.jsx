import { Thermometer, Droplets, Wind, Gauge, Eye, CloudRain } from 'lucide-react'
import GlassCard from '@/components/common/GlassCard.jsx'
import { liveWeather } from '@/data/dummyData.js'

const ITEMS = [
  { key: 'temperature', label: 'Temperature', icon: Thermometer, suffix: '°C', color: '#F97316' },
  { key: 'humidity', label: 'Humidity', icon: Droplets, suffix: '%', color: '#2563EB' },
  { key: 'windSpeed', label: 'Wind Speed', icon: Wind, suffix: ' km/h', color: '#0EA5E9' },
  { key: 'pressure', label: 'Pressure', icon: Gauge, suffix: ' hPa', color: '#64748B' },
  { key: 'visibility', label: 'Visibility', icon: Eye, suffix: ' km', color: '#22C55E' },
]

export default function WeatherSection() {
  return (
    <GlassCard id="weather">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-semibold text-slate-800 dark:text-white">Live Weather</h3>
        <span className="flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          <CloudRain className="h-3.5 w-3.5" /> {liveWeather.condition}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {ITEMS.map((item) => (
          <div key={item.key} className="rounded-xl bg-slate-50 p-4 text-center dark:bg-slate-800/50">
            <item.icon className="mx-auto mb-2 h-5 w-5" style={{ color: item.color }} />
            <p className="text-lg font-bold text-slate-800 dark:text-white">
              {liveWeather[item.key]}{item.suffix}
            </p>
            <p className="text-xs text-slate-500">{item.label}</p>
          </div>
        ))}
      </div>
    </GlassCard>
  )
}
