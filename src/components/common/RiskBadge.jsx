import { AlertTriangle, ShieldCheck, AlertCircle, Flame } from 'lucide-react'
import { RISK_LEVELS } from '@/data/dummyData.js'
import { cn } from '@/lib/utils.js'

const ICONS = {
  safe: ShieldCheck,
  moderate: AlertCircle,
  high: AlertTriangle,
  extreme: Flame,
}

export default function RiskBadge({ level, size = 'md' }) {
  const meta = RISK_LEVELS[level] || RISK_LEVELS.safe
  const Icon = ICONS[level] || ShieldCheck
  const sizes = {
    sm: 'text-xs px-2 py-0.5 gap-1',
    md: 'text-sm px-3 py-1 gap-1.5',
    lg: 'text-base px-4 py-1.5 gap-2',
  }
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full font-semibold text-white shadow-sm',
        sizes[size]
      )}
      style={{ backgroundColor: meta.color }}
    >
      <Icon className="h-[1em] w-[1em]" />
      {meta.label}
    </span>
  )
}
