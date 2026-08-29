import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import PageTransition from '@/components/common/PageTransition.jsx'
import PredictionPanel from '@/components/dashboard/PredictionPanel.jsx'
import { useLanguage } from '@/context/LanguageContext.jsx'

export default function Predictions() {
  const { t } = useLanguage()
  return (
    <PageTransition className="container py-6 space-y-6">
      <Breadcrumbs items={[{ label: 'Predictions' }]} />
      <div className="border-b border-eco-border pb-4">
        <span className="text-[10px] font-bold tracking-wider uppercase text-eco-primary font-mono">
          Machine Learning Forecast
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-eco-text tracking-tight">
          {t('predictionsTitle')}
        </h1>
        <p className="text-xs sm:text-sm text-eco-muted mt-0.5">
          {t('predictionsSubtitle')}
        </p>
      </div>
      <PredictionPanel />
    </PageTransition>
  )
}
