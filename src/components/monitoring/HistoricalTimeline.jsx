import { useState } from 'react'
import { Calendar, Users, AlertTriangle, IndianRupee, MapPin } from 'lucide-react'
import GlassCard from '@/components/common/GlassCard.jsx'
import { DETAILED_HISTORICAL_FLOODS, HISTORICAL_SUMMARY } from '@/data/historicalFloods.js'

export default function HistoricalTimeline() {
  const [selectedYear, setSelectedYear] = useState('all')

  const filteredFloods = selectedYear === 'all'
    ? DETAILED_HISTORICAL_FLOODS
    : DETAILED_HISTORICAL_FLOODS.filter((f) => String(f.year) === selectedYear)

  const years = ['all', ...DETAILED_HISTORICAL_FLOODS.map((f) => String(f.year))]

  return (
    <GlassCard className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-800 dark:text-white text-lg">Historical Assam Flood Disaster Timeline</h3>
          <p className="text-xs text-slate-500">Interactive historical records, damage statistics &amp; event impact</p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs text-slate-400 font-medium">Select Year:</span>
          <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {years.map((y) => (
              <button
                key={y}
                onClick={() => setSelectedYear(y)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold capitalize transition ${
                  selectedYear === y
                    ? 'bg-white text-primary shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                }`}
              >
                {y}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {filteredFloods.map((item) => (
          <div
            key={item.year}
            className="relative flex flex-col gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 transition hover:border-primary/30 hover:bg-white dark:border-slate-800/80 dark:bg-slate-900/40"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary font-black text-sm">
                  {item.year}
                </span>
                <div>
                  <h4 className="font-bold text-slate-800 dark:text-white text-sm">
                    {item.month} {item.year} Flood Wave
                  </h4>
                  <p className="text-xs text-slate-400">Severity: <strong className="text-red-500">{item.severity}</strong></p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <span className="flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-blue-500" /> {(item.affectedPopulation / 100000).toFixed(1)} Lakh People
                </span>
                <span className="flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5 text-red-500" /> {item.humanCasualties} Deaths
                </span>
                <span className="flex items-center gap-1">
                  <IndianRupee className="h-3.5 w-3.5 text-emerald-500" /> ₹{item.economicLossCr.toLocaleString()} Cr Loss
                </span>
              </div>
            </div>

            {/* Event Details */}
            <div>
              <p className="text-xs font-semibold text-slate-500 mb-1.5 flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-red-500" /> Affected Districts:
              </p>
              <div className="flex flex-wrap gap-1.5 mb-3">
                {item.affectedDistricts.map((d, idx) => (
                  <span
                    key={idx}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {d}
                  </span>
                ))}
              </div>

              <div className="space-y-1 rounded-xl bg-white/60 p-3 text-xs text-slate-600 dark:bg-slate-900/60 dark:text-slate-300">
                {item.keyEvents.map((evt, idx) => (
                  <p key={idx} className="flex items-start gap-1.5">
                    <span className="mt-1 h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
                    <span>{evt}</span>
                  </p>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </GlassCard>
  )
}
