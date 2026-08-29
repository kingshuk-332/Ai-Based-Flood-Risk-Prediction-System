import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Activity, MapPinned, ShieldAlert, Gauge, ArrowRight, PlayCircle, Waves, Cpu } from 'lucide-react'
import StatCard from '@/components/common/StatCard.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import RiskBadge from '@/components/common/RiskBadge.jsx'
import LiveIndicator from '@/components/common/LiveIndicator.jsx'
import PageTransition from '@/components/common/PageTransition.jsx'
import ModelStatusBadge from '@/components/xai/ModelStatusBadge.jsx'
import { overviewStats as fallbackStats, districts as fallbackDistricts } from '@/data/dummyData.js'
import { useLanguage } from '@/context/LanguageContext.jsx'
import api from '@/services/api.js'

export default function Landing() {
  const { t } = useLanguage()
  const [stats, setStats] = useState(fallbackStats)
  const [districtList, setDistrictList] = useState(fallbackDistricts)

  useEffect(() => {
    let cancelled = false
    Promise.allSettled([api.getOverviewStats(), api.getDistricts()]).then(([resStats, resDistricts]) => {
      if (cancelled) return
      if (resStats.status === 'fulfilled' && resStats.value) {
        setStats(resStats.value)
      }
      if (resDistricts.status === 'fulfilled' && Array.isArray(resDistricts.value) && resDistricts.value.length > 0) {
        setDistrictList(resDistricts.value)
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  const riskWeight = { extreme: 3, high: 2, moderate: 1, safe: 0 }
  const sortedDistricts = [...districtList].sort(
    (a, b) => (riskWeight[b.risk] ?? 0) - (riskWeight[a.risk] ?? 0) || (b.rainfall || 0) - (a.rainfall || 0)
  )
  const spotlight = sortedDistricts.slice(0, 3)

  return (
    <PageTransition className="space-y-16 pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-eco-bg pb-20 pt-16 border-b border-eco-border">
        {/* Ambient background glow and animated river waves */}
        <div className="pointer-events-none absolute inset-0 opacity-20">
          <svg className="absolute -top-10 left-0 h-full w-[200%] animate-wave" viewBox="0 0 1600 400" fill="none">
            <path d="M0 200 Q 200 120 400 200 T 800 200 T 1200 200 T 1600 200 V400 H0 Z" fill="url(#ecoRiverGrad)" />
            <defs>
              <linearGradient id="ecoRiverGrad" x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="#06B6D4" stopOpacity={0.3} />
                <stop offset="1" stopColor="#06382C" stopOpacity={0.05} />
              </linearGradient>
            </defs>
          </svg>
        </div>

        <div className="container relative">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="mx-auto max-w-3xl text-center space-y-6"
          >
            <div className="flex flex-wrap items-center justify-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-eco-primary/30 bg-eco-primary/10 px-4 py-1.5 text-xs font-semibold text-eco-primary">
                <LiveIndicator color="cyan" />
                Live Sensor Telemetry Across {stats.districtsMonitored || 33} Assam Districts
              </span>
              <ModelStatusBadge />
            </div>

            <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-eco-text sm:text-5xl lg:text-6xl">
              Flood<span className="text-eco-primary">Pred</span>: AI Flood Risk Early Warning Matrix
            </h1>

            <p className="mx-auto max-w-2xl text-base sm:text-lg text-eco-muted leading-relaxed">
              Real-time geospatial flood modeling powered by machine learning, multi-catchment precipitation analytics, and Central Water Commission river telemetrics.
            </p>

            <div className="flex flex-col items-center justify-center gap-3 sm:flex-row pt-2">
              <Link to="/predictions" className="btn-gradient w-full sm:w-auto shadow-eco-glow">
                <span>Explore AI Risk Predictions</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/dashboard" className="btn-outline w-full sm:w-auto">
                <PlayCircle className="h-4 w-4" />
                <span>Launch Live GIS Dashboard</span>
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Headline Overview Metrics */}
      <section className="container -mt-10 relative z-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={MapPinned} label="Districts Monitored" value={stats.districtsMonitored} accent="primary" delay={0} />
        <StatCard icon={ShieldAlert} label="Active Flood Advisories" value={stats.currentAlerts} accent="high" delay={0.08} />
        <StatCard icon={Activity} label="Critical Risk Catchments" value={stats.highRiskAreas} accent="extreme" delay={0.16} />
        <StatCard icon={Gauge} label="Forecast Precision (ROC)" value={stats.predictionAccuracy} decimals={1} suffix="%" accent="safe" delay={0.24} />
      </section>

      {/* Critical Attention Spotlight Districts */}
      <section className="container space-y-6">
        <div className="flex items-end justify-between border-b border-eco-border pb-4">
          <div>
            <span className="text-[10px] font-bold tracking-wider uppercase text-eco-coral font-mono">High-Risk Zones</span>
            <h2 className="text-xl font-bold text-eco-text mt-0.5">{t('districtsNeedingAttention') || 'Districts Requiring Immediate Attention'}</h2>
            <p className="text-xs text-eco-muted">{t('highestFloodProbability') || 'Highest inundation probability over the next 24–72h forecast cycle.'}</p>
          </div>
          <Link to="/flood-map" className="text-xs font-semibold text-eco-primary hover:underline">
            View All Districts on GIS Map →
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {spotlight.map((d, i) => (
            <GlassCard key={d.id} delay={i * 0.08} className="p-5 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-bold text-eco-text text-base">{d.name}</p>
                  <p className="text-xs text-eco-muted font-mono">{d.river} Basin</p>
                </div>
                <RiskBadge level={d.risk} size="sm" />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                <div className="rounded-xl border border-eco-border bg-eco-bg/60 p-2.5">
                  <p className="text-[10px] font-bold tracking-wider uppercase text-eco-muted font-sans">Precipitation</p>
                  <p className="text-sm font-bold text-eco-text mt-0.5">{d.rainfall} mm</p>
                </div>
                <div className="rounded-xl border border-eco-border bg-eco-bg/60 p-2.5">
                  <p className="text-[10px] font-bold tracking-wider uppercase text-eco-muted font-sans">Gauge Stage</p>
                  <p className="text-sm font-bold text-eco-text mt-0.5">{d.waterLevel} m</p>
                </div>
              </div>

              <Link
                to={`/district/${d.id}`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-eco-primary hover:text-eco-primary/80 transition pt-1"
              >
                Inspect District Dossier →
              </Link>
            </GlassCard>
          ))}
        </div>
      </section>
    </PageTransition>
  )
}
