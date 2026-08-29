import { useState, useEffect } from 'react'

export function useLiveAlerts(weatherData, riverData) {
  const [alerts, setAlerts] = useState([])

  useEffect(() => {
    const activeAlerts = []

    if (weatherData?.current) {
      const rainfall = weatherData.current.rainfall || 0
      const windSpeed = weatherData.current.windSpeed || 0

      if (rainfall >= 60) {
        activeAlerts.push({
          id: 'alt_heavy_rain',
          title: 'Extreme Rainfall Warning',
          message: `Heavy downpour detected: ${rainfall} mm/h rainfall in region.`,
          level: 'extreme',
          type: 'rainfall',
          timestamp: new Date().toISOString(),
        })
      } else if (rainfall >= 30) {
        activeAlerts.push({
          id: 'alt_mod_rain',
          title: 'Moderate to Heavy Rainfall Alert',
          message: `Active rainfall recorded: ${rainfall} mm/h.`,
          level: 'high',
          type: 'rainfall',
          timestamp: new Date().toISOString(),
        })
      }

      if (windSpeed >= 50) {
        activeAlerts.push({
          id: 'alt_wind',
          title: 'High Wind Speed Warning',
          message: `Strong winds reported at ${windSpeed} km/h.`,
          level: 'high',
          type: 'weather',
          timestamp: new Date().toISOString(),
        })
      }
    }

    if (riverData && Array.isArray(riverData)) {
      riverData.forEach((st) => {
        if (st.status === 'danger') {
          activeAlerts.push({
            id: `alt_river_${st.id}`,
            title: `Danger Level Exceeded — ${st.name}`,
            message: `${st.river} river flow at ${Math.round(st.currentDischarge)} m³/s, exceeding critical warning thresholds.`,
            level: 'extreme',
            type: 'river',
            timestamp: st.lastUpdated || new Date().toISOString(),
          })
        } else if (st.status === 'warning') {
          activeAlerts.push({
            id: `alt_river_warn_${st.id}`,
            title: `River Warning Level — ${st.name}`,
            message: `${st.river} water level rising near warning threshold.`,
            level: 'high',
            type: 'river',
            timestamp: st.lastUpdated || new Date().toISOString(),
          })
        }
      })
    }

    // Default fallback alert if none triggered
    if (activeAlerts.length === 0) {
      activeAlerts.push({
        id: 'alt_default_notice',
        title: 'Assam Flood Monitoring Active',
        message: 'All major rivers and weather stations reporting normal operating parameters.',
        level: 'safe',
        type: 'info',
        timestamp: new Date().toISOString(),
      })
    }

    setAlerts(activeAlerts)
  }, [weatherData, riverData])

  return alerts
}

export default useLiveAlerts
