import { useState, useEffect } from 'react'
import { Share2, Download, BellRing, Clock, MapPin } from 'lucide-react'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import RiskBadge from '@/components/common/RiskBadge.jsx'
import PageTransition from '@/components/common/PageTransition.jsx'
import AlertsPanel from '@/components/monitoring/AlertsPanel.jsx'
import { useLiveAlerts } from '@/hooks/useLiveAlerts.js'
import { useLiveWeather } from '@/hooks/useLiveWeather.js'
import { alerts as fallbackAlerts } from '@/data/dummyData.js'
import { useToast } from '@/components/common/Toast.jsx'
import { downloadPdf, shareOrCopy } from '@/lib/export.js'
import { useLanguage } from '@/context/LanguageContext.jsx'
import api from '@/services/api.js'

export default function Alerts() {
  const toast = useToast()
  const { t } = useLanguage()
  const weatherState = useLiveWeather()
  const [alertsList, setAlertsList] = useState(fallbackAlerts)
  const liveAlerts = useLiveAlerts(weatherState, [])

  useEffect(() => {
    let cancelled = false
    api
      .getAlerts()
      .then((data) => {
        if (!cancelled && Array.isArray(data) && data.length > 0) {
          setAlertsList(data)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const grouped = ['extreme', 'high', 'moderate', 'safe'].map((level) => ({
    level,
    items: alertsList.filter((a) => a.level === level),
  }))

  const handleShare = async (a) => {
    try {
      const result = await shareOrCopy({
        title: `Flood Alert — ${a.district}`,
        text: `${a.district}: ${a.level} risk. Expected level ${a.expectedLevel}. ${a.action}`,
      })
      if (result === 'shared') toast?.showToast('Alert shared', 'success')
      if (result === 'copied') toast?.showToast('Alert copied to clipboard', 'success')
    } catch {
      toast?.showToast('Unable to share alert.', 'error')
    }
  }

  const handlePdf = async (a) => {
    try {
      await downloadPdf({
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
    } catch (err) {
      toast?.showToast(err?.message || 'Failed to export alert PDF. Please retry.', 'error')
    }
  }

  return (
    <PageTransition className="container py-6 space-y-6">
      <Breadcrumbs items={[{ label: 'Real-Time Alerts' }]} />
      <div className="border-b border-eco-border pb-4">
        <span className="text-[10px] font-bold tracking-wider uppercase text-eco-coral font-mono">
          Emergency Broadcast Matrix
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-eco-text tracking-tight">
          {t('alertsTitle')}
        </h1>
        <p className="text-xs sm:text-sm text-eco-muted mt-0.5">
          {t('alertsSubtitle')}
        </p>
      </div>

      {/* Real-Time Live Alerts Panel */}
      <AlertsPanel alerts={liveAlerts} />

      {/* District Alert Cards with Export/Share */}
      <div className="space-y-6">
        <div className="flex items-center justify-between border-b border-eco-border pb-2">
          <h3 className="text-base font-bold text-eco-text">
            Active District Alerts &amp; Advisories
          </h3>
          <span className="text-xs font-mono tabular-nums text-eco-muted">
            Total Broadcasts: {alertsList.length}
          </span>
        </div>

        {grouped.map(
          (group) =>
            group.items.length > 0 && (
              <div key={group.level} className="space-y-3">
                <div className="flex items-center gap-2">
                  <RiskBadge level={group.level} />
                  <span className="text-xs font-mono tabular-nums text-eco-muted">
                    ({group.items.length} active)
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {group.items.map((a) => (
                    <GlassCard key={a.id} className="p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-sm font-bold text-eco-text">
                          <MapPin className="h-4 w-4 text-eco-primary" />
                          <span>{a.district}</span>
                        </div>
                        <span className="text-[10px] font-mono tabular-nums text-eco-muted flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {new Date(a.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <div className="rounded-xl bg-eco-bg/60 border border-eco-border p-3 space-y-1 text-xs">
                        <p className="text-eco-muted">
                          Expected Gauge Level:{' '}
                          <strong className="font-mono tabular-nums text-eco-text">{a.expectedLevel}</strong>
                        </p>
                        <p className="text-eco-text/90 leading-relaxed">{a.action}</p>
                      </div>

                      <div className="flex gap-2 pt-1">
                        <button
                          onClick={() => handleShare(a)}
                          className="flex-1 rounded-xl border border-eco-border bg-eco-bg/80 py-2 text-xs font-semibold text-eco-text hover:bg-eco-surface-light hover:text-eco-primary transition flex items-center justify-center gap-1.5 shadow-sm"
                        >
                          <Share2 className="h-3.5 w-3.5" /> Share
                        </button>
                        <button
                          onClick={() => handlePdf(a)}
                          className="flex-1 rounded-xl border border-eco-border bg-eco-bg/80 py-2 text-xs font-semibold text-eco-text hover:bg-eco-surface-light hover:text-eco-primary transition flex items-center justify-center gap-1.5 shadow-sm"
                        >
                          <Download className="h-3.5 w-3.5" /> PDF
                        </button>
                        <button
                          onClick={() =>
                            toast?.showToast(
                              'Advisory broadcast dispatched to district cell nodes.',
                              'info'
                            )
                          }
                          className="btn-coral flex-1 !py-2 text-xs flex items-center justify-center gap-1 shadow-sm"
                        >
                          <BellRing className="h-3.5 w-3.5" /> Notify
                        </button>
                      </div>
                    </GlassCard>
                  ))}
                </div>
              </div>
            )
        )}
      </div>
    </PageTransition>
  )
}
