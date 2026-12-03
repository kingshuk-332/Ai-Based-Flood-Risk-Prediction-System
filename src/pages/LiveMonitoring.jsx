import { Suspense, useState } from 'react'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import SkeletonLoader from '@/components/common/SkeletonLoader.jsx'
import ChunkErrorBoundary, { lazyWithRetry } from '@/components/common/ChunkErrorBoundary.jsx'
import LiveMap from '@/components/monitoring/LiveMap.jsx'
import WeatherDashboard from '@/components/monitoring/WeatherDashboard.jsx'
import RiverWaterLevel from '@/components/monitoring/RiverWaterLevel.jsx'
import MonitoringCards from '@/components/monitoring/MonitoringCards.jsx'
import LiveNewsPanel from '@/components/monitoring/LiveNewsPanel.jsx'
import EmergencyPanel from '@/components/monitoring/EmergencyPanel.jsx'
import AlertsPanel from '@/components/monitoring/AlertsPanel.jsx'
import LiveCameraSection from '@/components/monitoring/LiveCameraSection.jsx'
import WeatherForecast from '@/components/monitoring/WeatherForecast.jsx'
import UserLocation from '@/components/monitoring/UserLocation.jsx'
import HistoricalTimeline from '@/components/monitoring/HistoricalTimeline.jsx'

const LiveCharts = lazyWithRetry(() => import('@/components/monitoring/LiveCharts.jsx'))

import { useLiveWeather } from '@/hooks/useLiveWeather.js'
import { useGeolocation } from '@/hooks/useGeolocation.js'
import { useLiveAlerts } from '@/hooks/useLiveAlerts.js'
import { districts } from '@/data/dummyData.js'
import { Radio, RefreshCw, ShieldCheck } from 'lucide-react'

export default function LiveMonitoring() {
  const { location } = useGeolocation()
  const weatherState = useLiveWeather(location.lat, location.lng)
  const alerts = useLiveAlerts(weatherState, [])
  const [selectedDistrict, setSelectedDistrict] = useState(null)

  return (
    <div className="container py-6 space-y-6">
      <Breadcrumbs items={[{ label: 'Live Monitoring' }]} />

      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-800 dark:text-white">
              Real-Time Disaster Monitoring Dashboard
            </h1>
            <span className="flex items-center gap-1 rounded-full bg-red-500/10 px-2.5 py-0.5 text-xs font-bold text-red-600 dark:text-red-400">
              <Radio className="h-3.5 w-3.5 animate-pulse" /> LIVE
            </span>
          </div>
          <p className="text-sm text-slate-500">
            GIS map, real-time river levels, rainfall overlays, weather metrics &amp; emergency response
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/70 px-3 py-1.5 font-medium dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
            <ShieldCheck className="h-4 w-4 text-emerald-500" /> System Status: Operational
          </span>
        </div>
      </div>

      {/* Top 8 Monitoring Metric Cards */}
      <MonitoringCards alertsCount={alerts.length} />

      {/* Main Interactive Live GIS Map */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-800 dark:text-white">Live GIS Flood Map &amp; Layers</h2>
          <span className="text-xs text-slate-400">Integrated OpenStreetMap, Open-Meteo &amp; River Gauges</span>
        </div>
        <LiveMap height="560px" districts={districts} onSelectDistrict={setSelectedDistrict} />
      </div>

      {/* Live User Location Widget */}
      <UserLocation location={location} weather={weatherState.current} />

      {/* Live Weather Metrics (9 metrics) */}
      <WeatherDashboard
        weather={weatherState.current}
        secondsRemaining={weatherState.secondsRemaining}
        isRefreshing={weatherState.isRefreshing}
        onRefresh={weatherState.refreshNow}
      />

      {/* Grid: River Water Levels & Real-Time Alerts */}
      <div className="grid gap-6 xl:grid-cols-2">
        <RiverWaterLevel />
        <AlertsPanel alerts={alerts} />
      </div>

      {/* Multi-Horizon Weather Forecast */}
      <WeatherForecast hourly={weatherState.hourly} daily={weatherState.daily} />

      {/* Grid: Live Disaster News & Emergency Services */}
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-1">
          <LiveNewsPanel />
        </div>
        <div className="xl:col-span-2">
          <EmergencyPanel userLat={location.lat} userLng={location.lng} />
        </div>
      </div>

      {/* Live ApexCharts Section */}
      <ChunkErrorBoundary
        title="Live Analytics & Trends Unavailable"
        description="The interactive charting bundle could not be loaded. Live GIS map, river levels, and alerts remain operational."
      >
        <Suspense fallback={<SkeletonLoader variant="chart" height={220} />}>
          <LiveCharts />
        </Suspense>
      </ChunkErrorBoundary>

      {/* Live Camera Feeds Section */}
      <LiveCameraSection />

      {/* Historical Disaster Timeline */}
      <HistoricalTimeline />
    </div>
  )
}
