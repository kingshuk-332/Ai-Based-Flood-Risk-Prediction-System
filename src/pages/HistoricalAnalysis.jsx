import { useMemo, useState } from 'react'
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, AreaChart, Area, XAxis, YAxis,
  CartesianGrid, Tooltip, PieChart, Pie, Cell,
} from 'recharts'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import DropdownFilter from '@/components/common/DropdownFilter.jsx'
import PageTransition from '@/components/common/PageTransition.jsx'
import HistoricalTimeline from '@/components/monitoring/HistoricalTimeline.jsx'
import { historicalFloodEvents, rainfallComparisonByYear, districts, monthlyFloodHistory } from '@/data/dummyData.js'
import { useLanguage } from '@/context/LanguageContext.jsx'
import { CHART_THEME } from '@/theme/ecoTheme.js'

const YEARS = [...new Set(historicalFloodEvents.map((e) => String(e.year)))]
const DISTRICT_NAMES = districts.map((d) => d.name)
const MONTHS = [...new Set(historicalFloodEvents.map((e) => e.month))]
const PIE_COLORS = ['#06B6D4', '#0EA5E9', '#F97316', '#10B981', '#FACC15', '#818CF8', '#EC4899']

function CustomTooltip({ active, payload, label, unit = '' }) {
  if (active && payload && payload.length) {
    return (
      <div className="rounded-xl border border-eco-border bg-eco-surface/95 backdrop-blur-md p-2.5 shadow-xl text-xs text-eco-text">
        <p className="font-semibold text-eco-muted mb-0.5">{label}</p>
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: payload[0].fill || payload[0].color || '#06B6D4' }} />
          <span className="font-mono tabular-nums font-bold text-sm text-eco-text">
            {payload[0].value} {unit}
          </span>
        </div>
      </div>
    )
  }
  return null
}

export default function HistoricalAnalysis() {
  const { t } = useLanguage()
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
    <PageTransition className="container py-6 space-y-6" id="analytics">
      <Breadcrumbs items={[{ label: 'Historical Analytics' }]} />
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end border-b border-eco-border pb-4">
        <div>
          <span className="text-[10px] font-bold tracking-wider uppercase text-eco-primary font-mono">
            Decadal Hydrological Archive
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-eco-text tracking-tight">
            {t('historicalTitle') || 'Historical Inundation Analytics'}
          </h1>
          <p className="text-xs sm:text-sm text-eco-muted mt-0.5">
            {t('historicalSubtitle') || 'Decadal flood pattern records, loss estimation & climate variance.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <DropdownFilter label="All Years" value={year} onChange={setYear} options={YEARS} />
          <DropdownFilter label="All Districts" value={district} onChange={setDistrict} options={DISTRICT_NAMES} />
          <DropdownFilter label="All Months" value={month} onChange={setMonth} options={MONTHS} />
        </div>
      </div>

      {/* Detailed Historical Flood Disaster Timeline */}
      <HistoricalTimeline />

      {/* Analytics Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* 1. Monthly Inundation Bar Chart */}
        <GlassCard className="p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-eco-border pb-2">
            <h3 className="font-bold text-eco-text text-sm">{t('floodFrequencyByMonth') || 'Monsoon Inundation Frequency by Month'}</h3>
            <span className="text-[10px] font-mono text-eco-muted uppercase tracking-wider">Events</span>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyFloodHistory}>
                <defs>
                  <linearGradient id="histBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#06B6D4" stopOpacity={0.9} />
                    <stop offset="100%" stopColor="#06B6D4" stopOpacity={0.4} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#0B5A47" opacity={0.4} />
                <XAxis dataKey="month" stroke={CHART_THEME.axisColor} fontSize={11} tickLine={false} />
                <YAxis stroke={CHART_THEME.axisColor} fontSize={11} tickLine={false} />
                <Tooltip content={<CustomTooltip unit="events" />} />
                <Bar dataKey="events" fill="url(#histBarGrad)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        {/* 2. Annual Basin Rainfall Area Chart with Gradient */}
        <GlassCard delay={0.05} className="p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-eco-border pb-2">
            <h3 className="font-bold text-eco-text text-sm">Annual Basin Rainfall Volume (mm)</h3>
            <span className="text-[10px] font-mono text-eco-muted uppercase tracking-wider">Historical Trend</span>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={rainfallComparisonByYear}>
                <defs>
                  <linearGradient id="histRainGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0EA5E9" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#0EA5E9" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#0B5A47" opacity={0.4} />
                <XAxis dataKey="year" stroke={CHART_THEME.axisColor} fontSize={11} tickLine={false} />
                <YAxis stroke={CHART_THEME.axisColor} fontSize={11} tickLine={false} />
                <Tooltip content={<CustomTooltip unit="mm" />} />
                <Area type="monotone" dataKey="rainfall" stroke="#0EA5E9" strokeWidth={2.5} fill="url(#histRainGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        {/* 3. Affected Population Pie Chart */}
        <GlassCard delay={0.1} className="p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-eco-border pb-2">
            <h3 className="font-bold text-eco-text text-sm">{t('affectedPopulationByEvent') || 'Population Impact by Flood Event'}</h3>
            <span className="text-[10px] font-mono text-eco-muted uppercase tracking-wider">Demographics</span>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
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
                <Tooltip
                  contentStyle={{ backgroundColor: '#06382C', borderColor: '#0B5A47', borderRadius: '14px', color: '#E2E8F0', fontSize: '12px' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        {/* 4. Estimated Economic Loss */}
        <GlassCard delay={0.15} className="p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-eco-border pb-2">
            <h3 className="font-bold text-eco-text text-sm">Estimated Economic Damage (₹ Crore)</h3>
            <span className="text-[10px] font-mono text-eco-coral uppercase tracking-wider">Fiscal Loss</span>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={filtered.length ? filtered : historicalFloodEvents}>
                <defs>
                  <linearGradient id="histCoralGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F97316" stopOpacity={0.9} />
                    <stop offset="100%" stopColor="#F97316" stopOpacity={0.4} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#0B5A47" opacity={0.4} />
                <XAxis dataKey="district" stroke={CHART_THEME.axisColor} fontSize={10} tickLine={false} />
                <YAxis stroke={CHART_THEME.axisColor} fontSize={11} tickLine={false} />
                <Tooltip content={<CustomTooltip unit="₹ Cr" />} />
                <Bar dataKey="economicLoss" fill="url(#histCoralGrad)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>
      </div>
    </PageTransition>
  )
}
