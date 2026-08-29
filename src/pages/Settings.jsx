import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Bell, Globe, UserCog, Save, Moon, Waves, Zap } from 'lucide-react'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import PageTransition from '@/components/common/PageTransition.jsx'
import { useToast } from '@/components/common/Toast.jsx'
import { useAuth } from '@/context/AuthContext.jsx'
import { useLanguage, LANGUAGES } from '@/context/LanguageContext.jsx'

function Toggle({ checked, onChange }) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className={`h-6 w-11 rounded-full transition-colors ${checked ? 'bg-eco-primary' : 'bg-eco-bg border border-eco-border'}`}
    >
      <span
        className={`block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-[20px]' : ''
        }`}
      />
    </button>
  )
}

export default function Settings() {
  const toast = useToast()
  const { user } = useAuth()
  const context = useOutletContext() || {}
  const { theme = 'eco-teal', setTheme = () => {} } = context
  const [notifs, setNotifs] = useState({ email: true, sms: true })
  const { language, setLanguage, t } = useLanguage()
  const [account, setAccount] = useState({ name: user?.username || 'User', email: user?.email || '' })

  const save = () => toast?.showToast('Settings saved successfully', 'success')

  return (
    <PageTransition className="container py-6 space-y-6">
      <Breadcrumbs items={[{ label: 'Settings' }]} />
      <div className="border-b border-eco-border pb-4">
        <span className="text-[10px] font-bold tracking-wider uppercase text-eco-primary font-mono">
          Configuration &amp; Profiles
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-eco-text tracking-tight">
          {t('settings') || 'System & Account Settings'}
        </h1>
        <p className="text-xs sm:text-sm text-eco-muted mt-0.5">
          {t('manageDashboardPreferences') || 'Display theme, emergency alert thresholds and profile preferences.'}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Theme Selector Section */}
        <GlassCard className="p-5 space-y-4 lg:col-span-2">
          <div className="flex items-center gap-2">
            <Moon className="h-5 w-5 text-eco-primary" />
            <h3 className="font-bold text-eco-text text-sm">Theme &amp; Visual Studio Profiles</h3>
          </div>
          <p className="text-xs text-eco-muted">Choose your preferred dark analytics profile tailored for hydrological telemetry and low-light command centers.</p>
          
          <div className="grid gap-3 sm:grid-cols-3 pt-1">
            {[
              {
                id: 'eco-teal',
                name: 'Eco-Tech Teal',
                desc: 'Forest teal canvas with cyan & coral telemetry accents.',
                icon: Moon,
                color: '#06B6D4',
              },
              {
                id: 'ocean-navy',
                name: 'Ocean Midnight',
                desc: 'Obsidian navy canvas with electric sapphire & sky blue indicators.',
                icon: Waves,
                color: '#38BDF8',
              },
              {
                id: 'cyber-matrix',
                name: 'Cyber Matrix',
                desc: 'Tactical AMOLED black canvas with laser neon & emerald accents.',
                icon: Zap,
                color: '#00FF9D',
              },
            ].map((tOption) => {
              const Icon = tOption.icon
              const isSelected = theme === tOption.id
              return (
                <button
                  key={tOption.id}
                  onClick={() => setTheme(tOption.id)}
                  className={`flex flex-col justify-between rounded-xl border p-4 text-left transition ${
                    isSelected
                      ? 'border-eco-primary bg-eco-primary/10 shadow-eco-glow'
                      : 'border-eco-border bg-eco-bg/50 hover:border-eco-border/80 hover:bg-eco-surface-light'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-lg"
                      style={{ backgroundColor: `${tOption.color}20`, color: tOption.color }}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    {isSelected && (
                      <span className="rounded-full bg-eco-primary px-2 py-0.5 text-[9px] font-bold text-white font-mono uppercase">
                        Active
                      </span>
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-eco-text">{tOption.name}</p>
                    <p className="text-[11px] text-eco-muted mt-1 leading-relaxed">{tOption.desc}</p>
                  </div>
                </button>
              )
            })}
          </div>
        </GlassCard>

        {/* Emergency Notifications */}
        <GlassCard delay={0.05} className="p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-eco-coral" />
            <h3 className="font-bold text-eco-text text-sm">{t('notifications') || 'Emergency Notifications'}</h3>
          </div>
          <div className="space-y-3 pt-1">
            {Object.entries(notifs).map(([k, v]) => (
              <div key={k} className="flex items-center justify-between">
                <p className="text-xs capitalize text-eco-text">{k} broadcast alerts</p>
                <Toggle checked={v} onChange={(val) => setNotifs((n) => ({ ...n, [k]: val }))} />
              </div>
            ))}
          </div>
        </GlassCard>

        {/* Language Localization */}
        <GlassCard delay={0.1} className="p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-eco-primary" />
            <h3 className="font-bold text-eco-text text-sm">{t('language') || 'Language & Regional Localization'}</h3>
          </div>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="w-full rounded-xl border border-eco-border bg-eco-bg px-3.5 py-2.5 text-xs text-eco-text outline-none focus:border-eco-primary"
          >
            {LANGUAGES.map((l) => (
              <option key={l} value={l} className="bg-eco-surface text-eco-text">{l}</option>
            ))}
          </select>
        </GlassCard>

        {/* Operator Profile */}
        <GlassCard delay={0.2} className="p-5 space-y-4 lg:col-span-2">
          <div className="flex items-center gap-2">
            <UserCog className="h-5 w-5 text-eco-primary" />
            <h3 className="font-bold text-eco-text text-sm">{t('account') || 'Operator Profile Information'}</h3>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-eco-muted">Full Name</label>
              <input
                value={account.name}
                onChange={(e) => setAccount((a) => ({ ...a, name: e.target.value }))}
                className="w-full rounded-xl border border-eco-border bg-eco-bg px-3.5 py-2.5 text-xs text-eco-text outline-none focus:border-eco-primary"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-eco-muted">Email</label>
              <input
                value={account.email}
                onChange={(e) => setAccount((a) => ({ ...a, email: e.target.value }))}
                className="w-full rounded-xl border border-eco-border bg-eco-bg px-3.5 py-2.5 text-xs text-eco-text outline-none focus:border-eco-primary"
              />
            </div>
          </div>
        </GlassCard>
      </div>

      <button onClick={save} className="btn-gradient flex items-center gap-2 shadow-eco-glow">
        <Save className="h-4 w-4" /> {t('save') || 'Save Preferences'}
      </button>
    </PageTransition>
  )
}
