import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Sparkles, Map, CloudRain, Waves, Bell, Shield,
  Video, History, FileText, Settings, LogOut, ShieldCheck,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext.jsx'
import { useLanguage } from '@/context/LanguageContext.jsx'

const ITEMS = [
  { to: '/dashboard', key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/predictions', key: 'prediction', label: 'AI Risk Predictions', icon: Sparkles },
  { to: '/flood-map', key: 'districts', label: 'GIS Flood Map', icon: Map },
  { to: '/weather', key: 'weather', label: 'Live Weather', icon: CloudRain },
  { to: '/river-levels', key: 'riverLevels', label: 'River Water Levels', icon: Waves },
  { to: '/alerts', key: 'alerts', label: 'Real-Time Alerts', icon: Bell },
  { to: '/emergency', key: 'emergency', label: 'Emergency Services', icon: Shield },
  { to: '/live-cameras', key: 'cameras', label: 'Live CCTV Feeds', icon: Video },
  { to: '/historical-data', key: 'historicalAnalytics', label: 'Historical Analysis', icon: History },
  { to: '/reports', key: 'reports', label: 'Reports', icon: FileText },
  { to: '/settings', key: 'settings', label: 'Settings', icon: Settings },
]

function isItemActive(itemTo, location) {
  const [itemPath, itemHash] = itemTo.split('#')
  if (location.pathname !== itemPath) return false
  const currentHash = location.hash.replace('#', '')
  return (itemHash || '') === currentHash
}

export default function Sidebar() {
  const { isAdmin, logout } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const location = useLocation()

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  const linkClass = (active) =>
    `flex items-center gap-3 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
      active
        ? 'bg-primary text-white shadow-soft'
        : 'text-slate-600 hover:bg-primary/10 hover:text-primary dark:text-slate-300'
    }`

  return (
    <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-60 shrink-0 flex-col border-r border-slate-100 bg-white/60 p-3.5 backdrop-blur-xl lg:flex dark:border-slate-800 dark:bg-slate-950/40">
      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto pr-1 scrollbar-thin">
        {ITEMS.map((item) => (
          <Link key={item.key} to={item.to} className={linkClass(isItemActive(item.to, location))}>
            <item.icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{item.label || t(item.key)}</span>
          </Link>
        ))}

        {isAdmin && (
          <Link to="/admin" className={linkClass(location.pathname === '/admin')}>
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span className="truncate">{t('adminPanel')}</span>
          </Link>
        )}
      </nav>
      <button
        onClick={handleLogout}
        className="mt-2 flex items-center gap-3 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-500 hover:bg-risk-extreme/10 hover:text-risk-extreme"
      >
        <LogOut className="h-4 w-4 shrink-0" />
        {t('logout')}
      </button>
    </aside>
  )
}
