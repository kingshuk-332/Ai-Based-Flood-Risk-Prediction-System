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
  riverDischargeM3s: 15000,
  humidity: 90,
  temperature: 28,
  soilMoisture: 50,
  forecastRainfall: 120,
}

const FIELDS = [
  { key: 'rainfall', label: 'Rainfall (mm)', min: 0, max: 400, step: 1, unit: 'mm', usedByModel: true },
  { key: 'riverDischargeM3s', label: 'River Discharge (m³/s)', min: 0, max: 60000, step: 500, unit: 'm³/s', usedByModel: true },
  { key: 'humidity', label: 'Humidity (%)', min: 40, max: 100, step: 1, unit: '%', usedByModel: true },
  { key: 'temperature', label: 'Temperature (°C)', min: 5, max: 55, step: 1, unit: '°C', usedByModel: true },
  { key: 'soilMoisture', label: 'Soil Moisture (%)', min: 10, max: 60, step: 1, unit: '%', usedByModel: true },
  { key: 'forecastRainfall', label: 'Forecast Rainfall (mm)', min: 0, max: 400, step: 1, unit: 'mm', usedByModel: true },
]

function isFallbackModelStatus(result) {
  if (!result) return false
  if (result.isMock === true) return true
  const status = (result.modelStatus || '').toLowerCase()
  return (
    status.includes('fallback') ||
    status.includes('mock') ||
    status.includes('invalid') ||
    status.includes('missing') ||
    status.includes('demo')
  )
}

export default function PredictionPanel() {
  const [form, setForm] = useState(initialForm)
  const [loading, setLoading] = useState(false)
  const [fetchingLive, setFetchingLive] = useState(false)
  const [telemetryMeta, setTelemetryMeta] = useState(null)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const toast = useToast()

  const update = (key, value) => {
    if (key === 'district') {
      setTelemetryMeta(null)
    }
    setForm((f) => ({ ...f, [key]: value }))
  }

  const handleFetchLive = async () => {
    setFetchingLive(true)
    try {
      const data = await api.getDistrictLiveTelemetry(form.district)
      setForm((prev) => ({
        ...prev,
        temperature: data.temperature ?? prev.temperature,
        humidity: data.humidity ?? prev.humidity,
        rainfall: data.rainfall ?? prev.rainfall,
        forecastRainfall: data.forecastRainfall ?? prev.forecastRainfall,
        riverDischargeM3s:
          data.riverDischargeM3s ?? data.riverLevel ?? prev.riverDischargeM3s,
        soilMoisture: data.soilMoisture ?? prev.soilMoisture,
      }))
      const liveFlag = data.isLive !== false
      setTelemetryMeta({
        isLive: liveFlag,
        reason: data.reason || null,
        source: data.source || (liveFlag ? 'Open-Meteo Live Streams' : 'Historical Seasonal Baseline'),
      })
      if (liveFlag) {
        toast?.showToast('Live district telemetry synced', 'success')
      } else {
        toast?.showToast(
          `NOT LIVE / Fallback telemetry loaded${data.reason ? `: ${data.reason}` : ''}`,
          'warning'
        )
      }
    } catch {
      toast?.showToast('Failed to sync live district telemetry', 'error')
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
        : typeof detail === 'object' && detail !== null
        ? detail.message || detail.detail || JSON.stringify(detail)
        : detail || 'Could not reach the prediction service. Start the FastAPI backend and try again.'
      setError(message)
      toast?.showToast(message, 'error')
    } finally {
      setLoading(false)
    }
  }

  const handleReset = () => {
    setForm(initialForm)
    setTelemetryMeta(null)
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
          <span className="text-[10px] font-mono text-eco-muted">HistGradientBoostingClassifier (m³/s discharge)</span>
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

        {telemetryMeta && telemetryMeta.isLive === false && (
          <div
            role="alert"
            className="rounded-xl border border-amber-500/40 bg-amber-500/15 p-3 text-xs text-amber-300 space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wide text-amber-300">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
                <span>NOT LIVE / Fallback Telemetry</span>
              </span>
              <span className="rounded-full border border-amber-500/40 bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-bold">
                isLive: false
              </span>
            </div>
            <p className="text-[11px] text-amber-200/90 leading-relaxed">
              Source: {telemetryMeta.source}.
              {telemetryMeta.reason ? ` Reason: ${telemetryMeta.reason}` : ' Upstream live sensors were unreachable; baseline values were populated.'}
            </p>
          </div>
        )}

        {telemetryMeta && telemetryMeta.isLive === true && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-300 font-mono">
            <span>LIVE TELEMETRY SYNCED</span>
            <span className="text-emerald-400/90">{telemetryMeta.source}</span>
          </div>
        )}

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
                      className="w-24 rounded-lg border border-eco-border bg-eco-surface px-2 py-0.5 text-right font-mono text-xs font-bold text-eco-primary outline-none focus:border-eco-primary"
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
                    <span>{f.min} {f.unit}</span>
                    <span>{f.max} {f.unit}</span>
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
        <div className="flex items-center justify-between border-b border-eco-border pb-3">
          <h3 className="font-bold text-eco-text text-sm">
            AI Inference Assessment
          </h3>
          {result?.modelStatus && (
            <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-300">
              {result.modelStatus}
            </span>
          )}
        </div>
        <AnimatePresence mode="wait">
          {!result && !loading && !error && (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="py-12 text-center text-xs text-eco-muted"
            >
              Adjust hydrological parameters (rainfall mm &amp; river discharge m³/s) or pull telemetry to run ML risk inference.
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
              {/* Prominent Fallback Warning Banner ONLY when mock/fallback is used */}
              {isFallbackModelStatus(result) && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-400 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
                    <span>Statistical Heuristic Fallback Active</span>
                  </div>
                  <p className="text-[11px] text-amber-300/80 leading-relaxed">
                    Trained ML artifact was not used ({result.modelStatus}). This score is a heuristic fallback estimate.
                  </p>
                </div>
              )}

              {Array.isArray(result.warnings) && result.warnings.length > 0 && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-300 font-mono">
                  Note: {result.warnings.join('; ')}
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="text-eco-muted">Risk Category</span>
                <RiskBadge level={result.riskCategory} />
              </div>
              <ProgressBar
                value={result.floodProbability}
                level={result.riskCategory}
                label="Composite Flood Risk Score"
                max={100}
              />

              {/* Raw vs Blended Breakdown */}
              {result.rawModelProbability !== null && result.rawModelProbability !== undefined && (
                <div className="space-y-1.5 rounded-lg bg-eco-bg/40 border border-eco-border/60 px-3 py-2 text-[11px] text-eco-muted font-mono">
                  <div className="flex justify-between items-center">
                    <span>Raw ML Prob / Risk Score:</span>
                    <span className="text-eco-text font-bold">
                      {result.rawModelProbability}% / {result.calibratedScore ?? result.floodProbability}%
                    </span>
                  </div>
                  {(result.mlFactor !== undefined || result.physicalFactor !== undefined) && (
                    <div className="flex justify-between items-center text-[10px]">
                      <span>Blend (0.45 ML / 0.55 Physical):</span>
                      <span className="text-eco-primary">
                        ML {result.mlFactor ?? '—'} · Phys {result.physicalFactor ?? '—'}
                      </span>
                    </div>
                  )}
                  {result.inputQuality && (
                    <div className="flex justify-between items-center text-[10px]">
                      <span>Input Feature Quality:</span>
                      <span className="uppercase text-eco-text">{result.inputQuality}</span>
                    </div>
                  )}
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
