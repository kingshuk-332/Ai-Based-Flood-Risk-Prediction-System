import { useState } from 'react'
import { Sliders, RotateCcw, Sparkles, CloudRain, Waves, Clock, Droplets } from 'lucide-react'
import { RISK_LEVELS } from '@/data/dummyData.js'

export default function ScenarioSimulator({
  baseline = {
    districtName: 'Dhemaji',
    rainfall: 140,
    waterLevel: 6.8,
    floodProbability: 72,
    risk: 'high',
  },
  className = '',
}) {
  const [rainDelta, setRainDelta] = useState(30)
  const [levelDelta, setLevelDelta] = useState(0.8)
  const [durationHours, setDurationHours] = useState(12)
  const [soilSaturation, setSoilSaturation] = useState(true)

  const handleReset = () => {
    setRainDelta(0)
    setLevelDelta(0)
    setDurationHours(12)
    setSoilSaturation(false)
  }

  // Simulation calculation
  const simRain = baseline.rainfall + rainDelta
  const simLevel = Number((baseline.waterLevel + levelDelta).toFixed(1))
  
  const rainFactor = (simRain / 200) * 45
  const levelFactor = (simLevel / 10) * 40
  const durationFactor = (durationHours / 48) * 10
  const soilBonus = soilSaturation ? 10 : 0
  
  const simProbability = Math.min(99, Math.max(5, Math.round(rainFactor + levelFactor + durationFactor + soilBonus)))
  
  let simRisk = 'safe'
  if (simProbability >= 80) simRisk = 'extreme'
  else if (simProbability >= 60) simRisk = 'high'
  else if (simProbability >= 35) simRisk = 'moderate'

  const baseMeta = RISK_LEVELS[baseline.risk] || RISK_LEVELS.safe
  const simMeta = RISK_LEVELS[simRisk] || RISK_LEVELS.safe
  const probDelta = simProbability - baseline.floodProbability

  const rainPercent = (rainDelta / 150) * 100
  const levelPercent = ((levelDelta - (-1.0)) / (3.0 - (-1.0))) * 100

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
              <span>Scenario Simulator / "What-If" Engine</span>
            </h3>
            <p className="text-xs text-eco-muted">
              Simulate extreme weather impact on {baseline.districtName || 'District'}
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
            {baseline.rainfall}mm · {baseline.waterLevel}m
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
            {simRain}mm (+{rainDelta}) · {simLevel}m (+{levelDelta > 0 ? `+${levelDelta}` : levelDelta})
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

        {/* River Water Level Slider */}
        <div className="space-y-1.5 rounded-xl border border-eco-border/40 bg-eco-bg/40 p-3">
          <div className="flex justify-between text-xs">
            <span className="flex items-center gap-1.5 text-eco-text font-medium">
              <Waves className="h-3.5 w-3.5 text-eco-primary" />
              <span>River Stage Adjustment</span>
            </span>
            <span className="font-mono font-bold text-eco-primary">
              {levelDelta >= 0 ? `+${levelDelta.toFixed(1)}` : levelDelta.toFixed(1)} m
            </span>
          </div>
          <input
            type="range"
            min={-1.0}
            max={3.0}
            step={0.1}
            value={levelDelta}
            onChange={(e) => setLevelDelta(Number(e.target.value))}
            style={{
              background: `linear-gradient(to right, var(--eco-primary) 0%, var(--eco-primary) ${levelPercent}%, var(--slider-track, #0B5A47) ${levelPercent}%, var(--slider-track, #0B5A47) 100%)`,
            }}
            className="w-full h-2 rounded-full cursor-pointer accent-eco-primary"
          />
          <div className="flex justify-between text-[10px] font-mono text-eco-muted">
            <span>-1.0 m</span>
            <span>0.0 m</span>
            <span>+3.0 m</span>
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
