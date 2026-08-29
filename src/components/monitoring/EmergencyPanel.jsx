import { useState } from 'react'
import {
  Phone, Navigation, Building2, Shield, Flame, Tent, HeartPulse, PhoneCall
} from 'lucide-react'
import GlassCard from '@/components/common/GlassCard.jsx'
import {
  getAllEmergencyServices, HELPLINE_NUMBERS
} from '@/services/emergencyApi.js'

export default function EmergencyPanel({ userLat = 26.1445, userLng = 91.7362 }) {
  const [activeTab, setActiveTab] = useState('all')

  const services = getAllEmergencyServices(userLat, userLng)

  const filteredServices = activeTab === 'all'
    ? services
    : services.filter((s) => s.type === activeTab)

  const tabs = [
    { id: 'all', label: 'All Services', icon: Building2 },
    { id: 'hospital', label: 'Hospitals', icon: HeartPulse, color: '#EF4444' },
    { id: 'shelter', label: 'Relief Camps', icon: Tent, color: '#22C55E' },
    { id: 'police', label: 'Police', icon: Shield, color: '#3B82F6' },
    { id: 'fire', label: 'Fire Dept', icon: Flame, color: '#F97316' },
    { id: 'ndrf', label: 'NDRF', icon: Shield, color: '#8B5CF6' },
  ]

  const getServiceBadgeColor = (type) => {
    switch (type) {
      case 'hospital': return 'bg-red-500/15 border border-red-500/30 text-red-400'
      case 'shelter': return 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-400'
      case 'police': return 'bg-blue-500/15 border border-blue-500/30 text-blue-400'
      case 'fire': return 'bg-eco-coral/15 border border-eco-coral/30 text-eco-coral'
      case 'ndrf': return 'bg-purple-500/15 border border-purple-500/30 text-purple-400'
      default: return 'bg-eco-muted/15 border border-eco-border text-eco-muted'
    }
  }

  return (
    <GlassCard className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-eco-border pb-3">
        <div>
          <h3 className="font-bold text-eco-text text-base">Emergency Services &amp; Relief Operations</h3>
          <p className="text-xs text-eco-muted">Nearby response centers, medical facilities &amp; disaster hotlines</p>
        </div>

        {/* Quick Helplines */}
        <div className="flex flex-wrap gap-2">
          {HELPLINE_NUMBERS.slice(0, 3).map((h, i) => (
            <a
              key={i}
              href={`tel:${h.number.replace(/[^0-9]/g, '')}`}
              className="flex items-center gap-1.5 rounded-xl border border-eco-coral/30 bg-eco-coral/10 px-3 py-1 text-xs font-bold text-eco-coral transition hover:bg-eco-coral/20"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              <span>{h.name}: <strong className="font-mono">{h.number}</strong></span>
            </a>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-eco-border pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                isActive
                  ? 'bg-eco-primary text-white shadow-eco-glow'
                  : 'bg-eco-bg border border-eco-border text-eco-muted hover:text-eco-text hover:bg-eco-surface-light'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* Services Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 max-h-[440px] overflow-y-auto pr-1">
        {filteredServices.map((item) => (
          <div
            key={item.id}
            className="flex flex-col justify-between rounded-xl border border-eco-border bg-eco-bg/60 p-3.5 transition hover:border-eco-primary/40 hover:bg-eco-surface-light"
          >
            <div>
              <div className="mb-1.5 flex items-start justify-between gap-2">
                <h4 className="font-bold text-eco-text text-xs line-clamp-1">{item.name}</h4>
                <span className={`rounded px-2 py-0.5 text-[9px] font-bold uppercase shrink-0 ${getServiceBadgeColor(item.type)}`}>
                  {item.type}
                </span>
              </div>
              <p className="text-[11px] text-eco-muted line-clamp-1">{item.address}</p>
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-eco-border/60 pt-2 text-xs">
              <a
                href={`tel:${item.phone.replace(/[^0-9]/g, '')}`}
                className="flex items-center gap-1 font-mono font-bold text-eco-text hover:text-eco-primary"
              >
                <Phone className="h-3.5 w-3.5 text-emerald-400" />
                {item.phone}
              </a>

              <div className="flex items-center gap-2">
                {item.distance && (
                  <span className="text-[10px] font-mono text-eco-muted">{item.distance} km</span>
                )}
                <a
                  href={item.navigationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 rounded-lg bg-eco-primary/15 border border-eco-primary/30 px-2 py-1 text-[10px] font-bold text-eco-primary hover:bg-eco-primary hover:text-white transition"
                >
                  <Navigation className="h-3 w-3" /> Nav
                </a>
              </div>
            </div>
          </div>
        ))}
      </div>
    </GlassCard>
  )
}
