import { motion } from 'framer-motion'
import { RISK_LEVELS } from '@/data/dummyData.js'

export default function ProgressBar({ value, level = 'moderate', label, max = 100, displaySuffix = '%' }) {
  const color = RISK_LEVELS[level]?.color || '#2563EB'
  const widthPct = Math.min(100, (value / max) * 100)
  return (
    <div>
      {label && (
        <div className="mb-1.5 flex justify-between text-sm font-medium text-slate-600 dark:text-slate-300">
          <span>{label}</span>
          <span>{value}{displaySuffix}</span>
        </div>
      )}
      <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-slate-800">
        <motion.div
          className="h-full rounded-full"
          style={{ backgroundColor: color }}
          initial={{ width: 0 }}
          animate={{ width: `${widthPct}%` }}
          transition={{ duration: 1, ease: 'easeOut' }}
        />
      </div>
    </div>
  )
}
