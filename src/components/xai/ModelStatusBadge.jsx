import { useState, useEffect } from 'react'
import { Brain, Cpu, CheckCircle2, AlertTriangle, Info } from 'lucide-react'
import api from '@/services/api.js'

export default function ModelStatusBadge({ className = '' }) {
  const [modelData, setModelData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [showTooltip, setShowTooltip] = useState(false)

  useEffect(() => {
    let cancelled = false
    api
      .getModelStatus()
      .then((data) => {
        if (!cancelled && data) {
          setModelData(data)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setModelData(null)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const isMLActive = modelData?.isAvailable ?? false
  const algorithm = modelData?.algorithm || 'HistGradientBoostingClassifier (scikit-learn)'
  const modelVersion = modelData?.modelVersion || 'HGB-v2.4-Hydrology'
  const lastTrained = modelData?.lastTrained || '2026-08-15'
  const valF1 = modelData?.validationMetrics?.f1_at_0_5
  const valRoc = modelData?.validationMetrics?.roc_auc
  const testF1 = modelData?.testMetrics?.f1_at_0_5
  const testRoc = modelData?.testMetrics?.roc_auc
  const hasMetrics = valF1 !== undefined && valF1 !== null

  return (
    <div className={`relative inline-block ${className}`}>
      <button
        type="button"
        onMouseEnter={() => setShowTooltip(true)}
        onMouseLeave={() => setShowTooltip(false)}
        onClick={() => setShowTooltip(!showTooltip)}
        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold backdrop-blur-md transition-all shadow-sm ${
          isMLActive
            ? 'border-eco-primary/40 bg-eco-primary/10 text-eco-primary hover:bg-eco-primary/20'
            : 'border-amber-500/40 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20'
        }`}
      >
        <span className="relative flex h-2 w-2">
          <span
            className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
              isMLActive ? 'bg-eco-primary' : 'bg-amber-400'
            }`}
          />
          <span
            className={`relative inline-flex rounded-full h-2 w-2 ${
              isMLActive ? 'bg-eco-primary' : 'bg-amber-400'
            }`}
          />
        </span>

        {isMLActive ? <Brain className="h-3.5 w-3.5" /> : <Cpu className="h-3.5 w-3.5" />}

        <span>{isMLActive ? 'Active ML Engine' : 'Heuristic Fallback'}</span>
        <span className="font-mono text-[11px] opacity-80">
          {hasMetrics ? `(Val F1: ${valF1.toFixed(3)})` : isMLActive ? '(Active)' : '(Offline)'}
        </span>
      </button>

      {/* Trust & Model Metadata Tooltip */}
      {showTooltip && (
        <div className="absolute left-0 top-full mt-2 w-72 rounded-xl border border-eco-border bg-eco-surface/95 backdrop-blur-xl p-3 shadow-2xl z-[700] text-xs text-eco-text space-y-2">
          <div className="flex items-center justify-between border-b border-eco-border pb-1.5">
            <span className="font-bold flex items-center gap-1">
              <Info className="h-3.5 w-3.5 text-eco-primary" />
              <span>Inference Pipeline</span>
            </span>
            <span className="text-[10px] font-mono text-eco-muted">v{modelVersion}</span>
          </div>

          <div className="space-y-1.5 text-[11px] text-eco-muted">
            <div className="flex justify-between">
              <span>Algorithm:</span>
              <span className="font-mono text-eco-text font-semibold text-right text-[10px]">
                {algorithm}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Status:</span>
              <span className={`font-semibold ${isMLActive ? 'text-emerald-400' : 'text-amber-400'}`}>
                {isMLActive ? 'Trained Model Active' : 'Physics/Rule-Based Heuristic'}
              </span>
            </div>
            {hasMetrics ? (
              <>
                <div className="flex justify-between">
                  <span>Validation F1 / ROC:</span>
                  <span className="font-mono text-eco-text">
                    {valF1.toFixed(3)} / {valRoc ? valRoc.toFixed(3) : 'N/A'}
                  </span>
                </div>
                {testF1 !== undefined && (
                  <div className="flex justify-between">
                    <span>Test F1 / ROC:</span>
                    <span className="font-mono text-eco-text">
                      {testF1.toFixed(3)} / {testRoc ? testRoc.toFixed(3) : 'N/A'}
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div className="flex justify-between">
                <span>Metrics:</span>
                <span className="font-mono text-amber-400">Metrics Unavailable</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Last Model Check:</span>
              <span className="font-mono text-eco-text">{lastTrained}</span>
            </div>
            <div className="flex justify-between">
              <span>Risk Cutoffs:</span>
              <span className="font-mono text-[10px] text-eco-text">Mod: 3% | High: 10% | Ext: 25%</span>
            </div>
          </div>

          <p className="text-[10px] text-eco-muted/80 pt-1 border-t border-eco-border">
            {isMLActive
              ? 'HistGradientBoostingClassifier trained on decadal Assam hydrological dataset (NASA GPM, Open-Meteo, ASDMA historical labels).'
              : 'Statistical heuristic using direct rainfall & river discharge thresholds.'}
          </p>
        </div>
      )}
    </div>
  )
}

