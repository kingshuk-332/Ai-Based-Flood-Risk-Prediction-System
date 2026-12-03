import { useState, useEffect, useCallback, useRef } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Waves, Sun, Moon, Zap, Bell, Menu, X, User, LogOut,
  CheckCheck, RefreshCw, AlertTriangle, ShieldCheck, ArrowRight,
  Newspaper, ExternalLink, Sparkles, Search, MapPin
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext.jsx'
import { useLanguage } from '@/context/LanguageContext.jsx'
import { useToast } from '@/components/common/Toast.jsx'
import LiveIndicator from '@/components/common/LiveIndicator.jsx'
import { districts as fallbackDistricts } from '@/data/dummyData.js'
import api from '@/services/api.js'
import { getFloodNews } from '@/services/newsApi.js'
import { IS_DEMO_MODE } from '@/lib/runtimeConfig.js'
import { scheduleLiveMonitoringPrefetch } from '@/lib/chunkPrefetch.js'

function formatTimeAgo(isoString) {
  if (!isoString) return 'Just now'
  const diff = (Date.now() - new Date(isoString).getTime()) / 1000
  if (isNaN(diff) || diff < 60) return 'Just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
}

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/flood-map', label: 'GIS Flood Map' },
  { to: '/live-monitoring', label: 'Live Monitoring', prefetch: scheduleLiveMonitoringPrefetch },
  { to: '/weather', label: 'Live Weather' },
  { to: '/river-levels', label: 'River Levels' },
  { to: '/predictions', label: 'AI Predictions' },
  { to: '/emergency', label: 'Emergency' },
  { to: '/about', label: 'About' },
]

