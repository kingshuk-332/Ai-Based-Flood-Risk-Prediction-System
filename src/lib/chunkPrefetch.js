let liveMonitoringPrefetched = false
let idleHandle = null

/**
 * Schedules a low-priority idle prefetch of the LiveMonitoring route and
 * ApexCharts section ONLY when the user hovers or focuses the "Live Monitoring"
 * navigation link — never during initial page load.
 */
export function scheduleLiveMonitoringPrefetch() {
  if (liveMonitoringPrefetched || idleHandle !== null) {
    return
  }

  const runPrefetch = () => {
    idleHandle = null
    if (liveMonitoringPrefetched) return
    liveMonitoringPrefetched = true
    import('@/pages/LiveMonitoring.jsx').catch(() => {
      liveMonitoringPrefetched = false
    })
    import('@/components/monitoring/LiveCharts.jsx').catch(() => {
      liveMonitoringPrefetched = false
    })
  }

  if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
    idleHandle = window.requestIdleCallback(runPrefetch, { timeout: 1500 })
  } else {
    idleHandle = setTimeout(runPrefetch, 120)
  }
}
