import {
  ResponsiveContainer, LineChart, Line, AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts'
import GlassCard from '@/components/common/GlassCard.jsx'
import { rainfallTrend, riverLevelTrend, floodProbabilityTrend, monthlyFloodHistory } from '@/data/dummyData.js'

const tooltipStyle = {
  borderRadius: 12,
  border: '1px solid #E2E8F0',
  boxShadow: '0 8px 24px rgba(0,0,0,0.08)',
  fontSize: 12,
}

export default function ChartsSection() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <GlassCard>
        <h3 className="mb-4 font-semibold text-slate-800 dark:text-white">Rainfall Trend (7 days)</h3>
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={rainfallTrend}>
            <defs>
              <linearGradient id="rainGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563EB" stopOpacity={0.35} />
                <stop offset="100%" stopColor="#2563EB" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EEF2F7" />
            <XAxis dataKey="day" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={tooltipStyle} />
            <Area type="monotone" dataKey="rainfall" stroke="#2563EB" strokeWidth={2.5} fill="url(#rainGrad)" name="Rainfall (mm)" />
          </AreaChart>
        </ResponsiveContainer>
      </GlassCard>

      <GlassCard delay={0.05}>
        <h3 className="mb-4 font-semibold text-slate-800 dark:text-white">River Level Trend (7 days)</h3>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={riverLevelTrend}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EEF2F7" />
            <XAxis dataKey="day" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={tooltipStyle} />
            <Line type="monotone" dataKey="level" stroke="#0EA5E9" strokeWidth={2.5} dot={{ r: 3 }} name="Level (m)" />
          </LineChart>
        </ResponsiveContainer>
      </GlassCard>

      <GlassCard delay={0.1}>
        <h3 className="mb-4 font-semibold text-slate-800 dark:text-white">Flood Probability Trend</h3>
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={floodProbabilityTrend}>
            <defs>
              <linearGradient id="probGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#EF4444" stopOpacity={0.35} />
                <stop offset="100%" stopColor="#EF4444" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EEF2F7" />
            <XAxis dataKey="day" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={tooltipStyle} />
            <Area type="monotone" dataKey="probability" stroke="#EF4444" strokeWidth={2.5} fill="url(#probGrad)" name="Probability (%)" />
          </AreaChart>
        </ResponsiveContainer>
      </GlassCard>

      <GlassCard delay={0.15}>
        <h3 className="mb-4 font-semibold text-slate-800 dark:text-white">Monthly Flood History</h3>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={monthlyFloodHistory}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EEF2F7" />
            <XAxis dataKey="month" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar dataKey="events" fill="#3B82F6" radius={[6, 6, 0, 0]} name="Flood events" />
          </BarChart>
        </ResponsiveContainer>
      </GlassCard>
    </div>
  )
}