export default function Navbar({ theme = 'dark', setTheme }) {
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [notifTab, setNotifTab] = useState('alerts') // 'alerts' | 'news'
  const [profileOpen, setProfileOpen] = useState(false)
  const [themeMenuOpen, setThemeMenuOpen] = useState(false)
  const [liveAlerts, setLiveAlerts] = useState([])
  const [liveNews, setLiveNews] = useState([])
  const [readAlertIds, setReadAlertIds] = useState(() => {
    try {
      const current = localStorage.getItem('floodpred_read_alerts')
      if (current) return JSON.parse(current)
      const legacy = localStorage.getItem('floodguard_read_alerts')
      if (legacy) {
        localStorage.setItem('floodpred_read_alerts', legacy)
        localStorage.removeItem('floodguard_read_alerts')
        return JSON.parse(legacy)
      }
      return []
    } catch {
      return []
    }
  })
  const [districtSearch, setDistrictSearch] = useState('')
  const [districtList, setDistrictList] = useState(fallbackDistricts)
  const [searchOpen, setSearchOpen] = useState(false)
  const [loadingAlerts, setLoadingAlerts] = useState(false)
  const { user, isAuthenticated, logout } = useAuth()
  const { t } = useLanguage()
  const toast = useToast()
  const navigate = useNavigate()
  const knownAlertKeysRef = useRef(new Set())
  const initialFetchDone = useRef(false)

  useEffect(() => {
    api.getDistricts?.()
      .then((res) => {
        if (Array.isArray(res) && res.length > 0) setDistrictList(res)
      })
      .catch(() => {})
  }, [])

  const fetchData = useCallback(async () => {
    setLoadingAlerts(true)
    try {
      const [alertsData, newsData] = await Promise.allSettled([
        api.getAlerts(),
        getFloodNews(),
      ])

      if (alertsData.status === 'fulfilled' && Array.isArray(alertsData.value)) {
        setLiveAlerts(alertsData.value)

        if (initialFetchDone.current) {
          const urgentLevels = new Set(['extreme', 'high', 'moderate'])
          const freshAlerts = alertsData.value.filter((a) => {
            const key = `${a.district}:${a.level}`
            return urgentLevels.has(a.level) && !knownAlertKeysRef.current.has(key)
          })
          if (freshAlerts.length > 0) {
            const first = freshAlerts[0]
            toast?.showToast(
              `⚠️ ${first.district} (${first.level.toUpperCase()}): ${first.action.slice(0, 80)}…`,
              first.level === 'extreme' ? 'warning' : 'info'
            )
            freshAlerts.forEach((a) => {
              setReadAlertIds((prev) => {
                const updated = prev.filter((id) => id !== String(a.id))
                localStorage.setItem('floodpred_read_alerts', JSON.stringify(updated))
                return updated
              })
            })
          }
        }

        alertsData.value.forEach((a) => knownAlertKeysRef.current.add(`${a.district}:${a.level}`))
        initialFetchDone.current = true
      }

      if (newsData.status === 'fulfilled' && Array.isArray(newsData.value)) {
        setLiveNews(newsData.value)
      }
    } catch (err) {
      console.warn('Could not fetch alerts/news:', err)
    } finally {
      setLoadingAlerts(false)
    }
  }, [toast])

  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, 25000)
    return () => clearInterval(interval)
  }, [fetchData])

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  const handleToggleNotif = () => {
    const nextState = !notifOpen
    setNotifOpen(nextState)
    if (nextState && liveAlerts.length > 0) {
      const allCurrentIds = liveAlerts.map((a) => String(a.id))
      setReadAlertIds((prev) => {
        const combined = Array.from(new Set([...prev, ...allCurrentIds]))
        localStorage.setItem('floodpred_read_alerts', JSON.stringify(combined))
        return combined
      })
    }
  }

  const markAllAsRead = () => {
    const allIds = liveAlerts.map((a) => String(a.id))
    setReadAlertIds(allIds)
    localStorage.setItem('floodpred_read_alerts', JSON.stringify(allIds))
  }

  const markSingleAsRead = (alertId) => {
    const strId = String(alertId)
    if (!readAlertIds.includes(strId)) {
      const updated = [...readAlertIds, strId]
      setReadAlertIds(updated)
      localStorage.setItem('floodpred_read_alerts', JSON.stringify(updated))
    }
  }

  const handleAlertClick = (alert) => {
    markSingleAsRead(alert.id)
    setNotifOpen(false)
    const districtSlug = alert.district ? alert.district.toLowerCase().replace(/\s+/g, '-') : ''
    if (districtSlug) {
      navigate(`/district/${districtSlug}`)
    } else {
      navigate('/alerts')
    }
  }

  const cycleTheme = () => {
    if (theme === 'dark') setTheme('light')
    else if (theme === 'light') setTheme('high-contrast')
    else setTheme('dark')
  }

  const unreadAlerts = liveAlerts.filter(
    (a) => !readAlertIds.includes(String(a.id)) && a.level !== 'safe'
  )
  const hasExtreme = unreadAlerts.some((a) => a.level === 'extreme' || a.level === 'high')

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const matchingDistricts = districtSearch.trim()
    ? districtList.filter((d) => d.name.toLowerCase().includes(districtSearch.toLowerCase()))
    : []

  useEffect(() => {
    if (!notifOpen && !profileOpen && !themeMenuOpen && !searchOpen) return
    const onClickOutside = (e) => {
      if (!e.target.closest('[data-dropdown]')) {
        setNotifOpen(false)
        setProfileOpen(false)
        setThemeMenuOpen(false)
        setSearchOpen(false)
      }
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [notifOpen, profileOpen, themeMenuOpen, searchOpen])

  const getAlertBadgeClass = (level) => {
    switch (level) {
      case 'extreme':
        return 'bg-red-500/15 text-red-500 dark:text-red-400 border-red-500/30'
      case 'high':
        return 'bg-eco-coral/15 text-eco-coral border-eco-coral/30'
      case 'moderate':
        return 'bg-amber-500/15 text-amber-500 dark:text-amber-400 border-amber-500/30'
      default:
        return 'bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 border-emerald-500/30'
    }
  }

  return (
    <header
      className={`fixed top-0 inset-x-0 w-full z-50 transition-all duration-300 ${
        scrolled ? 'bg-eco-bg/90 shadow-glass backdrop-blur-xl border-b border-eco-border' : 'bg-eco-bg/75 backdrop-blur-md border-b border-eco-border/50'
      }`}
    >
      <div className="container flex h-16 items-center justify-between gap-3">
        {/* Left Brand + Live Status Badge */}
        <div className="flex items-center gap-3 shrink-0">
          <Link to="/" className="flex items-center gap-2.5 font-bold text-eco-text">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-eco-primary to-eco-primary-muted text-white shadow-eco-glow">
              <Waves className="h-5 w-5" />
            </span>
            <span className="text-lg">Flood<span className="text-eco-primary">Pred</span></span>
          </Link>
          {IS_DEMO_MODE ? (
            <div className="hidden xl:flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs text-amber-300 font-bold font-sans">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
              <span>DEMO MODE</span>
            </div>
          ) : (
            <div className="hidden xl:flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-400 font-medium font-sans">
              <LiveIndicator color="green" />
              <span>Live Telemetry</span>
            </div>
          )}
        </div>

        {/* Center District Search Bar */}
        <div className="relative hidden md:block w-48 sm:w-64 lg:w-72" data-dropdown>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-eco-muted" />
            <input
              type="text"
              value={districtSearch}
              onChange={(e) => {
                setDistrictSearch(e.target.value)
                setSearchOpen(true)
              }}
              onFocus={() => setSearchOpen(true)}
              placeholder="Search 33 districts..."
              className="w-full rounded-xl border border-eco-border bg-eco-surface/70 py-1.5 pl-8 pr-3 text-xs text-eco-text placeholder-eco-muted outline-none focus:border-eco-primary transition"
            />
          </div>
          <AnimatePresence>
            {searchOpen && matchingDistricts.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="eco-glass-drawer absolute left-0 right-0 mt-1.5 max-h-60 overflow-y-auto rounded-xl p-1.5 shadow-2xl z-[700] border border-eco-border"
              >
                {matchingDistricts.slice(0, 6).map((d) => (
                  <button
                    key={d.id}
                    onClick={() => {
                      navigate(`/district/${d.id}`)
                      setDistrictSearch('')
                      setSearchOpen(false)
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-eco-surface-light text-eco-text transition"
                  >
                    <span className="flex items-center gap-1.5 font-semibold">
                      <MapPin className="h-3.5 w-3.5 text-eco-primary" />
                      {d.name}
                    </span>
                    <span className="font-mono tabular-nums text-[10px] text-eco-muted">{d.river} · {d.waterLevel}m</span>
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="flex items-center gap-2">
          {/* Theme Selector Menu / Quick Switcher */}
          <div className="relative" data-dropdown>
            <button
              onClick={() => setThemeMenuOpen(!themeMenuOpen)}
              className="flex items-center gap-1.5 rounded-xl border border-eco-border bg-eco-surface px-2.5 py-1.5 text-xs font-semibold text-eco-text hover:bg-eco-surface-light transition shadow-sm"
              aria-label="Toggle Theme"
              title="Theme options (Eco-Tech Teal, Ocean Midnight, Cyber Matrix)"
            >
              {theme === 'ocean-navy' ? (
                <Waves className="h-4 w-4 text-sky-400" />
              ) : theme === 'cyber-matrix' ? (
                <Zap className="h-4 w-4 text-emerald-400" />
              ) : (
                <Moon className="h-4 w-4 text-eco-primary" />
              )}
              <span className="hidden sm:inline capitalize">
                {theme === 'ocean-navy' ? 'Ocean Midnight' : theme === 'cyber-matrix' ? 'Cyber Matrix' : 'Eco-Tech Teal'}
              </span>
            </button>

            <AnimatePresence>
              {themeMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.95 }}
                  className="eco-glass-drawer absolute right-0 mt-2 w-52 rounded-2xl p-1.5 shadow-2xl z-[700]"
                >
                  <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-eco-muted border-b border-eco-border mb-1">
                    Theme Profile
                  </p>
                  {[
                    { id: 'eco-teal', label: 'Eco-Tech Teal', icon: Moon, desc: 'Forest canvas with cyan glow' },
                    { id: 'ocean-navy', label: 'Ocean Midnight', icon: Waves, desc: 'Obsidian navy & electric sapphire' },
                    { id: 'cyber-matrix', label: 'Cyber Matrix', icon: Zap, desc: 'AMOLED black & laser neon' },
                  ].map((tOption) => {
                    const Icon = tOption.icon
                    const isSelected = theme === tOption.id
                    return (
                      <button
                        key={tOption.id}
                        onClick={() => {
                          setTheme(tOption.id)
                          setThemeMenuOpen(false)
                        }}
                        className={`flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition ${
                          isSelected
                            ? 'bg-eco-primary/15 text-eco-primary font-bold'
                            : 'text-eco-muted hover:bg-eco-surface-light hover:text-eco-text'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs">{tOption.label}</p>
                          <p className="text-[10px] opacity-70 font-normal">{tOption.desc}</p>
                        </div>
                      </button>
                    )
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Real-Time Live Notification Center */}
          <div className="relative" data-dropdown>
            <button
              onClick={handleToggleNotif}
              className="relative rounded-full p-2 text-eco-muted transition hover:bg-eco-surface hover:text-eco-text"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5" />
              {unreadAlerts.length > 0 && (
                <>
                  {hasExtreme && (
                    <span className="absolute right-1 top-1 h-3 w-3 animate-ping rounded-full bg-eco-coral opacity-75" />
                  )}
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-eco-coral px-1 text-[10px] font-bold text-white shadow-sm font-mono">
                    {unreadAlerts.length > 9 ? '9+' : unreadAlerts.length}
                  </span>
                </>
              )}
            </button>

            <AnimatePresence>
              {notifOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  className="eco-glass-drawer absolute right-0 mt-2 w-88 sm:w-96 rounded-2xl p-0 overflow-hidden shadow-2xl z-[700]"
                >
                  {/* Header with Live Tabs */}
                  <div className="border-b border-eco-border bg-eco-surface p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-eco-text">Disaster Incident Feeds</p>
                        <span className="inline-flex items-center gap-1 rounded-full bg-eco-primary/15 px-2 py-0.5 text-[10px] font-semibold text-eco-primary">
                          <span className="h-1.5 w-1.5 rounded-full bg-eco-primary animate-pulse" />
                          Live Stream
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={fetchData}
                          disabled={loadingAlerts}
                          title="Refresh feeds"
                          className="rounded-full p-1.5 text-eco-muted hover:bg-eco-surface-light hover:text-eco-text transition"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${loadingAlerts ? 'animate-spin text-eco-primary' : ''}`} />
                        </button>
                        <button
                          onClick={() => setNotifOpen(false)}
                          className="rounded-full p-1.5 text-eco-muted hover:bg-eco-surface-light hover:text-eco-text transition"
                          aria-label="Close notifications"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Alert vs News Toggle Pills */}
                    <div className="grid grid-cols-2 gap-1 rounded-xl bg-eco-bg p-1 border border-eco-border">
                      <button
                        onClick={() => setNotifTab('alerts')}
                        className={`flex items-center justify-center gap-1.5 rounded-lg py-1 text-xs font-semibold transition ${
                          notifTab === 'alerts'
                            ? 'bg-eco-surface text-eco-text shadow-sm border border-eco-border'
                            : 'text-eco-muted hover:text-eco-text'
                        }`}
                      >
                        <AlertTriangle className="h-3 w-3 text-eco-coral" />
                        <span>Active Alerts ({liveAlerts.length})</span>
                      </button>

                      <button
                        onClick={() => setNotifTab('news')}
                        className={`flex items-center justify-center gap-1.5 rounded-lg py-1 text-xs font-semibold transition ${
                          notifTab === 'news'
                            ? 'bg-eco-surface text-eco-text shadow-sm border border-eco-border'
                            : 'text-eco-muted hover:text-eco-text'
                        }`}
                      >
                        <Newspaper className="h-3 w-3 text-eco-primary" />
                        <span>IMD News &amp; Bulletins</span>
                      </button>
                    </div>
                  </div>

                  {/* Body Content */}
                  <div className="max-h-80 space-y-1 overflow-y-auto p-2">
                    {notifTab === 'alerts' ? (
                      liveAlerts.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-8 text-center text-xs text-eco-muted">
                          <ShieldCheck className="mb-2 h-8 w-8 text-emerald-500 opacity-80" />
                          <p className="font-semibold text-eco-text">All Catchments Normal</p>
                          <p className="mt-0.5 text-eco-muted">No active warning breaches recorded.</p>
                        </div>
                      ) : (
                        liveAlerts.slice(0, 6).map((a) => {
                          const isRead = readAlertIds.includes(String(a.id))
                          return (
                            <div
                              key={a.id}
                              onClick={() => handleAlertClick(a)}
                              className={`group relative flex cursor-pointer items-start gap-2.5 rounded-xl p-2.5 text-xs transition-all hover:bg-eco-surface-light border ${
                                isRead ? 'border-transparent opacity-75' : 'border-eco-border/60 bg-eco-surface/50'
                              }`}
                            >
                              <div className="mt-0.5 shrink-0">
                                {a.level === 'extreme' || a.level === 'high' ? (
                                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-eco-coral/15 text-eco-coral">
                                    <AlertTriangle className="h-3.5 w-3.5" />
                                  </span>
                                ) : (
                                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-eco-primary/15 text-eco-primary">
                                    <Waves className="h-3.5 w-3.5" />
                                  </span>
                                )}
                              </div>

                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-1 mb-0.5">
                                  <span className="font-bold text-eco-text truncate">
                                    {a.district}
                                  </span>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <span className={`rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase font-mono tracking-wider ${getAlertBadgeClass(a.level)}`}>
                                      {a.level}
                                    </span>
                                  </div>
                                </div>
                                <p className="line-clamp-2 text-eco-muted text-[11px] leading-relaxed">
                                  {a.action}
                                </p>
                                <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-eco-muted">
                                  <span>{a.expectedLevel ? `Expected: ${a.expectedLevel}` : 'Normal flow'}</span>
                                  <span className="font-semibold text-eco-primary">{formatTimeAgo(a.time)}</span>
                                </div>
                              </div>
                            </div>
                          )
                        })
                      )
                    ) : (
                      liveNews.length === 0 ? (
                        <div className="py-8 text-center text-xs text-eco-muted font-mono">
                          Syncing live disaster bulletins…
                        </div>
                      ) : (
                        liveNews.map((n) => (
                          <a
                            key={n.id}
                            href={n.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block rounded-xl border border-eco-border bg-eco-surface/50 p-2.5 transition hover:border-eco-primary/40 hover:bg-eco-surface-light text-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-semibold text-eco-text line-clamp-2 leading-snug">
                                {n.title}
                              </p>
                              <ExternalLink className="h-3.5 w-3.5 text-eco-primary shrink-0 mt-0.5" />
                            </div>
                            <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono text-eco-muted">
                              <span className="text-eco-primary font-medium">{n.source || 'IMD / CWC'}</span>
                              <span>{n.time || 'Today'}</span>
                            </div>
                          </a>
                        ))
                      )
                    )}
                  </div>

                  {/* Footer */}
                  <div className="border-t border-eco-border p-2.5 text-center bg-eco-surface flex items-center justify-between">
                    {unreadAlerts.length > 0 && (
                      <button
                        onClick={markAllAsRead}
                        className="text-[11px] font-semibold text-eco-muted hover:text-eco-text flex items-center gap-1"
                      >
                        <CheckCheck className="h-3 w-3" />
                        <span>Mark all read</span>
                      </button>
                    )}
                    <Link
                      to="/alerts"
                      onClick={() => setNotifOpen(false)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-eco-primary hover:underline ml-auto"
                    >
                      <span>View all alerts &amp; bulletins</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {isAuthenticated && (
            <div className="relative hidden sm:block" data-dropdown>
              <button
                onClick={() => setProfileOpen(!profileOpen)}
                className="flex items-center gap-2 rounded-full border border-eco-border bg-eco-surface py-1.5 pl-1.5 pr-3 text-sm font-medium capitalize text-eco-text"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-eco-primary/15 text-eco-primary">
                  <User className="h-4 w-4" />
                </span>
                {user?.username}
                {user?.role === 'admin' && (
                  <span className="rounded-full bg-eco-primary/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-eco-primary">Admin</span>
                )}
              </button>
              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    className="eco-glass-drawer absolute right-0 mt-2 w-48 rounded-2xl p-2 shadow-2xl z-[700]"
                  >
                    <p className="truncate px-2 py-1 text-xs text-eco-muted">{user?.email}</p>
                    <button
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-eco-coral hover:bg-eco-coral/10 font-semibold"
                    >
                      <LogOut className="h-4 w-4" /> {t('logout')}
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          <button
            className="rounded-lg p-2 text-eco-muted hover:text-eco-text lg:hidden"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.nav
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t border-eco-border bg-eco-bg/95 backdrop-blur-xl lg:hidden"
          >
            <div className="container flex flex-col gap-1 py-3">
              {NAV_LINKS.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  onMouseEnter={link.prefetch}
                  onFocus={link.prefetch}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2.5 text-sm font-medium ${
                      isActive ? 'bg-eco-primary/15 text-eco-primary' : 'text-eco-muted hover:text-eco-text'
                    }`
                  }
                >
                  {link.label}
                </NavLink>
              ))}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  )
}
