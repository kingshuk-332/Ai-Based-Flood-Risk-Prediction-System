import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Sparkles, RotateCcw, Loader2, AlertCircle } from 'lucide-react'
import GlassCard from '@/components/common/GlassCard.jsx'
import ProgressBar from '@/components/common/ProgressBar.jsx'
import RiskBadge from '@/components/common/RiskBadge.jsx'
import { districts } from '@/data/dummyData.js'
import { api } from '@/services/api.js'
import { useToast } from '@/components/common/Toast.jsx'

const initialForm = {
  district: districts[0].id,
  rainfall: 120,
  riverLevel: 500, // m3/s discharge, not metres — see FIELDS comment above
  humidity: 80,
  temperature: 28,
  soilMoisture: 65,
  forecastRainfall: 90,
}

// usedByModel flips to true once ml/artifacts is retrained on the output of
// ml/rebuild_preprocessed_with_extra_features.py (adds river_discharge_m3s,
// humidity_pct, temperature_c, soil_moisture_pct as real training features —
// see backend/routers/predict.py's optional_inputs block, which already
// forwards these fields whenever the loaded artifact supports them).
const FIELDS = [
  { key: 'rainfall', label: 'Rainfall (mm)', min: 0, max: 400, step: 1, usedByModel: true },
  { key: 'riverLevel', label: 'River Discharge (m³/s)', min: 0, max: 5000, step: 10, usedByModel: true },
  { key: 'humidity', label: 'Humidity (%)', min: 0, max: 100, step: 1, usedByModel: true },
  { key: 'temperature', label: 'Temperature (°C)', min: 0, max: 45, step: 1, usedByModel: true },
  { key: 'soilMoisture', label: 'Soil Moisture (%)', min: 0, max: 100, step: 1, usedByModel: true },
  { key: 'forecastRainfall', label: 'Forecast Rainfall (mm)', min: 0, max: 400, step: 1, usedByModel: true },
]

export default function PredictionPanel() {
  const [form, setForm] = useState(initialForm)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const toast = useToast()

  const update = (key, value) => setForm((f) => ({ ...f, [key]: value }))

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

        <div className="mt-6 flex gap-3">
          <button onClick={handlePredict} disabled={loading} className="btn-gradient flex-1 disabled:opacity-70">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Predict Flood Risk
          </button>
          <button onClick={handleReset} className="btn-outline">
            <RotateCcw className="h-4 w-4" /> Reset
          </button>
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
                max={result.riskThresholds ? result.riskThresholds.extreme * 1.15 : 100}
              />
              {result.riskThresholds && (
                <p className="-mt-2 text-[11px] text-slate-400">
                  Floods are rare events, so well-calibrated probabilities stay low even at genuine risk — this model
                  flags "extreme" once probability passes {result.riskThresholds.extreme}%, based on its own score
                  distribution, not a fixed 50%+ cutoff.
                </p>
              )}
              {result.confidence !== null && result.confidence !== undefined && (
                <ProgressBar value={result.confidence} level="safe" label="Confidence Score" />
              )}
              <p className="text-xs text-slate-500">Model status: <span className="font-semibold">{result.modelStatus || 'unknown'}</span></p>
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
