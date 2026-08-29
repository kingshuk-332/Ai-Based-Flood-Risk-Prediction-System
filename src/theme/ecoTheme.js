// ── Eco-Tech Design System — Centralized Theme Constants ──────────────────────
// All color tokens, chart palettes, risk mappings, and recharts presets live here.

export const ECO_COLORS = {
  bg: '#041E17',
  surface: '#06382C',
  border: '#0B5A47',
  primary: '#06B6D4',     // Cyan
  primaryMuted: '#0891B2',
  coral: '#F97316',       // Alert / severe
  coralMuted: '#EA580C',
  text: '#E2E8F0',
  muted: '#94A3B8',
  success: '#22C55E',
  warning: '#FACC15',
  white: '#FFFFFF',
  surfaceLight: '#0A4D3C',
}

export const RISK_COLORS = {
  safe:     { color: '#22C55E', label: 'Safe',     bg: 'bg-emerald-500/15', text: 'text-emerald-400', border: 'border-emerald-500/30' },
  moderate: { color: '#FACC15', label: 'Moderate', bg: 'bg-amber-500/15',   text: 'text-amber-400',   border: 'border-amber-500/30' },
  high:     { color: '#F97316', label: 'High',     bg: 'bg-orange-500/15',  text: 'text-orange-400',  border: 'border-orange-500/30' },
  extreme:  { color: '#EF4444', label: 'Extreme',  bg: 'bg-red-500/15',     text: 'text-red-400',     border: 'border-red-500/30' },
}

// Recharts theme presets for eco-dark charts
export const CHART_THEME = {
  axisColor: '#94A3B8',
  gridColor: '#0B5A47',
  tooltipBg: '#06382C',
  tooltipBorder: '#0B5A47',
  tooltipText: '#E2E8F0',
  cyan: '#06B6D4',
  coral: '#F97316',
  emerald: '#22C55E',
  amber: '#FACC15',
  indigo: '#818CF8',
  // Gradient stops
  cyanFaded: 'rgba(6, 182, 212, 0.08)',
  coralFaded: 'rgba(249, 115, 22, 0.08)',
}

// Threshold levels for water level charts (meters)
export const WATER_THRESHOLDS = {
  warning: { value: 6.5, label: 'Warning Level', color: '#FACC15' },
  danger:  { value: 8.0, label: 'Danger Level',  color: '#F97316' },
}

// High-contrast outdoor mode overrides
export const HIGH_CONTRAST = {
  bg: '#000000',
  surface: '#1A1A1A',
  border: '#404040',
  text: '#FFFFFF',
  primary: '#00E5FF',
  coral: '#FF6D00',
  muted: '#CCCCCC',
}

// Chart gradient definitions helper
export const makeGradientId = (prefix) => `eco-grad-${prefix}`
