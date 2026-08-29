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
          bg: 'bg-red-500/10 border-red-500/30 text-red-400',
          badge: 'bg-red-500 text-white',
          icon: AlertTriangle,
          iconColor: 'text-red-400',
        }
      case 'high':
        return {
          bg: 'bg-eco-coral/10 border-eco-coral/30 text-eco-coral',
          badge: 'bg-eco-coral text-white',
          icon: CloudRain,
          iconColor: 'text-eco-coral',
        }
      case 'warning':
        return {
          bg: 'bg-amber-500/10 border-amber-500/30 text-amber-400',
          badge: 'bg-amber-500 text-white',
          icon: Waves,
          iconColor: 'text-amber-400',
        }
      default:
        return {
          bg: 'bg-eco-primary/10 border-eco-primary/30 text-eco-primary',
          badge: 'bg-eco-primary text-white',
          icon: Bell,
          iconColor: 'text-eco-primary',
        }
    }
  }

  return (
    <GlassCard className="p-5 space-y-4">
      <div className="flex items-center justify-between border-b border-eco-border pb-3">
        <div className="flex items-center gap-2">
          <div className="relative">
            <Bell className="h-5 w-5 text-eco-coral animate-bounce" />
            <span className="absolute -top-1 -right-1 flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-eco-coral opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-eco-coral" />
            </span>
          </div>
          <h3 className="font-bold text-eco-text text-sm">Real-Time Disaster Broadcast Feed</h3>
        </div>

        <button
          onClick={() => setMuted(!muted)}
          title={muted ? 'Unmute alert audio' : 'Mute alert audio'}
          className="flex items-center gap-1.5 rounded-lg border border-eco-border bg-eco-surface px-2.5 py-1 text-xs font-semibold text-eco-text hover:bg-eco-surface-light transition"
        >
          {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5 text-eco-primary" />}
          <span>{muted ? 'Audio Muted' : 'Audio On'}</span>
        </button>
      </div>

      <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
        {activeAlerts.length === 0 ? (
          <div className="p-8 text-center text-xs font-mono text-eco-muted">
            No active emergency alerts in this catchment window.
          </div>
        ) : (
          activeAlerts.map((alert) => {
            const style = getAlertStyle(alert.level)
            const Icon = style.icon

            return (
              <div
                key={alert.id}
                className={`relative flex items-start gap-3 rounded-xl border p-3.5 transition-all ${style.bg}`}
              >
                <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-eco-bg border border-eco-border shadow-sm ${style.iconColor}`}>
                  <Icon className="h-4 w-4" />
                </span>

                <div className="flex-1 pr-6">
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-xs text-eco-text">{alert.title}</h4>
                    <span className={`rounded px-1.5 py-0.2 text-[9px] font-extrabold font-mono uppercase ${style.badge}`}>
                      {alert.level}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-eco-text/90 leading-relaxed">{alert.message}</p>
                  <p className="mt-1 text-[10px] font-mono text-eco-muted">
                    Issued: {new Date(alert.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>

                <button
                  onClick={() => handleDismiss(alert.id)}
                  className="absolute right-3 top-3 text-eco-muted hover:text-eco-text"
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
