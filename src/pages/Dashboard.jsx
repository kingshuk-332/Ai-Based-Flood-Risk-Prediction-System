import { Newspaper } from 'lucide-react'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import TopCards from '@/components/dashboard/TopCards.jsx'
import AssamMap from '@/components/dashboard/AssamMap.jsx'
import ChartsSection from '@/components/dashboard/ChartsSection.jsx'
import WeatherSection from '@/components/dashboard/WeatherSection.jsx'
import { newsFeed } from '@/data/dummyData.js'

export default function Dashboard() {
  return (
    <div className="container py-6">
      <Breadcrumbs items={[{ label: 'Dashboard' }]} />
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800 dark:text-white">Disaster Management Dashboard</h1>
        <p className="text-sm text-slate-500">Real-time flood monitoring across Assam · Updated just now</p>
      </div>

      <div className="mb-6">
        <TopCards />
      </div>

      <div className="mb-6 grid gap-4 xl:grid-cols-3">
        <GlassCard className="xl:col-span-2 p-0 overflow-hidden">
          <div className="p-5 pb-0">
            <h3 className="mb-3 font-semibold text-slate-800 dark:text-white">Assam Flood Risk Map</h3>
          </div>
          <div className="px-5 pb-5">
            <AssamMap height={420} />
          </div>
        </GlassCard>

        <GlassCard delay={0.1}>
          <div className="mb-3 flex items-center gap-2">
            <Newspaper className="h-4.5 w-4.5 text-primary" />
            <h3 className="font-semibold text-slate-800 dark:text-white">Latest Updates</h3>
          </div>
          <div className="space-y-3">
            {newsFeed.map((n) => (
              <div key={n.id} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{n.title}</p>
                <p className="mt-1 text-xs text-slate-400">{n.time}</p>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>

      <div className="mb-6">
        <WeatherSection />
      </div>

      <ChartsSection />
    </div>
  )
}
