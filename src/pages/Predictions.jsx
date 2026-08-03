import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import PredictionPanel from '@/components/dashboard/PredictionPanel.jsx'
import { useLanguage } from '@/context/LanguageContext.jsx'

export default function Predictions() {
  const { t } = useLanguage()
  return (
    <div className="container py-6">
      <Breadcrumbs items={[{ label: 'Predictions' }]} />
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800 dark:text-white">{t('predictionsTitle')}</h1>
        <p className="text-sm text-slate-500">{t('predictionsSubtitle')}</p>
      </div>
      <PredictionPanel />
    </div>
  )
}
