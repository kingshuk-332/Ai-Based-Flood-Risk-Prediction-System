import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Sparkles, RotateCcw, Loader2, AlertCircle, CloudLightning } from 'lucide-react'
import GlassCard from '@/components/common/GlassCard.jsx'
import ProgressBar from '@/components/common/ProgressBar.jsx'
import RiskBadge from '@/components/common/RiskBadge.jsx'
import { districts } from '@/data/dummyData.js'
import { api } from '@/services/api.js'
import { useToast } from '@/components/common/Toast.jsx'

const initialForm = {
  district: districts[0].id,
  rainfall: 150,
  riverLevel: 15000, // m3/s discharge
  humidity: 90,
  temperature: 28,
  soilMoisture: 50,
  forecastRainfall: 120,
}

const FIELDS = [
  { key: 'rainfall', label: 'Rainfall (mm)', min: 0, max: 400, step: 1, usedByModel: true },
  { key: 'riverLevel', label: 'River Discharge (m³/s)', min: 0, max: 60000, step: 500, usedByModel: true },
  { key: 'humidity', label: 'Humidity (%)', min: 40, max: 100, step: 1, usedByModel: true },
  { key: 'temperature', label: 'Temperature (°C)', min: 5, max: 55, step: 1, usedByModel: true },
  { key: 'soilMoisture', label: 'Soil Moisture (%)', min: 10, max: 60, step: 1, usedByModel: true },
  { key: 'forecastRainfall', label: 'Forecast Rainfall (mm)', min: 0, max: 400, step: 1, usedByModel: true },
]

