import useCountUp from '@/hooks/useCountUp.js'

export default function AnimatedCounter({ value, decimals = 0, suffix = '', prefix = '', className }) {
  const animated = useCountUp(value, 1600, decimals)
  return (
    <span className={className}>
      {prefix}
      {animated}
      {suffix}
    </span>
  )
}
