import { useState } from 'react'
import { Moon, Bell, Globe, SlidersHorizontal, UserCog, Save } from 'lucide-react'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import { useToast } from '@/components/common/Toast.jsx'

function Toggle({ checked, onChange }) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className={`h-6 w-11 rounded-full transition-colors ${checked ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-700'}`}
    >
      <span
        className={`block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-[22px]' : ''
        }`}
      />
    </button>
  )
}

export default function Settings() {
  const toast = useToast()
  const [darkModePref, setDarkModePref] = useState(false)
  const [notifs, setNotifs] = useState({ email: true, sms: true, push: false })
  const [language, setLanguage] = useState('English')
  const [threshold, setThreshold] = useState(65)
  const [account, setAccount] = useState({ name: 'Admin User', email: 'admin@floodguard.assam.gov.in' })

  const save = () => toast?.showToast('Settings saved', 'success')

  return (
    <div className="container py-6">
      <Breadcrumbs items={[{ label: 'Settings' }]} />
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800 dark:text-white">Settings</h1>
        <p className="text-sm text-slate-500">Manage your dashboard preferences and account.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassCard>
          <div className="mb-4 flex items-center gap-2">
            <Moon className="h-4.5 w-4.5 text-primary" />
            <h3 className="font-semibold text-slate-800 dark:text-white">Theme</h3>
          </div>
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-600 dark:text-slate-300">Prefer dark interface</p>
            <Toggle checked={darkModePref} onChange={setDarkModePref} />
          </div>
        </GlassCard>

        <GlassCard delay={0.05}>
          <div className="mb-4 flex items-center gap-2">
            <Bell className="h-4.5 w-4.5 text-primary" />
            <h3 className="font-semibold text-slate-800 dark:text-white">Notifications</h3>
          </div>
          <div className="space-y-3">
            {Object.entries(notifs).map(([k, v]) => (
              <div key={k} className="flex items-center justify-between">
                <p className="text-sm capitalize text-slate-600 dark:text-slate-300">{k} alerts</p>
                <Toggle checked={v} onChange={(val) => setNotifs((n) => ({ ...n, [k]: val }))} />
              </div>
            ))}
          </div>
        </GlassCard>

        <GlassCard delay={0.1}>
          <div className="mb-4 flex items-center gap-2">
            <Globe className="h-4.5 w-4.5 text-primary" />
            <h3 className="font-semibold text-slate-800 dark:text-white">Language</h3>
          </div>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white/70 px-3.5 py-2.5 text-sm outline-none ring-primary/30 focus:ring-2 dark:border-slate-700 dark:bg-slate-900/60"
          >
            {['English', 'Assamese', 'Hindi', 'Bengali'].map((l) => <option key={l}>{l}</option>)}
          </select>
        </GlassCard>

        <GlassCard delay={0.15}>
          <div className="mb-4 flex items-center gap-2">
            <SlidersHorizontal className="h-4.5 w-4.5 text-primary" />
            <h3 className="font-semibold text-slate-800 dark:text-white">Prediction Threshold</h3>
          </div>
          <div className="mb-1 flex justify-between text-sm text-slate-600 dark:text-slate-300">
            <span>Alert when probability exceeds</span>
            <span className="font-semibold text-primary">{threshold}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            className="w-full accent-primary"
          />
        </GlassCard>

        <GlassCard delay={0.2} className="lg:col-span-2">
          <div className="mb-4 flex items-center gap-2">
            <UserCog className="h-4.5 w-4.5 text-primary" />
            <h3 className="font-semibold text-slate-800 dark:text-white">Account Settings</h3>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-600 dark:text-slate-300">Full Name</label>
              <input
                value={account.name}
                onChange={(e) => setAccount((a) => ({ ...a, name: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white/70 px-3.5 py-2.5 text-sm outline-none ring-primary/30 focus:ring-2 dark:border-slate-700 dark:bg-slate-900/60"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-600 dark:text-slate-300">Email</label>
              <input
                value={account.email}
                onChange={(e) => setAccount((a) => ({ ...a, email: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white/70 px-3.5 py-2.5 text-sm outline-none ring-primary/30 focus:ring-2 dark:border-slate-700 dark:bg-slate-900/60"
              />
            </div>
          </div>
        </GlassCard>
      </div>

      <button onClick={save} className="btn-gradient mt-6">
        <Save className="h-4 w-4" /> Save Settings
      </button>
    </div>
  )
}
