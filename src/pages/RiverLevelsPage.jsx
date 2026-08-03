import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import RiverWaterLevel from '@/components/monitoring/RiverWaterLevel.jsx'

export default function RiverLevelsPage() {
  return (
    <div className="container py-6 space-y-6">
      <Breadcrumbs items={[{ label: 'River Water Levels' }]} />
      <div>
        <h1 className="text-2xl font-bold text-slate-800 dark:text-white">River Water Level Stations</h1>
        <p className="text-sm text-slate-500">Live river flow discharge, danger thresholds, trend analytics &amp; sparklines</p>
      </div>

      <RiverWaterLevel />
    </div>
  )
}
