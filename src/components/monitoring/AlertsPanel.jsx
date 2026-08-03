import { useState } from 'react'
import { Bell, AlertTriangle, CloudRain, Waves, Volume2, VolumeX, X } from 'lucide-react'
import GlassCard from '@/components/common/GlassCard.jsx'

export default function AlertsPanel({ alerts = [] }) {
  const [muted, setMuted] = useState(false)
  const [dismissed, setDismissed] = useState([])

  const handleDismiss = (id) => {
    setDismissed((prev) => [...prev, id])
  }

  const activeAlerts = alerts.filter((a) => !dismissed.includes(a.id))

  const getAlertStyle = (level) => {
    switch (level) {
      case 'extreme':
        return {
          bg: 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-400',
          badge: 'bg-red-500 text-white',
          icon: AlertTriangle,
          iconColor: 'text-red-500',
        }
      case 'high':
        return {
          bg: 'bg-orange-500/10 border-orange-500/30 text-orange-700 dark:text-orange-400',
          badge: 'bg-orange-500 text-white',
          icon: CloudRain,
          iconColor: 'text-orange-500',
        }
      case 'warning':
        return {
          bg: 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400',
          badge: 'bg-amber-500 text-white',
          icon: Waves,
          iconColor: 'text-amber-500',
        }
      default:
        return {
          bg: 'bg-blue-500/10 border-blue-500/30 text-blue-700 dark:text-blue-400',
          badge: 'bg-blue-500 text-white',
          icon: Bell,
          iconColor: 'text-blue-500',
        }
    }
  }

  return (
    <GlassCard className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="relative">
            <Bell className="h-5 w-5 text-red-500 animate-bounce" />
            <span className="absolute -top-1 -right-1 flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500" />
            </span>
          </div>
          <h3 className="font-bold text-slate-800 dark:text-white">Real-Time Disaster Alerts</h3>
        </div>

        <button
          onClick={() => setMuted(!muted)}
          title={muted ? 'Unmute alert sounds' : 'Mute alert sounds'}
          className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white/70 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300"
        >
          {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5 text-primary" />}
          <span>{muted ? 'Muted' : 'Audio On'}</span>
        </button>
      </div>

      <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
        {activeAlerts.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-400">
            No active emergency alerts at this time.
          </div>
        ) : (
          activeAlerts.map((alert) => {
            const style = getAlertStyle(alert.level)
            const Icon = style.icon

            return (
              <div
                key={alert.id}
                className={`relative flex items-start gap-3 rounded-xl border p-3.5 transition-all animate-fadeIn ${style.bg}`}
              >
                <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/80 shadow-sm dark:bg-slate-900/80 ${style.iconColor}`}>
                  <Icon className="h-4 w-4" />
                </span>

                <div className="flex-1 pr-6">
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-sm">{alert.title}</h4>
                    <span className={`rounded px-1.5 py-0.2 text-[9px] font-extrabold uppercase ${style.badge}`}>
                      {alert.level}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs opacity-90">{alert.message}</p>
                  <p className="mt-1 text-[10px] opacity-70">
                    Issued: {new Date(alert.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>

                <button
                  onClick={() => handleDismiss(alert.id)}
                  className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )
          })
        )}
      </div>
    </GlassCard>
  )
}
