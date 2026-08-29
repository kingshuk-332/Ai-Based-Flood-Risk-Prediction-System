import { useState } from 'react'
import { Calendar, Clock, CloudRain, Wind } from 'lucide-react'
import GlassCard from '@/components/common/GlassCard.jsx'

export default function WeatherForecast({ hourly = [], daily = [] }) {
  const [activeTab, setActiveTab] = useState('hourly')

  return (
    <GlassCard className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-eco-border pb-3">
        <div className="flex items-center gap-2">
          <Calendar className="h-5 w-5 text-eco-primary" />
          <h3 className="font-bold text-eco-text text-sm">Multi-Horizon Precipitation &amp; Weather Forecast</h3>
        </div>

        <div className="flex rounded-xl bg-eco-bg border border-eco-border p-1">
          <button
            onClick={() => setActiveTab('hourly')}
            className={`flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-mono font-bold transition ${
              activeTab === 'hourly'
                ? 'bg-eco-primary text-white shadow-eco-glow'
                : 'text-eco-muted hover:text-eco-text'
            }`}
          >
            <Clock className="h-3.5 w-3.5" /> 48-Hour
          </button>
          <button
            onClick={() => setActiveTab('daily')}
            className={`flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-mono font-bold transition ${
              activeTab === 'daily'
                ? 'bg-eco-primary text-white shadow-eco-glow'
                : 'text-eco-muted hover:text-eco-text'
            }`}
          >
            <Calendar className="h-3.5 w-3.5" /> 7-Day
          </button>
        </div>
      </div>

      {activeTab === 'hourly' ? (
        <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-thin">
          {hourly.slice(0, 24).map((h, i) => {
            const dateObj = new Date(h.time)
            const timeStr = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            return (
              <div
                key={i}
                className="flex flex-col items-center justify-between min-w-[95px] rounded-xl border border-eco-border bg-eco-bg/60 p-3 text-center transition hover:border-eco-primary/40 hover:bg-eco-surface-light"
              >
                <span className="text-[10px] font-mono font-semibold text-eco-muted">{timeStr}</span>
                <span className="my-2 text-2xl">{h.icon}</span>
                <span className="text-sm font-bold font-mono text-eco-text">{Math.round(h.temperature)}°C</span>

                <div className="mt-2 space-y-0.5 text-[10px] font-mono text-eco-muted">
                  <span className="flex items-center gap-0.5 justify-center text-eco-primary font-semibold">
                    <CloudRain className="h-2.5 w-2.5" /> {h.precipProbability}%
                  </span>
                  <span className="flex items-center gap-0.5 justify-center">
                    <Wind className="h-2.5 w-2.5" /> {Math.round(h.windSpeed)} km/h
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
          {daily.map((d, i) => {
            const dateObj = new Date(d.date)
            const dayName = dateObj.toLocaleDateString([], { weekday: 'short' })
            const dateStr = dateObj.toLocaleDateString([], { month: 'short', day: 'numeric' })
            return (
              <div
                key={i}
                className="flex flex-col items-center justify-between rounded-xl border border-eco-border bg-eco-bg/60 p-3 text-center transition hover:border-eco-primary/40 hover:bg-eco-surface-light"
              >
                <div>
                  <p className="text-xs font-bold text-eco-text">{dayName}</p>
                  <p className="text-[10px] font-mono text-eco-muted">{dateStr}</p>
                </div>

                <span className="my-2 text-3xl">{d.icon}</span>

                <div>
                  <p className="text-xs font-bold font-mono text-eco-text">
                    {Math.round(d.tempMax)}° <span className="font-normal text-eco-muted text-[10px]">{Math.round(d.tempMin)}°</span>
                  </p>
                  <p className="mt-1 text-[11px] font-mono font-semibold text-eco-primary flex items-center justify-center gap-0.5">
                    <CloudRain className="h-3 w-3" /> {d.precipProbability}%
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </GlassCard>
  )
}
