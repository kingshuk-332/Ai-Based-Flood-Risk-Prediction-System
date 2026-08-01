import { useMemo, useState } from 'react'
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, XAxis, YAxis,
  CartesianGrid, Tooltip, PieChart, Pie, Cell,
} from 'recharts'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import DropdownFilter from '@/components/common/DropdownFilter.jsx'
import { historicalFloodEvents, rainfallComparisonByYear, districts, monthlyFloodHistory } from '@/data/dummyData.js'

const YEARS = [...new Set(historicalFloodEvents.map((e) => String(e.year)))]
const DISTRICT_NAMES = districts.map((d) => d.name)
const MONTHS = [...new Set(historicalFloodEvents.map((e) => e.month))]
const PIE_COLORS = ['#2563EB', '#3B82F6', '#0EA5E9', '#F97316', '#EF4444', '#22C55E', '#FACC15']

export default function HistoricalAnalysis() {
  const [year, setYear] = useState('')
  const [district, setDistrict] = useState('')
  const [month, setMonth] = useState('')

  const filtered = useMemo(
    () =>
      historicalFloodEvents.filter(
        (e) =>
          (year ? String(e.year) === year : true) &&
          (district ? e.district === district : true) &&
          (month ? e.month === month : true)
      ),
    [year, district, month]
  )

  return (
    <div className="container py-6" id="analytics">
      <Breadcrumbs items={[{ label: 'Historical Data' }]} />
      <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-white">Historical Flood Analysis</h1>
          <p className="text-sm text-slate-500">Explore past flood events, rainfall patterns, and economic impact.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <DropdownFilter label="All Years" value={year} onChange={setYear} options={YEARS} />
          <DropdownFilter label="All Districts" value={district} onChange={setDistrict} options={DISTRICT_NAMES} />
          <DropdownFilter label="All Months" value={month} onChange={setMonth} options={MONTHS} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassCard>
          <h3 className="mb-4 font-semibold text-slate-800 dark:text-white">Flood Frequency by Month</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={monthlyFloodHistory}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EEF2F7" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip />
              <Bar dataKey="events" fill="#2563EB" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </GlassCard>

        <GlassCard delay={0.05}>
          <h3 className="mb-4 font-semibold text-slate-800 dark:text-white">Rainfall Comparison (Yearly)</h3>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={rainfallComparisonByYear}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EEF2F7" />
              <XAxis dataKey="year" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip />
              <Line type="monotone" dataKey="rainfall" stroke="#0EA5E9" strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </GlassCard>

        <GlassCard delay={0.1}>
          <h3 className="mb-4 font-semibold text-slate-800 dark:text-white">Affected Population by Event</h3>
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie
                data={filtered.length ? filtered : historicalFloodEvents}
                dataKey="affectedPopulation"
                nameKey="district"
                innerRadius={55}
                outerRadius={85}
                paddingAngle={3}
              >
                {(filtered.length ? filtered : historicalFloodEvents).map((_, i) => (
                  <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </GlassCard>

        <GlassCard delay={0.15}>
          <h3 className="mb-4 font-semibold text-slate-800 dark:text-white">Economic Loss (₹ Crore)</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={filtered.length ? filtered : historicalFloodEvents}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EEF2F7" />
              <XAxis dataKey="district" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip />
              <Bar dataKey="economicLoss" fill="#F97316" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </GlassCard>
      </div>

      <GlassCard delay={0.2} className="mt-4">
        <h3 className="mb-4 font-semibold text-slate-800 dark:text-white">Flood Timeline</h3>
        <div className="space-y-4 border-l-2 border-primary/20 pl-5">
          {filtered.length ? filtered.map((e, i) => (
            <div key={i} className="relative">
              <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full bg-primary" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{e.month} {e.year} — {e.district}</p>
              <p className="text-xs text-slate-500">{e.affectedPopulation.toLocaleString()} people affected · ₹{e.economicLoss} Cr economic loss</p>
            </div>
          )) : <p className="text-sm text-slate-400">No events match the selected filters.</p>}
        </div>
      </GlassCard>
    </div>
  )
}
