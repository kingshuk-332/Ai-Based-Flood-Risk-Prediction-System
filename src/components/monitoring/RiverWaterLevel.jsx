import { useState, useEffect } from 'react'
import { Waves, TrendingUp, TrendingDown, Minus, AlertTriangle, RefreshCw } from 'lucide-react'
import { ResponsiveContainer, AreaChart, Area } from 'recharts'
import GlassCard from '@/components/common/GlassCard.jsx'
import { getAllRiverData } from '@/services/riverApi.js'

export default function RiverWaterLevel() {
  const [stations, setStations] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const loadData = async () => {
    try {
      const data = await getAllRiverData()
      setStations(data)
    } catch (err) {
      console.error('Error fetching river data:', err)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadData()
    const timer = setInterval(loadData, 300000)
    return () => clearInterval(timer)
  }, [])

  const handleRefresh = () => {
    setRefreshing(true)
    loadData()
  }

  const getTrendIcon = (trend) => {
    if (trend === 'rising') return <TrendingUp className="h-4 w-4 text-eco-coral" />
    if (trend === 'falling') return <TrendingDown className="h-4 w-4 text-emerald-400" />
    return <Minus className="h-4 w-4 text-eco-muted" />
  }

  const getStatusBadge = (status) => {
    if (status === 'danger') {
      return (
        <span className="flex items-center gap-1 rounded-full bg-eco-coral/15 border border-eco-coral/30 px-2.5 py-0.5 text-[11px] font-bold text-eco-coral">
          <AlertTriangle className="h-3 w-3" /> Danger Mark
        </span>
      )
    }
    if (status === 'warning') {
      return (
        <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-bold text-amber-400">
          Warning Mark
        </span>
      )
    }
    return (
      <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
        Normal Stage
      </span>
    )
  }

  return (
    <GlassCard className="p-5 space-y-4">
      <div className="flex items-center justify-between border-b border-eco-border pb-3">
        <div className="flex items-center gap-2">
          <Waves className="h-5 w-5 text-eco-primary" />
          <h3 className="font-bold text-eco-text text-sm">Assam River Hydrometric Gauge Stations</h3>
        </div>

        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="flex items-center gap-1.5 rounded-lg border border-eco-border bg-eco-surface px-2.5 py-1 text-xs font-semibold text-eco-text hover:bg-eco-surface-light hover:text-eco-primary transition"
        >
          <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin text-eco-primary' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {!loading && stations.some((st) => st.isLive === false) && (
        <div
          role="alert"
          className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2.5 text-xs text-amber-300 flex flex-wrap items-center justify-between gap-2"
        >
          <span className="font-bold flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
            <span>NOT LIVE / Fallback Telemetry Active on one or more river stations</span>
          </span>
          <span className="font-mono text-[11px] text-amber-200/90">
            {stations.find((st) => st.isLive === false)?.reason || 'Upstream feed unreachable'}
          </span>
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-32 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {stations.map((st) => (
            <div
              key={st.id}
              className="flex flex-col justify-between rounded-xl border border-eco-border bg-eco-bg/60 p-4 transition hover:border-eco-primary/40 hover:bg-eco-surface-light"
            >
              <div className="mb-2 flex items-start justify-between">
                <div>
                  <p className="font-bold text-eco-text text-sm">{st.name}</p>
                  <p className="text-xs text-eco-muted font-mono">{st.river} River</p>
                </div>
                {getStatusBadge(st.status)}
              </div>

              <div className="my-2 flex items-baseline justify-between">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-2xl font-black font-mono text-eco-text">
                      {Math.round(st.currentDischarge).toLocaleString()}
                    </span>
                    <span className="text-xs font-mono text-eco-muted">m³/s</span>
                    {getTrendIcon(st.trend)}
                  </div>
                  <p className="mt-0.5 text-[10px] font-mono text-eco-muted">
                    Danger mark: <strong className="text-eco-coral">{(st.dangerLevel * 100).toLocaleString()} m³/s</strong>
                  </p>
                </div>

                <div className="h-10 w-24">
                  {st.history && st.history.length > 0 && (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={st.history}>
                        <defs>
                          <linearGradient id={`riverGrad_${st.id}`} x1="0" y1="0" x2="0" y2="1">
                            <stop
                              offset="0%"
                              stopColor={st.status === 'danger' ? '#F97316' : '#06B6D4'}
                              stopOpacity={0.4}
                            />
                            <stop
                              offset="100%"
                              stopColor={st.status === 'danger' ? '#F97316' : '#06B6D4'}
                              stopOpacity={0}
                            />
                          </linearGradient>
                        </defs>
                        <Area
                          type="monotone"
                          dataKey="discharge"
                          stroke={st.status === 'danger' ? '#F97316' : '#06B6D4'}
                          strokeWidth={2}
                          fill={`url(#riverGrad_${st.id})`}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono text-eco-muted border-t border-eco-border/50 pt-2">
                <span>Trend: <strong className="capitalize text-eco-text">{st.trend}</strong></span>
                {st.isLive === false ? (
                  <span
                    title={st.reason || 'Fallback station telemetry'}
                    className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-bold text-amber-300"
                  >
                    NOT LIVE / Fallback{st.reason ? ` — ${st.reason}` : ''}
                  </span>
                ) : (
                  <span className="text-emerald-400">LIVE · Open-Meteo Discharge (m³/s)</span>
                )}
              </div>

            </div>
          ))}
        </div>
      )}
    </GlassCard>
  )
}
