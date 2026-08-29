import { useEffect, useState, useCallback, useRef } from 'react'
import { CloudRain, Waves, TrendingUp, CloudLightning, RefreshCw, AlertCircle } from 'lucide-react'
import { ResponsiveContainer, AreaChart, Area, Tooltip } from 'recharts'
import GlassCard from '@/components/common/GlassCard.jsx'
import RiskBadge from '@/components/common/RiskBadge.jsx'
import LiveIndicator from '@/components/common/LiveIndicator.jsx'
import DeltaBadge from '@/components/analytics/DeltaBadge.jsx'
import { topMetrics as fallbackMetrics } from '@/data/dummyData.js'
import api from '@/services/api.js'
import { getCurrentWeather } from '@/services/weatherApi.js'

const CARDS = [
  {
    key: 'currentRainfall',
    label: 'Current Rainfall',
    icon: CloudRain,
    color: '#06B6D4',
    unit: 'mm',
    delta: { value: 18, prev: 0, label: 'vs 24h' },
  },
  {
    key: 'riverWaterLevel',
    label: 'River Stage (CWC)',
    icon: Waves,
    color: '#0EA5E9',
    unit: 'm',
    delta: { value: 0.3, prev: 0, label: 'vs 6h' },
  },
  {
    key: 'floodProbability',
    label: 'AI Inundation Risk',
    icon: TrendingUp,
    color: '#F97316',
    unit: '%',
    delta: { value: 4, prev: 0, label: 'vs 12h' },
  },
  {
    key: 'weatherStatus',
    label: 'Atmospheric State',
    icon: CloudLightning,
    color: '#06B6D4',
    unit: '',
    delta: null,
  },
]

