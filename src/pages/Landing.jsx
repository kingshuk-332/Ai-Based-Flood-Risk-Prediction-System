import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Activity, MapPinned, ShieldAlert, Gauge, ArrowRight, PlayCircle } from 'lucide-react'
import StatCard from '@/components/common/StatCard.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import RiskBadge from '@/components/common/RiskBadge.jsx'
import { overviewStats, districts } from '@/data/dummyData.js'
import { useLanguage } from '@/context/LanguageContext.jsx'

export default function Landing() {
  const { t } = useLanguage()
  const spotlight = districts.filter((d) => d.risk === 'extreme').slice(0, 3)

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-blue-50 via-white to-white pb-20 pt-16 dark:from-slate-900 dark:via-slate-950 dark:to-slate-950">
        {/* Animated background: rivers + rain */}
        <div className="pointer-events-none absolute inset-0 opacity-40">
          <svg className="absolute -top-10 left-0 h-full w-[200%] animate-wave" viewBox="0 0 1600 400" fill="none">
            <path d="M0 200 Q 200 120 400 200 T 800 200 T 1200 200 T 1600 200 V400 H0 Z" fill="url(#riverGrad)" />
            <defs>
              <linearGradient id="riverGrad" x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="#3B82F6" stopOpacity="0.25" />
                <stop offset="1" stopColor="#2563EB" stopOpacity="0.05" />
              </linearGradient>
            </defs>
          </svg>
          {Array.from({ length: 18 }).map((_, i) => (
            <span
              key={i}
              className="absolute top-0 block h-10 w-px bg-primary/30 animate-rainfall"
              style={{
                left: `${(i * 97) % 100}%`,
                animationDelay: `${(i % 6) * 0.3}s`,
                animationDuration: `${1 + (i % 5) * 0.2}s`,
              }}
            />
          ))}
        </div>

        <div className="container relative">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
            className="mx-auto max-w-3xl text-center"
          >
            <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-4 py-1.5 text-xs font-semibold text-primary">
              <Activity className="h-3.5 w-3.5" /> Live monitoring across 33 districts
            </span>
            <h1 className="text-4xl font-bold leading-tight tracking-tight text-slate-900 sm:text-5xl lg:text-6xl dark:text-white">
              AI-Based Flood Risk Prediction &amp; Early Warning System for Assam
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg text-slate-600 dark:text-slate-300">
              Predict flood risk using artificial intelligence, rainfall analysis, river water level monitoring and weather forecasting.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link to="/predictions" className="btn-gradient w-full sm:w-auto">
                Check Flood Risk <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/dashboard" className="btn-outline w-full sm:w-auto">
                <PlayCircle className="h-4 w-4" /> View Live Dashboard
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Stats */}
      <section className="container -mt-10 relative z-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={MapPinned} label="Districts Monitored" value={overviewStats.districtsMonitored} accent="primary" delay={0} />
        <StatCard icon={ShieldAlert} label="Current Alerts" value={overviewStats.currentAlerts} accent="high" delay={0.1} />
        <StatCard icon={Activity} label="High Risk Areas" value={overviewStats.highRiskAreas} accent="extreme" delay={0.2} />
        <StatCard icon={Gauge} label="Prediction Accuracy" value={overviewStats.predictionAccuracy} decimals={1} suffix="%" accent="safe" delay={0.3} />
      </section>

      {/* Spotlight districts */}
      <section className="container mt-20">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-bold text-slate-800 dark:text-white">{t('districtsNeedingAttention')}</h2>
            <p className="text-sm text-slate-500">{t('highestFloodProbability')}</p>
          </div>
          <Link to="/flood-map" className="text-sm font-medium text-primary hover:underline">View full map →</Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {spotlight.map((d, i) => (
            <GlassCard key={d.id} delay={i * 0.1}>
              <div className="mb-3 flex items-start justify-between">
                <div>
                  <p className="font-semibold text-slate-800 dark:text-white">{d.name}</p>
                  <p className="text-xs text-slate-500">River: {d.river}</p>
                </div>
                <RiskBadge level={d.risk} size="sm" />
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/50">
                  <p className="text-slate-400">Rainfall</p>
                  <p className="font-semibold">{d.rainfall} mm</p>
                </div>
                <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/50">
                  <p className="text-slate-400">Water Level</p>
                  <p className="font-semibold">{d.waterLevel} m</p>
                </div>
              </div>
              <Link to={`/district/${d.id}`} className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
                View details →
              </Link>
            </GlassCard>
          ))}
        </div>
      </section>
    </div>
  )
}
