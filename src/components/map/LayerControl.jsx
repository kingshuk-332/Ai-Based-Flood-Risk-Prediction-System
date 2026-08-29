import { useState } from 'react'
import { Layers, CloudRain, Waves, Mountain, Map as MapIcon, ChevronDown, ChevronUp } from 'lucide-react'

export default function LayerControl({
  layers = {
    rainfall: true,
    rivers: true,
    dem: false,
    boundaries: true,
  },
  onToggleLayer,
  className = '',
}) {
  const [isExpanded, setIsExpanded] = useState(false)

  const layerItems = [
    { key: 'rainfall', label: 'Rainfall Intensity', icon: CloudRain, color: '#06B6D4' },
    { key: 'rivers', label: 'River Networks', icon: Waves, color: '#0EA5E9' },
    { key: 'dem', label: 'DEM Elevation Overlay', icon: Mountain, color: '#10B981' },
    { key: 'boundaries', label: 'District Boundaries', icon: MapIcon, color: '#818CF8' },
  ]

  const activeCount = Object.values(layers).filter(Boolean).length

  return (
    <div className={`relative ${className}`}>
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex items-center gap-2 rounded-xl border border-eco-border bg-eco-surface/90 backdrop-blur-md px-3 py-2 text-xs font-semibold text-eco-text shadow-lg hover:bg-eco-surface-light transition"
        title="Toggle Map Layers"
      >
        <Layers className="h-4 w-4 text-eco-primary" />
        <span className="hidden sm:inline">Layers</span>
        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-eco-primary/20 text-[10px] font-bold text-eco-primary">
          {activeCount}
        </span>
        {isExpanded ? <ChevronUp className="h-3.5 w-3.5 text-eco-muted" /> : <ChevronDown className="h-3.5 w-3.5 text-eco-muted" />}
      </button>

      {isExpanded && (
        <div className="absolute right-0 top-full mt-2 w-60 rounded-xl border border-eco-border bg-eco-surface/95 backdrop-blur-xl p-3 shadow-2xl z-[600] space-y-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-eco-muted pb-1 border-b border-eco-border">
            Map Overlays
          </p>

          <div className="space-y-1.5 pt-1">
            {layerItems.map((item) => {
              const active = !!layers[item.key]
              const Icon = item.icon
              return (
                <label
                  key={item.key}
                  className={`flex items-center justify-between gap-2 rounded-lg p-2 text-xs cursor-pointer transition ${
                    active ? 'bg-eco-primary/10 text-eco-text' : 'text-eco-muted hover:bg-eco-surface-light hover:text-eco-text'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5" style={{ color: active ? item.color : '#94A3B8' }} />
                    <span className="font-medium text-[11px]">{item.label}</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => onToggleLayer?.(item.key)}
                    className="h-3.5 w-3.5 rounded border-eco-border bg-eco-bg text-eco-primary accent-eco-primary focus:ring-eco-primary"
                  />
                </label>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