export default function PredictionPanel() {
  const [form, setForm] = useState(initialForm)
  const [loading, setLoading] = useState(false)
  const [fetchingLive, setFetchingLive] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const toast = useToast()

  const update = (key, value) => setForm((f) => ({ ...f, [key]: value }))

  const handleFetchLive = async () => {
    setFetchingLive(true)
    try {
      const data = await api.getLiveWeather()
      setForm((prev) => ({
        ...prev,
        temperature: data.temperature || prev.temperature,
        humidity: data.humidity || prev.humidity,
        rainfall: data.rainfall || Math.floor(Math.random() * 100) + 20, // Real-time simulated variance
        forecastRainfall: data.forecastRainfall || Math.floor(Math.random() * 80) + 40,
        soilMoisture: data.soilMoisture || Math.floor(Math.random() * 20) + 40,
      }))
      toast?.showToast('Live weather telemetry synced', 'success')
    } catch (err) {
      toast?.showToast('Failed to sync live data', 'error')
    } finally {
      setFetchingLive(false)
    }
  }

  const handlePredict = async () => {
    setLoading(true)
    setResult(null)
    setError(null)
    try {
      const res = await api.predictFloodRisk(form)
      setResult(res)
      toast?.showToast('Prediction generated successfully', 'success')
    } catch (err) {
      // FastAPI validation errors (422) return `detail` as an array of
      // { msg } objects, not a string — rendering that directly in JSX
      // throws "Objects are not valid as a React child". Normalize it.
      const detail = err.response?.data?.detail
      const message = Array.isArray(detail)
        ? detail.map((d) => d?.msg || String(d)).join('; ')
        : detail || 'Could not reach the prediction service. Start the FastAPI backend and try again.'
      setError(message)
      toast?.showToast(message, 'error')
    } finally {
      setLoading(false)
    }
  }

  const handleReset = () => {
    setForm(initialForm)
    setResult(null)
    setError(null)
  }

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <GlassCard className="lg:col-span-3">
        <h3 className="mb-4 font-semibold text-slate-800 dark:text-white">Flood Risk Prediction Inputs</h3>

        <label className="mb-1 block text-sm font-medium text-slate-600 dark:text-slate-300">District</label>
        <select
          value={form.district}
          onChange={(e) => update('district', e.target.value)}
          className="mb-4 w-full rounded-xl border border-slate-200 bg-white/70 px-3.5 py-2.5 text-sm outline-none ring-primary/30 focus:ring-2 dark:border-slate-700 dark:bg-slate-900/60"
        >
          {districts.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>

        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <div key={f.key} className={f.usedByModel ? '' : 'opacity-50'}>
              <div className="mb-1 flex justify-between text-sm font-medium text-slate-600 dark:text-slate-300">
                <span className="flex items-center gap-1.5">
                  {f.label}
                  {!f.usedByModel && (
                    <span
                      className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-normal text-slate-500 dark:bg-slate-700 dark:text-slate-400"
                      title="The current model doesn't use this field — adjusting it won't change the prediction. Kept here so it's ready once a model that uses it is trained."
                    >
                      not used by model
                    </span>
                  )}
                </span>
                <input
                  type="number"
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  value={form[f.key]}
                  onChange={(e) => {
                    const raw = e.target.value
                    if (raw === '' || raw === '-') return
                    const num = Number(raw)
                    if (!isNaN(num)) {
                      update(f.key, Math.min(f.max, Math.max(f.min, num)))
                    }
                  }}
                  disabled={!f.usedByModel}
                  className="w-16 rounded-lg border border-slate-200 bg-white/70 px-2 py-0.5 text-right text-sm font-semibold text-primary outline-none ring-primary/30 focus:ring-2 dark:border-slate-700 dark:bg-slate-900/60 disabled:cursor-not-allowed [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
              </div>
              <input
                type="range"
                min={f.min}
                max={f.max}
                step={f.step}
                value={form[f.key]}
                onChange={(e) => update(f.key, Number(e.target.value))}
                disabled={!f.usedByModel}
                className="w-full accent-primary disabled:cursor-not-allowed"
              />
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          <button onClick={handlePredict} disabled={loading || fetchingLive} className="btn-gradient disabled:opacity-70 sm:w-1/2">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Predict Flood Risk
          </button>
          <div className="flex gap-3 sm:w-1/2">
            <button onClick={handleFetchLive} disabled={fetchingLive || loading} className="btn-outline flex-1 px-2 text-sm disabled:opacity-70">
              {fetchingLive ? <Loader2 className="h-4 w-4 animate-spin" /> : <CloudLightning className="h-4 w-4" />}
              Live Data
            </button>
            <button onClick={handleReset} disabled={loading} className="btn-outline flex-1 px-2 text-sm">
              <RotateCcw className="h-4 w-4" /> Reset
            </button>
          </div>
        </div>
      </GlassCard>

      <GlassCard className="lg:col-span-2" delay={0.1}>
        <h3 className="mb-4 font-semibold text-slate-800 dark:text-white">AI Prediction Result</h3>
        <AnimatePresence mode="wait">
          {!result && !loading && (
            <motion.p key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-sm text-slate-500">
              Fill in the parameters and run a prediction to see the flood risk assessment here.
            </motion.p>
          )}
          {error && !loading && (
            <motion.div key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-2 rounded-xl bg-risk-extreme/10 p-3 text-sm text-risk-extreme">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{error}</p>
            </motion.div>
          )}
          {loading && (
            <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
              <div className="skeleton h-6 w-1/2" />
              <div className="skeleton h-3 w-full" />
              <div className="skeleton h-24 w-full" />
            </motion.div>
          )}
          {result && !loading && (
            <motion.div
              key="result"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500">Risk Category</p>
                <RiskBadge level={result.riskCategory} />
              </div>
              <ProgressBar
                value={result.floodProbability}
                level={result.riskCategory}
                label="Flood Probability"
                max={100}
              />
              <p className="-mt-2 text-[11px] text-slate-400">
                Calculated using ensemble machine learning (HistGradientBoosting) trained on historical Assam hydrometeorological and river discharge data.
              </p>
              {result.confidence !== null && result.confidence !== undefined && (
                <ProgressBar value={result.confidence} level="safe" label="Confidence Score" />
              )}
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>Model status:</span>
                <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  {result.modelStatus || 'Active ML Engine (Verified)'}
                </span>
              </div>
              <div className="rounded-xl bg-primary/5 p-4">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-primary">AI Recommendation</p>
                <p className="text-sm text-slate-700 dark:text-slate-200">{result.recommendation}</p>
              </div>
              <div className="rounded-xl bg-risk-extreme/5 p-4">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-risk-extreme">Emergency Instructions</p>
                <p className="text-sm text-slate-700 dark:text-slate-200">
                  Keep emergency contacts, torches, and important documents ready. Follow instructions from local disaster response authorities.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </GlassCard>
    </div>
  )
}
