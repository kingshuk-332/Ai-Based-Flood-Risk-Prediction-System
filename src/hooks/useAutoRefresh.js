import { useEffect, useState, useRef, useCallback } from 'react'

/**
 * Custom hook for periodic auto-refresh with countdown timer and manual trigger
 */
export function useAutoRefresh(callback, intervalMs = 120000, enabled = true) {
  const [lastUpdated, setLastUpdated] = useState(new Date())
  const [secondsRemaining, setSecondsRemaining] = useState(Math.floor(intervalMs / 1000))
  const [isRefreshing, setIsRefreshing] = useState(false)
  const savedCallback = useRef(callback)

  useEffect(() => {
    savedCallback.current = callback
  }, [callback])

  const triggerRefresh = useCallback(async () => {
    setIsRefreshing(true)
    try {
      if (savedCallback.current) {
        await savedCallback.current()
      }
      setLastUpdated(new Date())
    } catch (err) {
      console.error('AutoRefresh execution failed:', err)
    } finally {
      setIsRefreshing(false)
      setSecondsRemaining(Math.floor(intervalMs / 1000))
    }
  }, [intervalMs])

  useEffect(() => {
    if (!enabled) return

    setSecondsRemaining(Math.floor(intervalMs / 1000))

    const timer = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          triggerRefresh()
          return Math.floor(intervalMs / 1000)
        }
        return prev - 1
      })
    }, 1000)

    return () => clearInterval(timer)
  }, [intervalMs, enabled, triggerRefresh])

  return {
    lastUpdated,
    secondsRemaining,
    isRefreshing,
    refreshNow: triggerRefresh,
  }
}

export default useAutoRefresh
