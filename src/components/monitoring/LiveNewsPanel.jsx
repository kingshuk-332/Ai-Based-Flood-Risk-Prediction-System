import { useState, useEffect } from 'react'
import { Newspaper, ExternalLink, RefreshCw, Clock, MapPin } from 'lucide-react'
import GlassCard from '@/components/common/GlassCard.jsx'
import { getFloodNews, getNewsCategoryColor } from '@/services/newsApi.js'

export default function LiveNewsPanel() {
  const [news, setNews] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const loadNews = async () => {
    try {
      const data = await getFloodNews()
      setNews(data)
    } catch (err) {
      console.error('Failed to load news:', err)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadNews()
    const timer = setInterval(loadNews, 300000) // auto-refresh every 5 minutes
    return () => clearInterval(timer)
  }, [])

  const handleRefresh = () => {
    setRefreshing(true)
    loadNews()
  }

  return (
    <GlassCard className="p-5 h-full flex flex-col">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Newspaper className="h-5 w-5 text-primary" />
          <h3 className="font-bold text-slate-800 dark:text-white">Live Flood &amp; Disaster News</h3>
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
        <div className="space-y-3 flex-1">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-20 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="space-y-3 overflow-y-auto max-h-[480px] pr-1 flex-1">
          {news.map((item) => {
            const categoryStyle = getNewsCategoryColor(item.category)
            return (
              <div
                key={item.id}
                className="group flex flex-col justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 transition hover:border-primary/30 hover:bg-white dark:border-slate-800/80 dark:bg-slate-900/40 dark:hover:bg-slate-900/80"
              >
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${categoryStyle.bg} ${categoryStyle.text}`}>
                      {item.category || 'News'}
                    </span>
                    <span className="flex items-center gap-1 text-[11px] text-slate-400">
                      <Clock className="h-3 w-3" /> {item.time}
                    </span>
                  </div>

                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-slate-800 hover:text-primary dark:text-slate-200 dark:hover:text-primary text-sm line-clamp-2"
                  >
                    {item.title}
                  </a>
                </div>

                <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2">
                  <span className="flex items-center gap-1 font-medium text-slate-600 dark:text-slate-400">
                    <MapPin className="h-3 w-3 text-red-500" /> {item.location}
                  </span>
                  <span className="flex items-center gap-1 font-medium text-slate-500">
                    Source: {item.source} <ExternalLink className="h-3 w-3 text-slate-400" />
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </GlassCard>
  )
}
