import { Share2, Download, BellRing, Clock, MapPin } from 'lucide-react'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import RiskBadge from '@/components/common/RiskBadge.jsx'
import { alerts } from '@/data/dummyData.js'
import { useToast } from '@/components/common/Toast.jsx'

export default function Alerts() {
  const toast = useToast()
  const grouped = ['extreme', 'high', 'moderate', 'safe'].map((level) => ({
    level,
    items: alerts.filter((a) => a.level === level),
  }))

  return (
    <div className="container py-6">
      <Breadcrumbs items={[{ label: 'Alerts' }]} />
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800 dark:text-white">Emergency Alerts</h1>
        <p className="text-sm text-slate-500">Live flood alerts issued for districts across Assam.</p>
      </div>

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
                  <button onClick={() => toast?.showToast('Alert shared', 'info')} className="btn-outline flex-1 !py-2 text-xs">
                    <Share2 className="h-3.5 w-3.5" /> Share
                  </button>
                  <button onClick={() => toast?.showToast('PDF download started', 'success')} className="btn-outline flex-1 !py-2 text-xs">
                    <Download className="h-3.5 w-3.5" /> PDF
                  </button>
                  <button onClick={() => toast?.showToast('Notification sent', 'success')} className="btn-gradient flex-1 !py-2 text-xs">
                    <BellRing className="h-3.5 w-3.5" /> Notify
                  </button>
                </div>
              </GlassCard>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
