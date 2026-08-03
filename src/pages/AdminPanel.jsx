import { useState, useEffect, useRef } from 'react'
import { ShieldCheck, Users, Database, Activity, Trash2, SlidersHorizontal, MapPinned, RefreshCcw } from 'lucide-react'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import { useToast } from '@/components/common/Toast.jsx'
import { useAuth, listAccounts, removeAccount } from '@/context/AuthContext.jsx'
import { districts as districtSeed } from '@/data/dummyData.js'
import { useLanguage } from '@/context/LanguageContext.jsx'
import api from '@/services/api.js'

const USE_BACKEND = import.meta.env.VITE_USE_BACKEND === 'true'
const RISK_LEVELS = ['safe', 'moderate', 'high', 'extreme']

export default function AdminPanel() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const toast = useToast()
  const [users, setUsers] = useState(USE_BACKEND ? [] : listAccounts())
  const [threshold, setThreshold] = useState(65)
  const [districts, setDistricts] = useState(districtSeed)
  const [ingesting, setIngesting] = useState(false)
  const [ingestSummary, setIngestSummary] = useState(null)
  const pollRef = useRef(null)

  // In backend mode, pull the real user list + system config from the
  // FastAPI /api/admin/* endpoints instead of the local demo accounts.
  useEffect(() => {
    if (!USE_BACKEND) return
    api.listUsers().then(setUsers).catch(() => toast?.showToast('Could not load users from backend', 'error'))
    api.getSystemConfig().then((cfg) => setThreshold(cfg.alert_threshold)).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Clear any in-flight ingestion poll if the panel unmounts, so it doesn't
  // keep hitting the API or calling setState after the component is gone.
  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current)
    }
  }, [])

  const removeUser = async (id) => {
    if (id === user.id) {
      toast?.showToast("You can't remove your own account", 'error')
      return
    }
    try {
      if (USE_BACKEND) {
        await api.removeUser(id)
      } else {
        removeAccount(id)
      }
      setUsers((u) => u.filter((x) => x.id !== id))
      toast?.showToast('User removed', 'success')
    } catch (err) {
      toast?.showToast(err?.response?.data?.detail || 'Failed to remove user', 'error')
    }
  }

  const handleThresholdChange = async (value) => {
    setThreshold(value)
    if (USE_BACKEND) {
      try {
        await api.updateSystemConfig(value)
      } catch {
        toast?.showToast('Failed to save threshold to backend', 'error')
      }
    }
  }

  const overrideRisk = (id, level) => {
    setDistricts((ds) => ds.map((d) => (d.id === id ? { ...d, risk: level } : d)))
    toast?.showToast('District risk level overridden', 'success')
  }

  const runIngestion = async () => {
    if (!USE_BACKEND) {
      toast?.showToast('Ingestion needs the FastAPI backend (set VITE_USE_BACKEND=true)', 'error')
      return
    }
    setIngesting(true)
    setIngestSummary(null)
    try {
      await api.runIngestion()
      // Backend runs scrapers in a background task; poll status until it settles.
      pollRef.current = setInterval(async () => {
        try {
          const state = await api.getIngestionStatus()
          if (state.status === 'done' || state.status === 'failed') {
            clearInterval(pollRef.current)
            pollRef.current = null
            setIngesting(false)
            setIngestSummary(state)
            toast?.showToast(
              state.status === 'done' ? 'Ingestion finished — see summary below' : `Ingestion failed: ${state.error}`,
              state.status === 'done' ? 'success' : 'error'
            )
          }
        } catch {
          clearInterval(pollRef.current)
          pollRef.current = null
          setIngesting(false)
          toast?.showToast('Lost connection while checking ingestion status', 'error')
        }
      }, 2000)
    } catch (err) {
      setIngesting(false)
      toast?.showToast(err?.response?.data?.detail || 'Failed to trigger ingestion', 'error')
    }
  }

  return (
    <div className="container py-6">
      <Breadcrumbs items={[{ label: 'Admin Panel' }]} />
      <div className="mb-6 flex items-center gap-2">
        <ShieldCheck className="h-6 w-6 text-primary" />
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-white">{t('adminPanelTitle')}</h1>
          <p className="text-sm text-slate-500">{t('adminPanelSubtitle')}</p>
        </div>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <GlassCard>
          <div className="flex items-center gap-3">
            <Users className="h-8 w-8 text-primary" />
            <div>
              <p className="text-xl font-bold text-slate-800 dark:text-white">{users.length}</p>
              <p className="text-xs text-slate-500">Registered users</p>
            </div>
          </div>
        </GlassCard>
        <GlassCard delay={0.05}>
          <div className="flex items-center gap-3">
            <Database className="h-8 w-8 text-primary" />
            <div>
              <p className="text-xl font-bold text-slate-800 dark:text-white">{districts.length}</p>
              <p className="text-xs text-slate-500">Districts monitored</p>
            </div>
          </div>
        </GlassCard>
        <GlassCard delay={0.1}>
          <div className="flex items-center gap-3">
            <Activity className="h-8 w-8 text-primary" />
            <div>
              <p className="text-xl font-bold text-slate-800 dark:text-white">Online</p>
              <p className="text-xs text-slate-500">Prediction API status</p>
            </div>
          </div>
        </GlassCard>
      </div>

      {/* System configuration — admin-exclusive, not shown anywhere in the user Settings page */}
      <GlassCard className="mb-6">
        <div className="mb-4 flex items-center gap-2">
          <SlidersHorizontal className="h-4.5 w-4.5 text-primary" />
          <h3 className="font-semibold text-slate-800 dark:text-white">System Alert Threshold</h3>
        </div>
        <p className="mb-3 text-xs text-slate-400">Applies to every user — this is not editable from the regular Settings page.</p>
        <div className="mb-1 flex justify-between text-sm text-slate-600 dark:text-slate-300">
          <span>Trigger district alerts when flood probability exceeds</span>
          <span className="font-semibold text-primary">{threshold}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={threshold}
          onChange={(e) => handleThresholdChange(Number(e.target.value))}
          className="w-full accent-primary"
        />
      </GlassCard>

      {/* Data ingestion control — admin-exclusive */}
      <GlassCard className="mb-6">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <RefreshCcw className={`h-4.5 w-4.5 text-primary ${ingesting ? 'animate-spin' : ''}`} />
            <h3 className="font-semibold text-slate-800 dark:text-white">Data Ingestion</h3>
          </div>
          <button onClick={runIngestion} disabled={ingesting} className="btn-outline !py-1.5 text-xs">
            {ingesting ? 'Running…' : 'Load CWC Station Snapshot'}
          </button>
        </div>
        <p className="text-xs text-slate-500">
          CWC: real gauge-station snapshot (captured 28 Jul 2026, not live — CWC has no public API to poll).
          ASDMA: historical reports already baked into the training dataset; no live feed exists to run.
        </p>
        {ingestSummary && (
          <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
            {ingestSummary.status === 'failed' ? (
              <p className="text-risk-extreme">Failed: {ingestSummary.error}</p>
            ) : (
              <>
                <p>CWC: {ingestSummary.summary?.cwc?.error || `${ingestSummary.summary?.cwc?.readings ?? 0} readings written from snapshot`}</p>
                <p>ASDMA: {ingestSummary.summary?.asdma?.note || 'no live feed implemented'}</p>
              </>
            )}
          </div>
        )}
      </GlassCard>

      {/* District risk override — admin-exclusive */}
      <GlassCard className="mb-6">
        <div className="mb-4 flex items-center gap-2">
          <MapPinned className="h-4.5 w-4.5 text-primary" />
          <h3 className="font-semibold text-slate-800 dark:text-white">District Risk Override</h3>
        </div>
        <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
          {districts.map((d) => (
            <div key={d.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/50">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{d.name}</span>
              <select
                value={d.risk}
                onChange={(e) => overrideRisk(d.id, e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs capitalize dark:border-slate-700 dark:bg-slate-900"
              >
                {RISK_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
          ))}
        </div>
      </GlassCard>

      <GlassCard>
        <h3 className="mb-4 font-semibold text-slate-800 dark:text-white">User Management</h3>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {users.map((u) => (
            <div key={u.id} className="flex items-center justify-between py-3">
              <div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{u.username}</p>
                <p className="text-xs text-slate-400">{u.email}</p>
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                    u.role === 'admin'
                      ? 'bg-primary/10 text-primary'
                      : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                  }`}
                >
                  {u.role}
                </span>
                <button
                  onClick={() => removeUser(u.id)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-risk-extreme/10 hover:text-risk-extreme"
                  aria-label="Remove user"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </GlassCard>
    </div>
  )
}