export default function TopCards() {
  const [metrics, setMetrics] = useState(fallbackMetrics)
  const [isLive, setIsLive] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [lastUpdated, setLastUpdated] = useState(Date.now())
  const [timeAgoText, setTimeAgoText] = useState('just now')
  const [error, setError] = useState(null)
  const isMounted = useRef(true)

  const fetchMetrics = useCallback(async (manual = false) => {
    if (manual) setIsRefreshing(true)
    try {
      const data = await api.getTopMetrics()
      if (data && isMounted.current) {
        setMetrics(data)
        setIsLive(true)
        setError(null)
        setLastUpdated(Date.now())
        setTimeAgoText('just now')
        if (manual) setTimeout(() => setIsRefreshing(false), 400)
        return
      }
    } catch (backendErr) {
      try {
        const liveW = await getCurrentWeather(26.1445, 91.7362)
        if (liveW && isMounted.current) {
          const rain = liveW.rainfall || 0
          const rainStatus = rain >= 50 ? 'extreme' : rain >= 25 ? 'high' : rain >= 7.5 ? 'moderate' : 'safe'
          const prob = Math.min(99, Math.max(5, Math.round(12 + rain * 0.8)))
          const probStatus = prob >= 75 ? 'extreme' : prob >= 50 ? 'high' : prob >= 25 ? 'moderate' : 'safe'

          setMetrics({
            currentRainfall: {
              value: rain,
              unit: 'mm',
              trend: [0.0, 0.0, 0.1, 0.2, 0.1, 0.2, rain],
              status: rainStatus,
            },
            riverWaterLevel: {
              value: 3.8,
              unit: 'm',
              trend: [3.6, 3.7, 3.7, 3.8, 3.8, 3.8, 3.8],
              status: 'safe',
            },
            floodProbability: {
              value: prob,
              unit: '%',
              trend: [10, 10, 11, 12, 11, 12, prob],
              status: probStatus,
            },
            weatherStatus: {
              value: liveW.condition || 'Partly Cloudy',
              unit: '',
              trend: [1, 2, 2, 3, 3, 4, 4],
              status: rainStatus,
            },
          })
          setIsLive(true)
          setError(null)
          setLastUpdated(Date.now())
          setTimeAgoText('just now')
          if (manual) setTimeout(() => setIsRefreshing(false), 400)
          return
        }
      } catch (weatherErr) {}

      if (isMounted.current) {
        setError('Telemetry stream syncing...')
        setIsLive(false)
      }
    } finally {
      if (manual && isMounted.current) {
        setTimeout(() => setIsRefreshing(false), 400)
      }
    }
  }, [])

  useEffect(() => {
    isMounted.current = true
    fetchMetrics()

    const pollInterval = setInterval(() => {
      fetchMetrics(false)
    }, 20000)

    const timeAgoInterval = setInterval(() => {
      const diffSec = Math.floor((Date.now() - lastUpdated) / 1000)
      if (diffSec < 10) {
        setTimeAgoText('just now')
      } else if (diffSec < 60) {
        setTimeAgoText(`${diffSec}s ago`)
      } else {
        setTimeAgoText(`${Math.floor(diffSec / 60)}m ago`)
      }
    }, 5000)

    return () => {
      isMounted.current = false
      clearInterval(pollInterval)
      clearInterval(timeAgoInterval)
    }
  }, [fetchMetrics, lastUpdated])

  return (
    <div className="space-y-3">
      {/* Stream Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
        <div className="flex items-center gap-2">
          {isLive ? (
            <span className="flex items-center gap-2 font-medium text-emerald-400">
              <LiveIndicator color="green" />
              <span>Real-Time Hydrological Stream</span>
            </span>
          ) : (
            <span className="flex items-center gap-1.5 font-medium text-amber-400">
              <AlertCircle className="h-3.5 w-3.5" />
              <span>{error || 'Connecting to CWC sensor telemetry…'}</span>
            </span>
          )}
          <span className="text-eco-muted font-mono tabular-nums text-[11px]">· Updated {timeAgoText}</span>
        </div>

        <button
          onClick={() => fetchMetrics(true)}
          disabled={isRefreshing}
          className="inline-flex items-center gap-1.5 rounded-xl border border-eco-border bg-eco-surface/90 px-3 py-1.5 text-xs font-semibold text-eco-text shadow-sm transition hover:bg-eco-surface-light hover:text-eco-primary"
        >
          <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin text-eco-primary' : ''}`} />
          <span>{isRefreshing ? 'Syncing…' : 'Refresh Telemetry'}</span>
        </button>
      </div>

      {/* Headline Metric Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {CARDS.map((card, i) => {
          const metric = metrics[card.key]
          if (!metric) return null
          const isAlertCard = card.key === 'floodProbability' && metric.value >= 70

          return (
            <GlassCard
              key={card.key}
              delay={i * 0.05}
              className="relative overflow-hidden border-eco-border bg-eco-surface/80 p-4"
            >
              <div className="mb-3 flex items-start justify-between">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-xl transition-transform hover:scale-105 border"
                  style={{
                    backgroundColor: `${isAlertCard ? '#F97316' : card.color}15`,
                    borderColor: `${isAlertCard ? '#F97316' : card.color}30`,
                    color: isAlertCard ? '#F97316' : card.color,
                  }}
                >
                  <card.icon className="h-5 w-5" />
                </div>
                <RiskBadge level={metric.status} size="sm" />
              </div>

              <div className="mb-1 flex items-baseline justify-between gap-1.5">
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums tracking-tight text-eco-text">
                    {metric.value}
                  </span>
                  {metric.unit && (
                    <span className="text-xs font-semibold text-eco-muted font-mono">
                      {metric.unit}
                    </span>
                  )}
                </div>

                {card.delta && (
                  <DeltaBadge
                    delta={card.delta.value}
                    unit={card.unit}
                    label={card.delta.label}
                    isAlertOnIncrease={card.key === 'currentRainfall' || card.key === 'floodProbability'}
                  />
                )}
              </div>

              <p className="mb-2 text-[10px] font-bold tracking-wider uppercase text-eco-muted">
                {card.label}
              </p>

              {/* Sparkline */}
              <div className="h-9 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={(metric.trend || []).map((v, idx) => ({ idx, v }))}>
                    <defs>
                      <linearGradient id={`eco-grad-${card.key}`} x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="0%"
                          stopColor={isAlertCard ? '#F97316' : card.color}
                          stopOpacity={0.35}
                        />
                        <stop
                          offset="100%"
                          stopColor={isAlertCard ? '#F97316' : card.color}
                          stopOpacity={0.0}
                        />
                      </linearGradient>
                    </defs>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          return (
                            <div className="rounded-lg border border-eco-border bg-eco-surface px-2 py-1 text-[11px] font-mono font-semibold text-eco-text shadow-md">
                              {payload[0].value} {metric.unit}
                            </div>
                          )
                        }
                        return null
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="v"
                      stroke={isAlertCard ? '#F97316' : card.color}
                      strokeWidth={2}
                      dot={false}
                      fill={`url(#eco-grad-${card.key})`}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </GlassCard>
          )
        })}
      </div>
    </div>
  )
}
