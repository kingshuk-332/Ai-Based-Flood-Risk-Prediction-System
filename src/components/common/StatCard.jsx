import GlassCard from './GlassCard.jsx'
import AnimatedCounter from './AnimatedCounter.jsx'
import { cn } from '@/lib/utils.js'

export default function StatCard({ icon: Icon, label, value, decimals = 0, suffix = '', accent = 'primary', delay = 0 }) {
  const accents = {
    primary: 'bg-primary/10 text-primary',
    safe: 'bg-risk-safe/10 text-risk-safe',
    moderate: 'bg-risk-moderate/10 text-yellow-600',
    high: 'bg-risk-high/10 text-risk-high',
    extreme: 'bg-risk-extreme/10 text-risk-extreme',
  }
  return (
    <GlassCard delay={delay} className="flex items-center gap-4">
      <div className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-xl', accents[accent])}>
        <Icon className="h-6 w-6" />
      </div>
      <div>
        <p className="text-3xl font-bold text-slate-800 dark:text-white">
          <AnimatedCounter value={value} decimals={decimals} suffix={suffix} />
        </p>
        <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
      </div>
    </GlassCard>
  )
}
