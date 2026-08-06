import { useEffect, useState } from 'react'
import { CloudRain, Waves, TrendingUp, CloudLightning } from 'lucide-react'
import { ResponsiveContainer, AreaChart, Area } from 'recharts'
import GlassCard from '@/components/common/GlassCard.jsx'
import RiskBadge from '@/components/common/RiskBadge.jsx'
import { topMetrics as fallbackMetrics } from '@/data/dummyData.js'
import api from '@/services/api.js'

const CARDS = [
  { key: 'currentRainfall', label: 'Current Rainfall', icon: CloudRain, color: '#2563EB' },
  { key: 'riverWaterLevel', label: 'River Water Level', icon: Waves, color: '#0EA5E9' },
  { key: 'floodProbability', label: 'Flood Probability', icon: TrendingUp, color: '#EF4444' },
  { key: 'weatherStatus', label: 'Weather Status', icon: CloudLightning, color: '#F97316' },
]

export default function TopCards() {
  const [metrics, setMetrics] = useState(fallbackMetrics)
  const [isLive, setIsLive] = useState(false)

  useEffect(() => {
    let cancelled = false
    api
      .getTopMetrics()
      .then((data) => {
        if (!cancelled && data) {
          setMetrics(data)
          setIsLive(true)
        }
      })
      .catch(() => {
        // keep fallback metrics — a failed live fetch shouldn't blank the cards
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {!isLive && (
        <p className="col-span-full -mb-2 text-xs text-amber-500">
          Showing last known values — backend unreachable (run <code>uvicorn backend.main:app</code>)
        </p>
      )}
      {CARDS.map((card, i) => {
        const metric = metrics[card.key]
        if (!metric) return null
        return (
          <GlassCard key={card.key} delay={i * 0.08}>
            <div className="mb-3 flex items-start justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: `${card.color}1A`, color: card.color }}>
                <card.icon className="h-5 w-5" />
              </div>
              <RiskBadge level={metric.status} size="sm" />
            </div>
            <p className="text-2xl font-bold text-slate-800 dark:text-white">
              {metric.value}{metric.unit && <span className="ml-1 text-base font-medium text-slate-400">{metric.unit}</span>}
            </p>
            <p className="mb-2 text-sm text-slate-500">{card.label}</p>
            <div className="h-10">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={(metric.trend || []).map((v, idx) => ({ idx, v }))}>
                  <defs>
                    <linearGradient id={`grad-${card.key}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={card.color} stopOpacity={0.4} />
                      <stop offset="100%" stopColor={card.color} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <Area type="monotone" dataKey="v" stroke={card.color} strokeWidth={2} fill={`url(#grad-${card.key})`} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>
        )
      })}
    </div>
  )
}
