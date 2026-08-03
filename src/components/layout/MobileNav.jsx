import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Map, CloudRain, Waves, Sparkles, Shield } from 'lucide-react'
import { useLanguage } from '@/context/LanguageContext.jsx'

const ITEMS = [
  { to: '/dashboard', key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/flood-map', key: 'districts', label: 'Map', icon: Map },
  { to: '/weather', key: 'weather', label: 'Weather', icon: CloudRain },
  { to: '/river-levels', key: 'riverLevels', label: 'Rivers', icon: Waves },
  { to: '/predictions', key: 'prediction', label: 'Predict', icon: Sparkles },
  { to: '/emergency', key: 'emergency', label: 'Emergency', icon: Shield },
]

export default function MobileNav() {
  const { t } = useLanguage()
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-slate-100 bg-white/95 py-1.5 backdrop-blur-xl lg:hidden dark:border-slate-800 dark:bg-slate-950/95">
      {ITEMS.map((item) => (
        <NavLink
          key={item.key}
          to={item.to}
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-medium ${
              isActive ? 'text-primary' : 'text-slate-500 dark:text-slate-400'
            }`
          }
        >
          <item.icon className="h-4.5 w-4.5" />
          {item.label || t(item.key)}
        </NavLink>
      ))}
    </nav>
  )
}
