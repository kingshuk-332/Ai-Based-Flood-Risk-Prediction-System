import {
  Bell, AlertTriangle, CloudRain, Waves, Home, Radio, Users, ShieldAlert
} from 'lucide-react'
import GlassCard from '@/components/common/GlassCard.jsx'
import AnimatedCounter from '@/components/common/AnimatedCounter.jsx'

export default function MonitoringCards({
  alertsCount = 6,
  highRiskCount = 4,
  activeRainfallZones = 12,
  waterLevelStations = 8,
  evacuationCenters = 24,
  weatherStations = 33,
  affectedPopulation = 145000,
  roadClosures = 3,
}) {
  const cards = [
    {
      id: 'alerts',
      title: 'Total Flood Alerts',
      value: alertsCount,
      icon: Bell,
      color: '#EF4444',
      bg: 'bg-red-500/10',
      badge: 'Active',
    },
    {
      id: 'highRisk',
      title: 'High Risk Regions',
      value: highRiskCount,
      icon: AlertTriangle,
      color: '#F97316',
      bg: 'bg-orange-500/10',
      badge: 'Monitored',
    },
    {
      id: 'activeRain',
      title: 'Active Rainfall Zones',
      value: activeRainfallZones,
      icon: CloudRain,
      color: '#2563EB',
      bg: 'bg-blue-500/10',
      badge: 'Live Radar',
    },
    {
      id: 'riverStations',
      title: 'Water Level Stations',
      value: waterLevelStations,
      icon: Waves,
      color: '#0EA5E9',
      bg: 'bg-sky-500/10',
      badge: 'Operational',
    },
    {
      id: 'shelters',
      title: 'Evacuation Centers',
      value: evacuationCenters,
      icon: Home,
      color: '#22C55E',
      bg: 'bg-emerald-500/10',
      badge: 'Ready',
    },
    {
      id: 'weatherStations',
      title: 'Weather Stations',
      value: weatherStations,
      icon: Radio,
      color: '#8B5CF6',
      bg: 'bg-purple-500/10',
      badge: 'Connected',
    },
    {
      id: 'population',
      title: 'Affected Population',
      value: affectedPopulation,
      icon: Users,
      color: '#EAB308',
      bg: 'bg-yellow-500/10',
      isFormatted: true,
      badge: 'Estimated',
    },
    {
      id: 'roadClosures',
      title: 'Road Closures',
      value: roadClosures,
      icon: ShieldAlert,
      color: '#EC4899',
      bg: 'bg-pink-500/10',
      badge: 'Traffic Alert',
    },
  ]

  return (
    <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((c, i) => (
        <GlassCard key={c.id} delay={i * 0.05} className="p-4">
          <div className="flex items-center justify-between">
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${c.bg}`} style={{ color: c.color }}>
              <c.icon className="h-5 w-5" />
            </span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              {c.badge}
            </span>
          </div>

          <div className="mt-3">
            <p className="text-2xl font-black tracking-tight text-slate-800 dark:text-white">
              {c.isFormatted ? (
                <AnimatedCounter value={c.value} />
              ) : (
                <AnimatedCounter value={c.value} />
              )}
            </p>
            <p className="mt-0.5 text-xs font-semibold text-slate-500 dark:text-slate-400">{c.title}</p>
          </div>
        </GlassCard>
      ))}
    </div>
  )
}
