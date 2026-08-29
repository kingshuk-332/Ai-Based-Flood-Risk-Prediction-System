import { useState, useEffect, useRef } from 'react'
import { ShieldCheck, Users, Database, Activity, Trash2, SlidersHorizontal, MapPinned, RefreshCcw, CheckCircle2, Info, AlertCircle, Radio, Clock } from 'lucide-react'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import PageTransition from '@/components/common/PageTransition.jsx'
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
    <PageTransition className="container py-6 space-y-6">
      <Breadcrumbs items={[{ label: 'Admin Panel' }]} />
      <div className="border-b border-eco-border pb-4">
        <span className="text-[10px] font-bold tracking-wider uppercase text-eco-primary font-mono">
          System Administration
        </span>
        <h1 className="flex items-center gap-2.5 text-2xl sm:text-3xl font-extrabold text-eco-text tracking-tight mt-0.5">
          <ShieldCheck className="h-6 w-6 text-eco-primary" />
          <span>{t('adminPanelTitle')}</span>
        </h1>
        <p className="text-xs sm:text-sm text-eco-muted mt-0.5">{t('adminPanelSubtitle')}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <GlassCard className="p-4">
          <div className="flex items-center gap-3">
            <Users className="h-8 w-8 text-eco-primary" />
            <div>
              <p className="text-2xl font-bold font-mono tabular-nums text-eco-text">{users.length}</p>
              <p className="text-[10px] font-bold tracking-wider uppercase text-eco-muted mt-0.5">Registered accounts</p>
            </div>
          </div>
        </GlassCard>
        <GlassCard delay={0.05} className="p-4">
          <div className="flex items-center gap-3">
            <Database className="h-8 w-8 text-eco-primary" />
            <div>
              <p className="text-2xl font-bold font-mono tabular-nums text-eco-text">{districts.length}</p>
              <p className="text-[10px] font-bold tracking-wider uppercase text-eco-muted mt-0.5">Districts monitored</p>
            </div>
          </div>
        </GlassCard>
        <GlassCard delay={0.1} className="p-4">
          <div className="flex items-center gap-3">
            <Activity className="h-8 w-8 text-emerald-400" />
            <div>
              <p className="text-2xl font-bold font-mono text-eco-text">Online</p>
              <p className="text-[10px] font-bold tracking-wider uppercase text-eco-muted mt-0.5">Prediction API engine</p>
            </div>
          </div>
        </GlassCard>
      </div>

      {/* System configuration — admin-exclusive, not shown anywhere in the user Settings page */}
      <GlassCard className="p-5 space-y-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4.5 w-4.5 text-eco-primary" />
          <h3 className="font-bold text-eco-text text-sm">System Alert Threshold</h3>
        </div>
        <p className="text-xs text-eco-muted">Applies to every user — this is not editable from the regular Settings page.</p>
        <div className="flex justify-between text-xs text-eco-text">
          <span>Trigger district alerts when flood probability exceeds</span>
          <span className="font-mono tabular-nums font-bold text-eco-primary">{threshold}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={threshold}
          onChange={(e) => handleThresholdChange(Number(e.target.value))}
          className="w-full accent-eco-primary"
        />
      </GlassCard>

      {/* Data ingestion control — admin-exclusive */}
      <GlassCard className="p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-eco-border pb-3">
          <div className="flex items-center gap-2">
            <RefreshCcw className={`h-4.5 w-4.5 text-eco-primary ${ingesting ? 'animate-spin' : ''}`} />
            <h3 className="font-bold text-eco-text text-sm">Station Data Ingestion Engine</h3>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold text-amber-400 font-mono">
              <Clock className="h-2.5 w-2.5" />
              Snapshot Mode (Captured 28 Jul 2026)
            </span>
          </div>
          <button onClick={runIngestion} disabled={ingesting} className="btn-outline !py-1.5 text-xs">
            {ingesting ? 'Running…' : 'Load CWC Station Snapshot'}
          </button>
        </div>

        {/* Source descriptions */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="flex items-start gap-2 rounded-xl bg-eco-bg/60 border border-eco-border p-3">
            <Database className="h-4 w-4 text-amber-400 mt-0.5 shrink-0" />
            <div>
              <p className="text-[11px] font-semibold text-amber-400 mb-0.5 font-mono">CWC Gauge Snapshot</p>
              <p className="text-[10px] text-eco-muted leading-relaxed">
                Real gauge-station data (captured 28 Jul 2026). CWC has no public REST API to poll live.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2 rounded-xl bg-eco-bg/60 border border-eco-border p-3">
            <Info className="h-4 w-4 text-eco-primary mt-0.5 shrink-0" />
            <div>
              <p className="text-[11px] font-semibold text-eco-primary mb-0.5 font-mono">ASDMA Flood Reports</p>
              <p className="text-[10px] text-eco-muted leading-relaxed">
                ASDMA publishes unstructured PDF bulletins. 2014–2025 reports are baked into ML training data (no live scraper).
              </p>
            </div>
          </div>
        </div>

        {/* Ingestion result summary */}
        {ingestSummary && (
          <div className="rounded-xl border border-eco-border bg-eco-bg/60 overflow-hidden mt-2">
            {/* Header */}
            <div className="flex items-center justify-between bg-eco-surface px-3 py-2 border-b border-eco-border">
              <div className="flex items-center gap-1.5">
                {ingestSummary.status === 'failed' ? (
                  <AlertCircle className="h-3.5 w-3.5 text-red-500" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                )}
                <span className="text-xs font-semibold text-eco-text">
                  {ingestSummary.status === 'failed' ? 'Ingestion Failed' : 'Ingestion Complete'}
                </span>
              </div>
              {ingestSummary.last_run && (
                <span className="flex items-center gap-1 text-[10px] font-mono tabular-nums text-eco-muted">
                  <Clock className="h-3 w-3" />
                  {new Date(ingestSummary.last_run).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              )}
            </div>

            {ingestSummary.status === 'failed' ? (
              <div className="px-3 py-2.5">
                <p className="text-xs text-red-400 font-mono">{ingestSummary.error}</p>
              </div>
            ) : (
              <div className="divide-y divide-eco-border">
                {/* CWC Row */}
                <div className="flex items-center justify-between px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <Database className="h-3.5 w-3.5 text-amber-400" />
                    <span className="text-xs font-medium text-eco-text">CWC Snapshot (28 Jul 2026)</span>
                  </div>
                  {ingestSummary.summary?.cwc?.error ? (
                    <span className="text-xs text-red-400">{ingestSummary.summary.cwc.error}</span>
                  ) : (
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="text-sm font-bold font-mono tabular-nums text-eco-text">{ingestSummary.summary?.cwc?.stations ?? 0}</p>
                        <p className="text-[10px] text-eco-muted">stations</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold font-mono tabular-nums text-emerald-400">{ingestSummary.summary?.cwc?.readings ?? 0}</p>
                        <p className="text-[10px] text-eco-muted">readings</p>
                      </div>
                      {(ingestSummary.summary?.cwc?.skipped?.length ?? 0) > 0 && (
                        <div className="text-right">
                          <p className="text-sm font-bold font-mono tabular-nums text-amber-400">{ingestSummary.summary.cwc.skipped.length}</p>
                          <p className="text-[10px] text-eco-muted">skipped</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
                {/* ASDMA Row */}
                <div className="flex items-center justify-between px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <Info className="h-3.5 w-3.5 text-eco-primary" />
                    <div>
                      <span className="text-xs font-medium text-eco-text">ASDMA Bulletin Dataset</span>
                      <p className="text-[10px] text-eco-muted">Live PDF scraper not implemented — historical labels integrated into ML</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-eco-primary/15 border border-eco-primary/30 px-2.5 py-0.5 text-[10px] font-medium text-eco-primary font-mono">
                    Baked into ML ✓
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

      </GlassCard>

      {/* District risk override — admin-exclusive */}
      <GlassCard className="p-5 space-y-3">
        <div className="flex items-center gap-2 border-b border-eco-border pb-2">
          <MapPinned className="h-4.5 w-4.5 text-eco-primary" />
          <h3 className="font-bold text-eco-text text-sm">District Risk Override</h3>
        </div>
        <div className="max-h-72 space-y-2 overflow-y-auto pr-1 sidebar-scroll">
          {districts.map((d) => (
            <div key={d.id} className="flex items-center justify-between rounded-xl border border-eco-border bg-eco-bg/60 p-2.5">
              <span className="text-xs font-semibold text-eco-text">{d.name}</span>
              <select
                value={d.risk}
                onChange={(e) => overrideRisk(d.id, e.target.value)}
                className="rounded-lg border border-eco-border bg-eco-surface px-2.5 py-1 text-xs capitalize text-eco-text outline-none focus:border-eco-primary"
              >
                {RISK_LEVELS.map((l) => <option key={l} value={l} className="bg-eco-surface">{l}</option>)}
              </select>
            </div>
          ))}
        </div>
      </GlassCard>

      <GlassCard className="p-5 space-y-3">
        <h3 className="font-bold text-eco-text text-sm border-b border-eco-border pb-2">User Management</h3>
        <div className="divide-y divide-eco-border">
          {users.map((u) => (
            <div key={u.id} className="flex items-center justify-between py-3">
              <div>
                <p className="text-xs font-bold text-eco-text">{u.username}</p>
                <p className="text-[11px] font-mono text-eco-muted">{u.email}</p>
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase font-mono ${
                    u.role === 'admin'
                      ? 'bg-eco-primary/15 text-eco-primary border border-eco-primary/30'
                      : 'bg-eco-surface text-eco-muted border border-eco-border'
                  }`}
                >
                  {u.role}
                </span>
                <button
                  onClick={() => removeUser(u.id)}
                  className="rounded-lg p-2 text-eco-muted hover:bg-eco-coral/10 hover:text-eco-coral transition"
                  aria-label="Remove user"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </GlassCard>
    </PageTransition>
  )
}
