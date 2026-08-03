import { useEffect, useState } from 'react'
import { Newspaper, ServerCog, Users, Activity } from 'lucide-react'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import TopCards from '@/components/dashboard/TopCards.jsx'
import LiveMap from '@/components/monitoring/LiveMap.jsx'
import LiveCharts from '@/components/monitoring/LiveCharts.jsx'
import WeatherDashboard from '@/components/monitoring/WeatherDashboard.jsx'
import WeatherForecast from '@/components/monitoring/WeatherForecast.jsx'
import { useLiveWeather } from '@/hooks/useLiveWeather.js'
import { newsFeed as fallbackNews } from '@/data/dummyData.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { useLanguage } from '@/context/LanguageContext.jsx'
import api from '@/services/api.js'

export default function Dashboard() {
  const { isAdmin } = useAuth()
  const { t } = useLanguage()
  const [news, setNews] = useState(fallbackNews)
  const [newsIsLive, setNewsIsLive] = useState(false)
  const [ingestStatus, setIngestStatus] = useState(null)

  const weatherState = useLiveWeather()

  useEffect(() => {
    let cancelled = false
    api
      .getNewsFeed()
      .then((data) => {
        if (!cancelled && Array.isArray(data) && data.length) {
          setNews(data)
          setNewsIsLive(true)
        }
      })
      .catch(() => {
        // keep fallback news — a failed live fetch shouldn't blank the feed
      })
    if (isAdmin) {
      api.getIngestionStatus?.().then((s) => !cancelled && setIngestStatus(s)).catch(() => {})
    }
    return () => {
      cancelled = true
    }
  }, [isAdmin])

  return (
    <div className="container py-6">
      <Breadcrumbs items={[{ label: 'Dashboard' }]} />
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800 dark:text-white">
          {isAdmin ? t('dashboardAdminTitle') : t('dashboardCitizenTitle')}
        </h1>
        <p className="text-sm text-slate-500">
          {isAdmin ? t('dashboardAdminSubtitle') : t('dashboardCitizenSubtitle')}
        </p>
      </div>

      {isAdmin && (
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <GlassCard>
            <div className="flex items-center gap-3">
              <ServerCog className="h-8 w-8 text-primary" />
              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-white">Prediction API</p>
                <p className="text-xs text-slate-500">Online · fallback scoring active until a model is trained</p>
              </div>
            </div>
          </GlassCard>
          <GlassCard delay={0.05}>
            <div className="flex items-center gap-3">
              <Users className="h-8 w-8 text-primary" />
              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-white">Registered Users</p>
                <p className="text-xs text-slate-500">Manage accounts in the Admin Panel</p>
              </div>
            </div>
          </GlassCard>
          <GlassCard delay={0.1}>
            <div className="flex items-center gap-3">
              <Activity className="h-8 w-8 text-primary" />
              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-white">Data Ingestion</p>
                <p className="text-xs text-slate-500">
                  {ingestStatus?.last_run
                    ? `Last run: ${new Date(ingestStatus.last_run).toLocaleString()} (${ingestStatus.status})`
                    : 'Not yet run — trigger it from the Admin Panel'}
                </p>
              </div>
            </div>
          </GlassCard>
        </div>
      )}

      <div className="mb-6">
        <TopCards />
      </div>

      <div className="mb-6 grid gap-4 xl:grid-cols-3">
        <GlassCard className="xl:col-span-2 p-0 overflow-hidden">
          <div className="p-5 pb-2">
            <h3 className="font-bold text-slate-800 dark:text-white">Live GIS Assam Flood Map</h3>
          </div>
          <div className="px-5 pb-5">
            <LiveMap height="480px" />
          </div>
        </GlassCard>

        <GlassCard delay={0.1}>
          <div className="mb-3 flex items-center gap-2">
            <Newspaper className="h-4.5 w-4.5 text-primary" />
            <h3 className="font-semibold text-slate-800 dark:text-white">Latest Updates</h3>
            {newsIsLive && <span className="ml-auto text-[11px] text-slate-400">Live via Google News</span>}
          </div>
          <div className="space-y-3">
            {news.map((n) => (
              <div key={n.id} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                {n.url ? (
                  <a href={n.url} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-slate-700 hover:text-primary dark:text-slate-200">
                    {n.title}
                  </a>
                ) : (
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{n.title}</p>
                )}
                <p className="mt-1 text-xs text-slate-400">{n.time}</p>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>

      <div className="mb-6 space-y-6">
        <WeatherDashboard
          weather={weatherState.current}
          secondsRemaining={weatherState.secondsRemaining}
          isRefreshing={weatherState.isRefreshing}
          onRefresh={weatherState.refreshNow}
        />
        <WeatherForecast hourly={weatherState.hourly} daily={weatherState.daily} />
      </div>

      <LiveCharts />
    </div>
  )
}
