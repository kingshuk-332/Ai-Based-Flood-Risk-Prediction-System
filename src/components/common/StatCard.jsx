import GlassCard from './GlassCard.jsx'
import AnimatedCounter from './AnimatedCounter.jsx'
import { cn } from '@/lib/utils.js'

export default function StatCard({ icon: Icon, label, value, decimals = 0, suffix = '', accent = 'primary', delay = 0 }) {
  const accents = {
    primary: 'bg-eco-primary/15 text-eco-primary border border-eco-primary/30',
    safe: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30',
    moderate: 'bg-amber-500/15 text-amber-400 border border-amber-500/30',
    high: 'bg-eco-coral/15 text-eco-coral border border-eco-coral/30',
    extreme: 'bg-red-500/15 text-red-400 border border-red-500/30',
  }
  return (
    <GlassCard delay={delay} className="flex items-center gap-4">
      <div className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-xl', accents[accent])}>
        <Icon className="h-6 w-6" />
      </div>
      <div>
        <p className="text-3xl font-bold font-mono text-eco-text">
          <AnimatedCounter value={value} decimals={decimals} suffix={suffix} />
        </p>
        <p className="text-xs text-eco-muted">{label}</p>
      </div>
    </GlassCard>
  )
}
