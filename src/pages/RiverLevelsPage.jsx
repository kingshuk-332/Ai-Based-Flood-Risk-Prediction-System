import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import PageTransition from '@/components/common/PageTransition.jsx'
import RiverWaterLevel from '@/components/monitoring/RiverWaterLevel.jsx'

export default function RiverLevelsPage() {
  return (
    <PageTransition className="container py-6 space-y-6">
      <Breadcrumbs items={[{ label: 'River Water Levels' }]} />
      <div className="border-b border-eco-border pb-4">
        <span className="text-[10px] font-bold tracking-wider uppercase text-eco-primary font-mono">
          Hydrometric Gauge Network
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-eco-text tracking-tight">
          River Water Level Stations
        </h1>
        <p className="text-xs sm:text-sm text-eco-muted mt-0.5">
          Open-Meteo river discharge forecasts, statutory CWC danger marks, and gauge telemetry
        </p>
      </div>

      <RiverWaterLevel />
    </PageTransition>
  )
}
