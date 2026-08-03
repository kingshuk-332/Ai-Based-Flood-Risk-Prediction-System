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
      case 'hospital': return 'bg-red-500/10 text-red-600 dark:text-red-400'
      case 'shelter': return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
      case 'police': return 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
      case 'fire': return 'bg-orange-500/10 text-orange-600 dark:text-orange-400'
      case 'ndrf': return 'bg-purple-500/10 text-purple-600 dark:text-purple-400'
      default: return 'bg-slate-500/10 text-slate-600'
    }
  }

  return (
    <GlassCard className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-800 dark:text-white text-lg">Emergency Services &amp; Relief</h3>
          <p className="text-xs text-slate-500">Nearby response centers, medical facilities &amp; hotlines</p>
        </div>

        {/* Quick Helplines */}
        <div className="flex flex-wrap gap-2">
          {HELPLINE_NUMBERS.slice(0, 3).map((h, i) => (
            <a
              key={i}
              href={`tel:${h.number.replace(/[^0-9]/g, '')}`}
              className="flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600 transition hover:bg-red-100 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-400"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              <span>{h.name}: <strong>{h.number}</strong></span>
            </a>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-4 flex flex-wrap gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                isActive
                  ? 'bg-primary text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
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
            className="flex flex-col justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 transition hover:border-primary/30 hover:bg-white dark:border-slate-800/80 dark:bg-slate-900/40"
          >
            <div>
              <div className="mb-1.5 flex items-start justify-between gap-2">
                <h4 className="font-bold text-slate-800 dark:text-white text-sm line-clamp-1">{item.name}</h4>
                <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase shrink-0 ${getServiceBadgeColor(item.type)}`}>
                  {item.type}
                </span>
              </div>
              <p className="text-xs text-slate-500 line-clamp-1">{item.address}</p>
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-2 text-xs">
              <a
                href={`tel:${item.phone.replace(/[^0-9]/g, '')}`}
                className="flex items-center gap-1 font-bold text-slate-700 hover:text-primary dark:text-slate-300"
              >
                <Phone className="h-3.5 w-3.5 text-emerald-500" />
                {item.phone}
              </a>

              <div className="flex items-center gap-2">
                {item.distance && (
                  <span className="text-[11px] font-semibold text-slate-400">{item.distance} km away</span>
                )}
                <a
                  href={item.navigationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 rounded-lg bg-primary/10 px-2 py-1 text-[11px] font-bold text-primary hover:bg-primary hover:text-white transition"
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
