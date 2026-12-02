import { useState } from 'react'
import { Sliders, RotateCcw, Sparkles, CloudRain, Waves, Clock, Droplets } from 'lucide-react'
import { RISK_LEVELS } from '@/data/dummyData.js'

export default function ScenarioSimulator({
  baseline = {
    districtName: 'Dhemaji',
    rainfall: 140,
    riverDischargeM3s: 15000,
    floodProbability: 72,
    risk: 'high',
  },
  className = '',
}) {
  const [rainDelta, setRainDelta] = useState(30)
  const [dischargeDeltaM3s, setDischargeDeltaM3s] = useState(3000)
  const [durationHours, setDurationHours] = useState(12)
  const [soilSaturation, setSoilSaturation] = useState(true)

  const handleReset = () => {
    setRainDelta(0)
    setDischargeDeltaM3s(0)
    setDurationHours(12)
    setSoilSaturation(false)
  }

  // Resolve baseline river discharge in m³/s (converting legacy staff-gauge m if supplied)
  const baseDischargeM3s =
    baseline.riverDischargeM3s !== undefined
      ? Number(baseline.riverDischargeM3s)
      : Math.round((Number(baseline.waterLevel) || 5.0) * 2000)

  const simRain = Math.max(0, Number(baseline.rainfall || 0) + rainDelta)
  const simDischargeM3s = Math.max(0, Math.round(baseDischargeM3s + dischargeDeltaM3s))

  const rainFactor = Math.min(45, (simRain / 200) * 45)
  const dischargeFactor = Math.min(40, (simDischargeM3s / 30000) * 40)
  const durationFactor = (durationHours / 48) * 10
  const soilBonus = soilSaturation ? 10 : 0

  const simProbability = Math.min(
    99,
    Math.max(2, Math.round(rainFactor + dischargeFactor + durationFactor + soilBonus))
  )

  let simRisk = 'safe'
  if (simProbability >= 75) simRisk = 'extreme'
  else if (simProbability >= 50) simRisk = 'high'
  else if (simProbability >= 25) simRisk = 'moderate'

  const baseMeta = RISK_LEVELS[baseline.risk] || RISK_LEVELS.safe
  const simMeta = RISK_LEVELS[simRisk] || RISK_LEVELS.safe
  const probDelta = simProbability - baseline.floodProbability

  const rainPercent = (rainDelta / 150) * 100
  const dischargePercent = ((dischargeDeltaM3s - -3000) / (25000 - -3000)) * 100

  return (
    <div className={`rounded-2xl border border-eco-border bg-eco-surface/80 backdrop-blur-md p-4 sm:p-5 ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-eco-primary/15 text-eco-primary border border-eco-primary/30">
            <Sliders className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-eco-text flex items-center gap-1.5">
              <span>Scenario Simulator / &quot;What-If&quot; Engine</span>
            </h3>
            <p className="text-xs text-eco-muted">
              Simulate rainfall &amp; river discharge (m³/s) impact on {baseline.districtName || 'District'}
            </p>
          </div>
        </div>

        <button
          onClick={handleReset}
          className="flex items-center gap-1 text-xs font-semibold text-eco-muted hover:text-eco-primary transition px-2.5 py-1 rounded-lg bg-eco-bg border border-eco-border"
        >
          <RotateCcw className="h-3 w-3" />
          <span>Reset</span>
        </button>
      </div>

      {/* Before / After Risk Score Card */}
      <div className="grid grid-cols-2 gap-3 mb-5 p-3.5 rounded-xl bg-eco-bg/80 border border-eco-border">
        <div>
          <span className="text-[10px] uppercase font-bold text-eco-muted tracking-wider">Baseline Status</span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-extrabold text-eco-text">
              {baseline.floodProbability}%
            </span>
            <span
              className="rounded px-1.5 py-0.2 text-[10px] font-bold uppercase text-white"
              style={{ backgroundColor: baseMeta.color }}
            >
              {baseMeta.label}
            </span>
          </div>
          <p className="text-[11px] text-eco-muted font-mono mt-0.5">
            {baseline.rainfall} mm · {baseDischargeM3s.toLocaleString()} m³/s
          </p>
        </div>

        <div className="border-l border-eco-border pl-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold text-eco-primary tracking-wider flex items-center gap-1">
              <Sparkles className="h-3 w-3" />
              <span>Simulated Projection</span>
            </span>
            {probDelta !== 0 && (
              <span
                className={`font-mono text-[11px] font-bold ${
                  probDelta > 0 ? 'text-eco-coral' : 'text-eco-primary'
                }`}
              >
                {probDelta > 0 ? `+${probDelta}%` : `${probDelta}%`}
              </span>
            )}
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-extrabold text-eco-coral">
              {simProbability}%
            </span>
            <span
              className="rounded px-1.5 py-0.2 text-[10px] font-bold uppercase text-white"
              style={{ backgroundColor: simMeta.color }}
            >
              {simMeta.label}
            </span>
          </div>
          <p className="text-[11px] text-eco-muted font-mono mt-0.5">
            {simRain} mm (+{rainDelta}) · {simDischargeM3s.toLocaleString()} m³/s ({dischargeDeltaM3s >= 0 ? `+${dischargeDeltaM3s.toLocaleString()}` : dischargeDeltaM3s.toLocaleString()})
          </p>
        </div>
      </div>

      {/* Interactive Sliders with High-Visibility Tracks */}
      <div className="space-y-4">
        {/* Rainfall Slider */}
        <div className="space-y-1.5 rounded-xl border border-eco-border/40 bg-eco-bg/40 p-3">
          <div className="flex justify-between text-xs">
            <span className="flex items-center gap-1.5 text-eco-text font-medium">
              <CloudRain className="h-3.5 w-3.5 text-eco-primary" />
              <span>Hypothetical Additional Rainfall</span>
            </span>
            <span className="font-mono font-bold text-eco-primary">+{rainDelta} mm</span>
          </div>
          <input
            type="range"
            min={0}
            max={150}
            step={5}
            value={rainDelta}
            onChange={(e) => setRainDelta(Number(e.target.value))}
            style={{
              background: `linear-gradient(to right, var(--eco-primary) 0%, var(--eco-primary) ${rainPercent}%, var(--slider-track, #0B5A47) ${rainPercent}%, var(--slider-track, #0B5A47) 100%)`,
            }}
            className="w-full h-2 rounded-full cursor-pointer accent-eco-primary"
          />
          <div className="flex justify-between text-[10px] font-mono text-eco-muted">
            <span>+0 mm</span>
            <span>+75 mm</span>
            <span>+150 mm</span>
          </div>
        </div>

        {/* River Discharge Slider (m³/s) */}
        <div className="space-y-1.5 rounded-xl border border-eco-border/40 bg-eco-bg/40 p-3">
          <div className="flex justify-between text-xs">
            <span className="flex items-center gap-1.5 text-eco-text font-medium">
              <Waves className="h-3.5 w-3.5 text-eco-primary" />
              <span>River Discharge Adjustment (m³/s)</span>
            </span>
            <span className="font-mono font-bold text-eco-primary">
              {dischargeDeltaM3s >= 0 ? `+${dischargeDeltaM3s.toLocaleString()}` : dischargeDeltaM3s.toLocaleString()} m³/s
            </span>
          </div>
          <input
            type="range"
            min={-3000}
            max={25000}
            step={500}
            value={dischargeDeltaM3s}
            onChange={(e) => setDischargeDeltaM3s(Number(e.target.value))}
            style={{
              background: `linear-gradient(to right, var(--eco-primary) 0%, var(--eco-primary) ${dischargePercent}%, var(--slider-track, #0B5A47) ${dischargePercent}%, var(--slider-track, #0B5A47) 100%)`,
            }}
            className="w-full h-2 rounded-full cursor-pointer accent-eco-primary"
          />
          <div className="flex justify-between text-[10px] font-mono text-eco-muted">
            <span>-3,000 m³/s</span>
            <span>0 m³/s</span>
            <span>+25,000 m³/s</span>
          </div>
        </div>

        {/* Duration Window Buttons & Soil Saturation Toggle */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div>
            <label className="text-[11px] font-medium text-eco-muted flex items-center gap-1 mb-1.5">
              <Clock className="h-3.5 w-3.5 text-eco-primary" />
              <span>Precipitation Duration</span>
            </label>
            <div className="grid grid-cols-4 gap-1">
              {[6, 12, 24, 48].map((hr) => (
                <button
                  key={hr}
                  type="button"
                  onClick={() => setDurationHours(hr)}
                  className={`py-1 rounded-lg text-xs font-mono font-bold transition ${
                    durationHours === hr
                      ? 'bg-eco-primary text-white shadow-eco-glow'
                      : 'bg-eco-bg border border-eco-border text-eco-muted hover:text-eco-text'
                  }`}
                >
                  {hr}h
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-medium text-eco-muted flex items-center gap-1 mb-1.5">
              <Droplets className="h-3.5 w-3.5 text-eco-primary" />
              <span>Antecedent Soil Condition</span>
            </label>
            <label className="flex items-center justify-between rounded-lg bg-eco-bg border border-eco-border px-3 py-1.5 cursor-pointer text-xs">
              <span className="text-eco-text font-medium">Full Saturation (Pre-Wet)</span>
              <input
                type="checkbox"
                checked={soilSaturation}
                onChange={(e) => setSoilSaturation(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-eco-border bg-eco-surface text-eco-primary accent-eco-primary"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  )
}
