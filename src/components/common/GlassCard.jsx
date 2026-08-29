import { motion } from 'framer-motion'
import { cn } from '@/lib/utils.js'

export default function GlassCard({ children, className, hover = true, delay = 0, ...props }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      whileHover={hover ? { y: -2, transition: { duration: 0.2 } } : undefined}
      transition={{ duration: 0.4, delay, ease: 'easeOut' }}
      className={cn(
        'glass-card p-5',
        hover && 'hover-lift hover:shadow-lift',
        className
      )}
      {...props}
    >
      {children}
    </motion.div>
  )
}
