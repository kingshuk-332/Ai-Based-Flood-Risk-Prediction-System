import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import PredictionPanel from '@/components/dashboard/PredictionPanel.jsx'

export default function Predictions() {
  return (
    <div className="container py-6">
      <Breadcrumbs items={[{ label: 'Predictions' }]} />
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800 dark:text-white">AI Flood Prediction</h1>
        <p className="text-sm text-slate-500">Adjust the environmental parameters and run the ML model to estimate flood risk.</p>
      </div>
      <PredictionPanel />
    </div>
  )
}
