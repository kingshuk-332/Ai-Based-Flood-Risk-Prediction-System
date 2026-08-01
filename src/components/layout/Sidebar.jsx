import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard, Sparkles, Map, CloudRain, Waves, History,
  BarChart3, FileText, Settings, LogOut,
} from 'lucide-react'

const ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/predictions', label: 'Prediction', icon: Sparkles },
  { to: '/flood-map', label: 'Districts', icon: Map },
  { to: '/dashboard#weather', label: 'Weather', icon: CloudRain },
  { to: '/flood-map#rivers', label: 'River Levels', icon: Waves },
  { to: '/historical-data', label: 'Historical Floods', icon: History },
  { to: '/historical-data#analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export default function Sidebar() {
  return (
    <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-60 shrink-0 flex-col border-r border-slate-100 bg-white/60 p-4 backdrop-blur-xl lg:flex dark:border-slate-800 dark:bg-slate-950/40">
      <nav className="flex flex-1 flex-col gap-1">
        {ITEMS.map((item) => (
          <NavLink
            key={item.label}
            to={item.to}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                isActive
                  ? 'bg-primary text-white shadow-soft'
                  : 'text-slate-600 hover:bg-primary/10 hover:text-primary dark:text-slate-300'
              }`
            }
          >
            <item.icon className="h-4.5 w-4.5" />
            {item.label}
          </NavLink>
        ))}
      </nav>
      <button className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-500 hover:bg-risk-extreme/10 hover:text-risk-extreme">
        <LogOut className="h-4.5 w-4.5" />
        Logout
      </button>
    </aside>
  )
}
