import { useEffect, useRef, useState } from 'react'

/**
 * Animates a numeric value from 0 to `end` over `duration` ms.
 * Returns the current animated value, formatted with `decimals`.
 */
export default function useCountUp(end, duration = 1500, decimals = 0, start = true) {
  const [value, setValue] = useState(0)
  const frameRef = useRef()

  useEffect(() => {
    if (!start) return
    let startTime = null
    const animate = (timestamp) => {
      if (startTime === null) startTime = timestamp
      const progress = Math.min((timestamp - startTime) / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setValue(end * eased)
      if (progress < 1) {
        frameRef.current = requestAnimationFrame(animate)
      }
    }
    frameRef.current = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frameRef.current)
  }, [end, duration, start])

  return decimals > 0 ? value.toFixed(decimals) : Math.round(value).toLocaleString()
}
