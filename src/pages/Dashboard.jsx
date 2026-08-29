import { useEffect, useState, useCallback } from 'react'
import { Newspaper, ServerCog, Users, Activity, ExternalLink, MapPin } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import PageTransition from '@/components/common/PageTransition.jsx'
import LiveIndicator from '@/components/common/LiveIndicator.jsx'
import TopCards from '@/components/dashboard/TopCards.jsx'
import MapContainer from '@/components/map/MapContainer.jsx'
import HydroCharts from '@/components/analytics/HydroCharts.jsx'
import ModelStatusBadge from '@/components/xai/ModelStatusBadge.jsx'
import WeatherDashboard from '@/components/monitoring/WeatherDashboard.jsx'
import WeatherForecast from '@/components/monitoring/WeatherForecast.jsx'
import { useLiveWeather } from '@/hooks/useLiveWeather.js'
import { newsFeed as fallbackNews, districts as fallbackDistricts } from '@/data/dummyData.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { useLanguage } from '@/context/LanguageContext.jsx'
import api from '@/services/api.js'

export default function Dashboard() {
  const { isAdmin } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [news, setNews] = useState(fallbackNews)
  const [newsIsLive, setNewsIsLive] = useState(false)
  const [districts, setDistricts] = useState(fallbackDistricts)
  const [districtsLive, setDistrictsLive] = useState(false)
  const [ingestStatus, setIngestStatus] = useState(null)
  const [highlightOffset, setHighlightOffset] = useState(0)

  const weatherState = useLiveWeather()

  const loadDistricts = useCallback(async () => {
    try {
      const data = await api.getDistricts()
      if (Array.isArray(data) && data.length > 0) {
        setDistricts(data)
        setDistrictsLive(true)
      }
    } catch {
      // fallback retained
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    loadDistricts()

    api
      .getNewsFeed()
      .then((data) => {
        if (!cancelled && Array.isArray(data) && data.length) {
          setNews(data)
          setNewsIsLive(true)
        }
      })
      .catch(() => {})

    if (isAdmin) {
      api.getIngestionStatus?.().then((s) => !cancelled && setIngestStatus(s)).catch(() => {})
    }

    const interval = setInterval(loadDistricts, 30000)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [isAdmin, loadDistricts])

  return (
    <PageTransition className="container py-6 space-y-6">
      <Breadcrumbs items={[{ label: 'Dashboard' }]} />

      {/* Header with Title & Model Status */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold tracking-wider uppercase text-eco-primary font-mono">
              HydroSpatial Control Matrix
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-eco-text tracking-tight">
            {isAdmin ? t('dashboardAdminTitle') : t('dashboardCitizenTitle')}
          </h1>
          <p className="text-xs sm:text-sm text-eco-muted mt-0.5">
            {isAdmin ? t('dashboardAdminSubtitle') : t('dashboardCitizenSubtitle')}
          </p>
        </div>

        <ModelStatusBadge />
      </div>

      {/* Admin Quick Status Bar */}
      {isAdmin && (
        <div className="grid gap-4 sm:grid-cols-3">
          <GlassCard className="p-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-eco-primary/15 text-eco-primary border border-eco-primary/30">
                <ServerCog className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold tracking-wider uppercase text-eco-muted text-[10px]">API Engine</p>
                <p className="text-sm font-semibold text-eco-text truncate">HistGradientBoostingClassifier Active</p>
                <p className="text-[11px] text-eco-muted font-mono tabular-nums">Scikit-learn HGB engine</p>
              </div>
            </div>
          </GlassCard>

          <GlassCard delay={0.05} className="p-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-eco-primary/15 text-eco-primary border border-eco-primary/30">
                <Users className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold tracking-wider uppercase text-eco-muted text-[10px]">Access Control</p>
                <p className="text-sm font-semibold text-eco-text truncate">Registered Accounts</p>
                <p className="text-[11px] text-eco-muted font-mono">Role-based disaster authority</p>
              </div>
            </div>
          </GlassCard>

          <GlassCard delay={0.1} className="p-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-eco-primary/15 text-eco-primary border border-eco-primary/30">
                <Activity className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold tracking-wider uppercase text-eco-muted text-[10px]">CWC Telemetry</p>
                <p className="text-sm font-semibold text-eco-text truncate">Live Ingestion Stream</p>
                <p className="text-[11px] text-eco-muted font-mono tabular-nums">
                  {ingestStatus?.last_run
                    ? `Synced: ${new Date(ingestStatus.last_run).toLocaleTimeString()}`
                    : 'IMD / CWC multi-catchment sync'}
                </p>
              </div>
            </div>
          </GlassCard>
        </div>
      )}

      {/* Bento Grid Top Section: 4 KPI Summary Cards with Sparklines */}
      <section aria-label="Key Performance Indicators">
        <TopCards />
      </section>

      {/* Bento Grid Middle Section: 8-Col Interactive GIS Map & 4-Col Live News/Alerts Feed */}
      <section className="grid gap-6 lg:grid-cols-12 items-stretch">
        {/* 8-Column Map Card */}
        <div className="lg:col-span-8 flex flex-col space-y-2">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-eco-primary" />
              <h3 className="font-bold text-eco-text text-sm">
                Assam Catchment Hydrological Matrix
              </h3>
              {districtsLive ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-400 font-mono">
                  <LiveIndicator color="green" />
                  Synced
                </span>
              ) : (
                <span className="text-[10px] text-eco-muted font-mono">Syncing CWC Telemetry…</span>
              )}
            </div>
            <Link
              to="/flood-map"
              className="inline-flex items-center gap-1 text-xs font-semibold text-eco-primary hover:text-eco-primary/80 transition"
            >
              <span>Full GIS Studio</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>

          <div className="flex-1 min-h-[500px]">
            <MapContainer
              height="520px"
              districts={districts}
              onSelectDistrict={(d) => navigate(`/district/${d.id}`)}
              onTimeChange={setHighlightOffset}
            />
          </div>
        </div>

        {/* 4-Column Live Advisories & Incident Feed */}
        <div className="lg:col-span-4 flex flex-col">
          <GlassCard delay={0.1} className="h-full flex flex-col p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-eco-border pb-3">
              <div className="flex items-center gap-2">
                <Newspaper className="h-4 w-4 text-eco-primary" />
                <h3 className="font-bold text-eco-text text-sm">Disaster Bulletins</h3>
              </div>
              {newsIsLive ? (
                <span className="text-[10px] font-mono font-semibold text-eco-primary px-2 py-0.5 rounded-full bg-eco-primary/10 border border-eco-primary/20 flex items-center gap-1">
                  <LiveIndicator color="cyan" />
                  IMD Feed
                </span>
              ) : (
                <span className="text-[10px] font-mono text-eco-muted">Live Stream</span>
              )}
            </div>

            <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[460px] pr-1 sidebar-scroll">
              {news.map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl border border-eco-border bg-eco-bg/60 p-3 transition hover:border-eco-primary/40 hover:bg-eco-surface-light group"
                >
                  {n.url ? (
                    <a
                      href={n.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-medium text-eco-text group-hover:text-eco-primary transition line-clamp-2 leading-relaxed"
                    >
                      {n.title}
                    </a>
                  ) : (
                    <p className="text-xs font-medium text-eco-text line-clamp-2 leading-relaxed">{n.title}</p>
                  )}
                  <div className="mt-2 flex items-center justify-between text-[10px] font-mono text-eco-muted">
                    <span className="text-eco-primary/80">{n.source || 'IMD / CWC Alert'}</span>
                    <span className="tabular-nums">{n.time}</span>
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      </section>

      {/* Atmospheric Weather Dashboard & Forecast Telemetry */}
      <section className="space-y-4">
        <WeatherDashboard
          weather={weatherState.current}
          secondsRemaining={weatherState.secondsRemaining}
          isRefreshing={weatherState.isRefreshing}
          onRefresh={weatherState.refreshNow}
        />
        <WeatherForecast hourly={weatherState.hourly} daily={weatherState.daily} />
      </section>

      {/* Bento Grid Bottom Section: Full-Width Recharts Telemetry Charts */}
      <section aria-label="Hydrological Analytics">
        <HydroCharts highlightOffset={highlightOffset} />
      </section>
    </PageTransition>
  )
}
