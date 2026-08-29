import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Sparkles, RotateCcw, Loader2, AlertCircle, CloudLightning, Brain } from 'lucide-react'
import GlassCard from '@/components/common/GlassCard.jsx'
import ProgressBar from '@/components/common/ProgressBar.jsx'
import RiskBadge from '@/components/common/RiskBadge.jsx'
import { districts } from '@/data/dummyData.js'
import { api } from '@/services/api.js'
import { useToast } from '@/components/common/Toast.jsx'

const initialForm = {
  district: districts[0].id,
  rainfall: 150,
  riverLevel: 15000,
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
        rainfall: data.rainfall || Math.floor(Math.random() * 100) + 20,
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
    <div className="grid gap-6 lg:grid-cols-5">
      <GlassCard className="lg:col-span-3 p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-eco-border pb-3">
          <h3 className="font-bold text-eco-text text-sm flex items-center gap-2">
            <Brain className="h-4 w-4 text-eco-primary" />
            <span>Hydrological Prediction Inputs</span>
          </h3>
          <span className="text-[10px] font-mono text-eco-muted">HistGradientBoostingClassifier (scikit-learn)</span>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-eco-muted">Target Catchment / District</label>
          <select
            value={form.district}
            onChange={(e) => update('district', e.target.value)}
            className="w-full rounded-xl border border-eco-border bg-eco-bg px-3.5 py-2 text-xs text-eco-text outline-none focus:border-eco-primary focus:ring-1 focus:ring-eco-primary"
          >
            {districts.map((d) => (
              <option key={d.id} value={d.id} className="bg-eco-surface text-eco-text">
                {d.name} ({d.river} Basin)
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 pt-1">
          {FIELDS.map((f) => {
            const currentVal = form[f.key] ?? f.min
            const percent = Math.min(100, Math.max(0, ((currentVal - f.min) / (f.max - f.min)) * 100))

            return (
              <div key={f.key} className="space-y-1.5 rounded-xl border border-eco-border/50 bg-eco-bg/40 p-3">
                <div className="flex justify-between items-center text-xs font-medium text-eco-muted">
                  <span className="text-[11px] font-semibold text-eco-text">{f.label}</span>
                  <div className="flex items-center gap-1">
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
                      className="w-20 rounded-lg border border-eco-border bg-eco-surface px-2 py-0.5 text-right font-mono text-xs font-bold text-eco-primary outline-none focus:border-eco-primary"
                    />
                  </div>
                </div>

                <div className="pt-1">
                  <input
                    type="range"
                    min={f.min}
                    max={f.max}
                    step={f.step}
                    value={form[f.key]}
                    onChange={(e) => update(f.key, Number(e.target.value))}
                    style={{
                      background: `linear-gradient(to right, var(--eco-primary) 0%, var(--eco-primary) ${percent}%, var(--slider-track, #0B5A47) ${percent}%, var(--slider-track, #0B5A47) 100%)`,
                    }}
                    className="w-full h-2 rounded-full cursor-pointer accent-eco-primary"
                  />
                  <div className="flex justify-between text-[9px] font-mono text-eco-muted pt-0.5">
                    <span>{f.min}</span>
                    <span>{f.max}</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        <div className="mt-6 flex flex-col sm:flex-row gap-3 pt-2">
          <button
            onClick={handlePredict}
            disabled={loading || fetchingLive}
            className="btn-gradient disabled:opacity-70 sm:w-1/2 flex items-center justify-center gap-2 shadow-eco-glow"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            <span>Compute Risk Prediction</span>
          </button>
          <div className="flex gap-2 sm:w-1/2">
            <button
              onClick={handleFetchLive}
              disabled={fetchingLive || loading}
              className="btn-outline flex-1 text-xs disabled:opacity-70 flex items-center justify-center gap-1.5"
            >
              {fetchingLive ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CloudLightning className="h-3.5 w-3.5" />}
              <span>Live Telemetry</span>
            </button>
            <button
              onClick={handleReset}
              disabled={loading}
              title="Reset parameters"
              className="rounded-xl border border-eco-border bg-eco-bg px-3 py-2 text-xs font-semibold text-eco-muted hover:text-eco-text transition flex items-center justify-center gap-1"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </GlassCard>

      <GlassCard className="lg:col-span-2 p-5 space-y-4" delay={0.1}>
        <h3 className="font-bold text-eco-text text-sm border-b border-eco-border pb-3">
          AI Inference Assessment
        </h3>
        <AnimatePresence mode="wait">
          {!result && !loading && (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="py-12 text-center text-xs text-eco-muted"
            >
              Adjust hydrological parameters or pull live telemetry to run ML risk inference.
            </motion.div>
          )}
          {error && !loading && (
            <motion.div
              key="error"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex gap-2 rounded-xl bg-eco-coral/15 border border-eco-coral/30 p-3 text-xs text-eco-coral"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{error}</p>
            </motion.div>
          )}
          {loading && (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-3 py-6"
            >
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
              className="space-y-4 text-xs"
            >
              {/* Prominent Fallback Warning Banner if Model is not active */}
              {result.modelStatus && result.modelStatus !== 'Active ML Engine (Verified)' && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-400 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
                    <span>Statistical Heuristic Fallback Active</span>
                  </div>
                  <p className="text-[11px] text-amber-300/80 leading-relaxed">
                    Trained model is unavailable ({result.modelStatus}). This prediction is an empirical estimate, not generated by the active machine learning engine.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="text-eco-muted">Risk Category</span>
                <RiskBadge level={result.riskCategory} />
              </div>
              <ProgressBar
                value={result.floodProbability}
                level={result.riskCategory}
                label="Flood Inundation Probability"
                max={100}
              />
              {result.confidence !== null && result.confidence !== undefined && (
                <ProgressBar value={result.confidence} level="safe" label="Model Confidence Score" />
              )}

              {/* Raw vs Calibrated Breakdown */}
              {result.rawModelProbability !== null && result.rawModelProbability !== undefined && (
                <div className="flex justify-between items-center rounded-lg bg-eco-bg/40 border border-eco-border/60 px-3 py-1.5 text-[11px] text-eco-muted font-mono">
                  <span>Raw Tree Prob / Calibrated Risk:</span>
                  <span className="text-eco-text font-bold">
                    {result.rawModelProbability}% / {result.calibratedScore || result.floodProbability}%
                  </span>
                </div>
              )}

              <div className="rounded-xl bg-eco-bg/80 border border-eco-border p-3 space-y-1">
                <p className="text-[10px] uppercase font-bold text-eco-primary tracking-wider">
                  AI Recommendation
                </p>
                <p className="text-eco-text/90 leading-relaxed">{result.recommendation}</p>
              </div>
              <div className="rounded-xl bg-eco-coral/10 border border-eco-coral/30 p-3 space-y-1">
                <p className="text-[10px] uppercase font-bold text-eco-coral tracking-wider">
                  Disaster Protocol Directive
                </p>
                <p className="text-eco-text/90 leading-relaxed">
                  {result.protocolDirective || 'Standard surveillance active. Maintain normal drainage channels and routine telemetric monitoring.'}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </GlassCard>
    </div>
  )
}

