import { motion } from 'framer-motion'

const variants = {
  card: { width: '100%', height: 120, lines: 3 },
  chart: { width: '100%', height: 200, lines: 0 },
  drawer: { width: '100%', height: 400, lines: 6 },
  map: { width: '100%', height: 500, lines: 0 },
  badge: { width: 80, height: 24, lines: 0 },
  line: { width: '100%', height: 16, lines: 0 },
}

export default function SkeletonLoader({ variant = 'card', lines, width, height, className = '' }) {
  const preset = variants[variant] || variants.card
  const lineCount = lines ?? preset.lines
  const w = width ?? preset.width
  const h = height ?? preset.height

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className={`rounded-2xl bg-eco-surface border border-eco-border overflow-hidden ${className}`}
      style={{ width: w, height: typeof h === 'number' ? `${h}px` : h }}
    >
      {variant === 'chart' || variant === 'map' ? (
        <div className="skeleton h-full w-full" />
      ) : (
        <div className="p-4 space-y-3">
          {/* Header skeleton */}
          <div className="flex items-center gap-3">
            <div className="skeleton h-10 w-10 rounded-xl shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="skeleton h-4 w-3/4 rounded-md" />
              <div className="skeleton h-3 w-1/2 rounded-md" />
            </div>
          </div>
          {/* Lines */}
          {Array.from({ length: lineCount }).map((_, i) => (
            <div
              key={i}
              className="skeleton h-3 rounded-md"
              style={{ width: `${85 - i * 10}%` }}
            />
          ))}
        </div>
      )}
    </motion.div>
  )
}

export function SkeletonLine({ width = '100%', height = 16, className = '' }) {
  return (
    <div
      className={`skeleton rounded-md ${className}`}
      style={{ width, height }}
    />
  )
}

export function SkeletonGrid({ count = 4, variant = 'card', className = '' }) {
  return (
    <div className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-4 ${className}`}>
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonLoader key={i} variant={variant} />
      ))}
    </div>
  )
}
