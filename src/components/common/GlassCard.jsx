import { motion } from 'framer-motion'
import { cn } from '@/lib/utils.js'

export default function GlassCard({ children, className, hover = true, delay = 0, ...props }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5, delay }}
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
