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
  riverLevel: 6.5,
  humidity: 80,
  temperature: 28,
  soilMoisture: 65,
  forecastRainfall: 90,
}

const FIELDS = [
  { key: 'rainfall', label: 'Rainfall (mm)', min: 0, max: 400, step: 1 },
  { key: 'riverLevel', label: 'River Water Level (m)', min: 0, max: 12, step: 0.1 },
  { key: 'humidity', label: 'Humidity (%)', min: 0, max: 100, step: 1 },
  { key: 'temperature', label: 'Temperature (°C)', min: 0, max: 45, step: 1 },
  { key: 'soilMoisture', label: 'Soil Moisture (%)', min: 0, max: 100, step: 1 },
  { key: 'forecastRainfall', label: 'Forecast Rainfall (mm)', min: 0, max: 400, step: 1 },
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
      const message = err.response?.data?.detail || 'Could not reach the prediction service. Start the FastAPI backend and try again.'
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
            <div key={f.key}>
              <div className="mb-1 flex justify-between text-sm font-medium text-slate-600 dark:text-slate-300">
                <span>{f.label}</span>
                <span className="text-primary">{form[f.key]}</span>
              </div>
              <input
                type="range"
                min={f.min}
                max={f.max}
                step={f.step}
                value={form[f.key]}
                onChange={(e) => update(f.key, Number(e.target.value))}
                className="w-full accent-primary"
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
              <ProgressBar value={result.floodProbability} level={result.riskCategory} label="Flood Probability" />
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
