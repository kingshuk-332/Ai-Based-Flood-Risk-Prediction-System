import { useState, createContext, useContext } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  LayoutDashboard, Sparkles, Map, CloudRain, Waves, Bell, Shield,
  Activity, Video, History, FileText, Settings, LogOut, ShieldCheck,
  ChevronLeft, ChevronRight,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext.jsx'
import { useLanguage } from '@/context/LanguageContext.jsx'
import { scheduleLiveMonitoringPrefetch } from '@/lib/chunkPrefetch.js'

// ── Sidebar Collapse Context ───────────────────────────────────────────────
const SidebarContext = createContext({ collapsed: true, setCollapsed: () => {} })
export const useSidebar = () => useContext(SidebarContext)
export function SidebarProvider({ children }) {
  const [collapsed, setCollapsed] = useState(true)
  return (
    <SidebarContext.Provider value={{ collapsed, setCollapsed }}>
      {children}
    </SidebarContext.Provider>
  )
}

const ITEMS = [
  { to: '/dashboard', key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/predictions', key: 'prediction', label: 'AI Risk Predictions', icon: Sparkles },
  { to: '/flood-map', key: 'districts', label: 'GIS Flood Map', icon: Map },
  { to: '/weather', key: 'weather', label: 'Live Weather', icon: CloudRain },
  { to: '/river-levels', key: 'riverLevels', label: 'River Water Levels', icon: Waves },
  { to: '/alerts', key: 'alerts', label: 'Real-Time Alerts', icon: Bell },
  { to: '/live-monitoring', key: 'liveMonitoring', label: 'Live Monitoring', icon: Activity, prefetch: scheduleLiveMonitoringPrefetch },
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
  const { collapsed, setCollapsed } = useSidebar()

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  const linkClass = (active) =>
    `flex items-center rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
      collapsed ? 'justify-center' : 'gap-3 px-3.5'
    } ${
      active
        ? 'bg-eco-primary text-white shadow-eco-glow'
        : 'text-eco-muted hover:bg-eco-primary/10 hover:text-eco-primary'
    }`

  return (
    <motion.aside
      animate={{ width: collapsed ? 64 : 240 }}
      transition={{ duration: 0.3, ease: 'easeInOut' }}
      className="sticky top-16 hidden h-[calc(100vh-4rem)] shrink-0 flex-col border-r border-eco-border bg-eco-bg/60 backdrop-blur-xl lg:flex overflow-hidden z-30"
    >
      {/* Navigation Items */}
      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-2 sidebar-scroll">
        {ITEMS.map((item) => {
          const active = isItemActive(item.to, location)
          return (
            <Link
              key={item.key}
              to={item.to}
              onMouseEnter={item.prefetch}
              onFocus={item.prefetch}
              aria-label={item.label || t(item.key)}
              className={linkClass(active)}
              title={collapsed ? (item.label || t(item.key)) : undefined}
            >
              <item.icon className="h-4 w-4 shrink-0" />
              {!collapsed && (
                <motion.span
                  initial={{ opacity: 0, width: 0 }}
                  animate={{ opacity: 1, width: 'auto' }}
                  exit={{ opacity: 0, width: 0 }}
                  className="truncate whitespace-nowrap"
                >
                  {item.label || t(item.key)}
                </motion.span>
              )}
            </Link>
          )
        })}

        {isAdmin && (
          <Link
            to="/admin"
            className={linkClass(location.pathname === '/admin')}
            title={collapsed ? t('adminPanel') : undefined}
          >
            <ShieldCheck className="h-4 w-4 shrink-0" />
            {!collapsed && (
              <span className="truncate">{t('adminPanel')}</span>
            )}
          </Link>
        )}
      </nav>

      {/* Bottom Controls */}
      <div className="border-t border-eco-border p-2 space-y-1">
        <button
          onClick={handleLogout}
          className={`flex items-center rounded-xl px-3 py-2 text-xs font-semibold text-eco-muted hover:bg-eco-coral/10 hover:text-eco-coral w-full transition-all ${
            collapsed ? 'justify-center' : 'gap-3 px-3.5'
          }`}
          title={collapsed ? t('logout') : undefined}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>{t('logout')}</span>}
        </button>

        <button
          onClick={() => setCollapsed(!collapsed)}
          className="flex items-center justify-center w-full rounded-xl py-1.5 text-eco-muted hover:bg-eco-surface-light hover:text-eco-text transition"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronLeft className="h-4 w-4" />
          )}
        </button>
      </div>
    </motion.aside>
  )
}
