import { useState } from 'react'
import { Calendar, Clock, CloudRain, Wind, Sun } from 'lucide-react'
import GlassCard from '@/components/common/GlassCard.jsx'

export default function WeatherForecast({ hourly = [], daily = [] }) {
  const [activeTab, setActiveTab] = useState('hourly')

  return (
    <GlassCard className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Calendar className="h-5 w-5 text-primary" />
          <h3 className="font-bold text-slate-800 dark:text-white">Multi-Horizon Weather Forecast</h3>
        </div>

        <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          <button
            onClick={() => setActiveTab('hourly')}
            className={`flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-bold transition ${
              activeTab === 'hourly'
                ? 'bg-white text-primary shadow-xs dark:bg-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
            }`}
          >
            <Clock className="h-3.5 w-3.5" /> 48-Hour
          </button>
          <button
            onClick={() => setActiveTab('daily')}
            className={`flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-bold transition ${
              activeTab === 'daily'
                ? 'bg-white text-primary shadow-xs dark:bg-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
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
                className="flex flex-col items-center justify-between min-w-[90px] rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-center transition hover:border-primary/30 hover:bg-white dark:border-slate-800/80 dark:bg-slate-900/40"
              >
                <span className="text-[11px] font-semibold text-slate-500">{timeStr}</span>
                <span className="my-2 text-2xl">{h.icon}</span>
                <span className="text-sm font-bold text-slate-800 dark:text-white">{Math.round(h.temperature)}°C</span>

                <div className="mt-2 space-y-0.5 text-[10px] text-slate-400">
                  <span className="flex items-center gap-0.5 justify-center text-blue-500 font-semibold">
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
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-7">
          {daily.map((d, i) => {
            const dateObj = new Date(d.date)
            const dayName = dateObj.toLocaleDateString([], { weekday: 'short' })
            const dateStr = dateObj.toLocaleDateString([], { month: 'short', day: 'numeric' })
            return (
              <div
                key={i}
                className="flex flex-col items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-center transition hover:border-primary/30 hover:bg-white dark:border-slate-800/80 dark:bg-slate-900/40"
              >
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-white">{dayName}</p>
                  <p className="text-[10px] text-slate-400">{dateStr}</p>
                </div>

                <span className="my-2 text-3xl">{d.icon}</span>

                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-white">
                    {Math.round(d.tempMax)}° <span className="font-normal text-slate-400 text-[11px]">{Math.round(d.tempMin)}°</span>
                  </p>
                  <p className="mt-1 text-[11px] font-semibold text-blue-500 flex items-center justify-center gap-0.5">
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
