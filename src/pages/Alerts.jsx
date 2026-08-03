import { useState } from 'react'
import { Share2, Download, BellRing, Clock, MapPin } from 'lucide-react'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import RiskBadge from '@/components/common/RiskBadge.jsx'
import AlertsPanel from '@/components/monitoring/AlertsPanel.jsx'
import { useLiveAlerts } from '@/hooks/useLiveAlerts.js'
import { useLiveWeather } from '@/hooks/useLiveWeather.js'
import { alerts as fallbackAlerts } from '@/data/dummyData.js'
import { useToast } from '@/components/common/Toast.jsx'
import { downloadPdf, shareOrCopy } from '@/lib/export.js'
import { useLanguage } from '@/context/LanguageContext.jsx'

export default function Alerts() {
  const toast = useToast()
  const { t } = useLanguage()
  const weatherState = useLiveWeather()
  const liveAlerts = useLiveAlerts(weatherState, [])

  const grouped = ['extreme', 'high', 'moderate', 'safe'].map((level) => ({
    level,
    items: fallbackAlerts.filter((a) => a.level === level),
  }))

  const handleShare = async (a) => {
    const result = await shareOrCopy({
      title: `Flood Alert — ${a.district}`,
      text: `${a.district}: ${a.level} risk. Expected level ${a.expectedLevel}. ${a.action}`,
    })
    if (result === 'shared') toast?.showToast('Alert shared', 'success')
    if (result === 'copied') toast?.showToast('Alert copied to clipboard', 'success')
  }

  const handlePdf = (a) => {
    downloadPdf({
      title: `Flood Alert — ${a.district}`,
      subtitle: `Issued ${new Date(a.time).toLocaleString()}`,
      rows: [
        ['Risk level', a.level],
        ['Expected level', a.expectedLevel],
        ['Recommended action', a.action],
      ],
      filename: `alert-${a.district.toLowerCase()}.pdf`,
    })
    toast?.showToast('PDF downloaded', 'success')
  }

  return (
    <div className="container py-6 space-y-6">
      <Breadcrumbs items={[{ label: 'Alerts' }]} />
      <div>
        <h1 className="text-2xl font-bold text-slate-800 dark:text-white">{t('alertsTitle')}</h1>
        <p className="text-sm text-slate-500">{t('alertsSubtitle')}</p>
      </div>

      {/* Real-Time Live Alerts Panel */}
      <AlertsPanel alerts={liveAlerts} />

      {/* District Alert Cards with Export/Share */}
      <div>
        <h3 className="mb-4 text-lg font-bold text-slate-800 dark:text-white">Active District Alerts &amp; Advisories</h3>
        {grouped.map((group) => group.items.length > 0 && (
          <div key={group.level} className="mb-6">
            <div className="mb-3 flex items-center gap-2">
              <RiskBadge level={group.level} />
              <span className="text-sm text-slate-400">({group.items.length})</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {group.items.map((a) => (
                <GlassCard key={a.id}>
                  <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-white">
                    <MapPin className="h-4 w-4 text-primary" /> {a.district}
                  </div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs text-slate-400">
                    <Clock className="h-3.5 w-3.5" /> {new Date(a.time).toLocaleString()}
                  </p>
                  <p className="mb-1 text-sm"><strong>Expected Level:</strong> {a.expectedLevel}</p>
                  <p className="mb-4 text-sm text-slate-600 dark:text-slate-300">{a.action}</p>
                  <div className="flex gap-2">
                    <button onClick={() => handleShare(a)} className="btn-outline flex-1 !py-2 text-xs">
                      <Share2 className="h-3.5 w-3.5" /> Share
                    </button>
                    <button onClick={() => handlePdf(a)} className="btn-outline flex-1 !py-2 text-xs">
                      <Download className="h-3.5 w-3.5" /> PDF
                    </button>
                    <button
                      onClick={() => toast?.showToast('Notification queued (connect a push/SMS backend to send it for real)', 'info')}
                      className="btn-gradient flex-1 !py-2 text-xs"
                    >
                      <BellRing className="h-3.5 w-3.5" /> Notify
                    </button>
                  </div>
                </GlassCard>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
