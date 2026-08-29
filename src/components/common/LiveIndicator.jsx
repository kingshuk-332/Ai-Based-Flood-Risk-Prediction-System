import { cn } from '@/lib/utils.js'

const COLOR_MAP = {
  green: { ping: 'bg-emerald-400', dot: 'bg-emerald-500' },
  amber: { ping: 'bg-amber-400', dot: 'bg-amber-500' },
  red: { ping: 'bg-red-400', dot: 'bg-red-500' },
  cyan: { ping: 'bg-eco-primary', dot: 'bg-eco-primary' },
}

export default function LiveIndicator({ color = 'green', label, className }) {
  const colors = COLOR_MAP[color] || COLOR_MAP.green

  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      <span className="relative flex h-2 w-2">
        <span
          className={cn(
            'animate-ping absolute inline-flex h-full w-full rounded-full opacity-75',
            colors.ping
          )}
        />
        <span
          className={cn(
            'relative inline-flex rounded-full h-2 w-2',
            colors.dot
          )}
        />
      </span>
      {label && (
        <span className="text-[10px] font-semibold tracking-wide">
          {label}
        </span>
      )}
    </span>
  )
}
