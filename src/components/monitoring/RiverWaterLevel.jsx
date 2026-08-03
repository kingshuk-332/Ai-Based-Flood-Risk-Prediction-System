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
    const timer = setInterval(loadData, 300000) // refresh every 5 min
    return () => clearInterval(timer)
  }, [])

  const handleRefresh = () => {
    setRefreshing(true)
    loadData()
  }

  const getTrendIcon = (trend) => {
    if (trend === 'rising') return <TrendingUp className="h-4 w-4 text-risk-extreme" />
    if (trend === 'falling') return <TrendingDown className="h-4 w-4 text-risk-safe" />
    return <Minus className="h-4 w-4 text-slate-400" />
  }

  const getStatusBadge = (status) => {
    if (status === 'danger') {
      return (
        <span className="flex items-center gap-1 rounded-full bg-red-500/10 px-2.5 py-0.5 text-[11px] font-bold text-red-600 dark:text-red-400">
          <AlertTriangle className="h-3 w-3" /> Danger
        </span>
      )
    }
    if (status === 'warning') {
      return (
        <span className="rounded-full bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
          Warning
        </span>
      )
    }
    return (
      <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
        Normal
      </span>
    )
  }

  return (
    <GlassCard className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Waves className="h-5 w-5 text-sky-500" />
          <h3 className="font-bold text-slate-800 dark:text-white">Live River Water Levels</h3>
        </div>

        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white/70 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200"
        >
          <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin text-primary' : ''}`} />
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-32 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {stations.map((st) => (
            <div
              key={st.id}
              className="flex flex-col justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800/80 dark:bg-slate-900/40"
            >
              <div className="mb-2 flex items-start justify-between">
                <div>
                  <p className="font-bold text-slate-800 dark:text-white text-sm">{st.name}</p>
                  <p className="text-xs text-slate-400">{st.river} River</p>
                </div>
                {getStatusBadge(st.status)}
              </div>

              <div className="my-2 flex items-baseline justify-between">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-2xl font-black text-slate-800 dark:text-white">
                      {Math.round(st.currentDischarge).toLocaleString()}
                    </span>
                    <span className="text-xs text-slate-400 font-medium">m³/s</span>
                    {getTrendIcon(st.trend)}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Danger threshold: <strong className="text-slate-700 dark:text-slate-300">{(st.dangerLevel * 100).toLocaleString()} m³/s</strong>
                  </p>
                </div>

                <div className="h-10 w-24">
                  {st.history && st.history.length > 0 && (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={st.history}>
                        <defs>
                          <linearGradient id={`riverGrad_${st.id}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={st.status === 'danger' ? '#EF4444' : '#0EA5E9'} stopOpacity={0.4} />
                            <stop offset="100%" stopColor={st.status === 'danger' ? '#EF4444' : '#0EA5E9'} stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <Area
                          type="monotone"
                          dataKey="discharge"
                          stroke={st.status === 'danger' ? '#EF4444' : '#0EA5E9'}
                          strokeWidth={2}
                          fill={`url(#riverGrad_${st.id})`}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                <span>Trend: <strong className="capitalize">{st.trend}</strong></span>
                <span>{st.isLive ? 'Live Open-Meteo Flood API' : 'Station Status Normal'}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </GlassCard>
  )
}
