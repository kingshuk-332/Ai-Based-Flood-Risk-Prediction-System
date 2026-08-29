import { motion } from 'framer-motion'
import { TrendingUp, TrendingDown, Minus } from 'lucide-react'

export default function DeltaBadge({
  value,
  previousValue,
  delta: propDelta,
  unit = '',
  label = 'vs 24h avg',
  isAlertOnIncrease = true, // for rainfall/risk, increase is warning/coral
  className = '',
}) {
  const delta = propDelta !== undefined
    ? propDelta
    : previousValue !== undefined && value !== undefined
    ? Number((value - previousValue).toFixed(1))
    : 0

  const isPositive = delta > 0
  const isNeutral = delta === 0
  const isWarning = isAlertOnIncrease ? isPositive : !isPositive

  return (
    <motion.span
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold border ${
        isNeutral
          ? 'bg-eco-muted/10 text-eco-muted border-eco-border'
          : isWarning
          ? 'bg-eco-coral/15 text-eco-coral border-eco-coral/30'
          : 'bg-eco-primary/15 text-eco-primary border-eco-primary/30'
      } ${className}`}
    >
      {isNeutral ? (
        <Minus className="h-3 w-3" />
      ) : isPositive ? (
        <TrendingUp className="h-3 w-3" />
      ) : (
        <TrendingDown className="h-3 w-3" />
      )}

      <span>
        {isPositive ? `+${delta}` : delta}
        {unit}
      </span>

      {label && <span className="opacity-75 font-sans text-[10px] ml-0.5">{label}</span>}
    </motion.span>
  )
}
