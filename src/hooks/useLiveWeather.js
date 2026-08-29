import { useState, useEffect, useCallback } from 'react'
import { getCurrentWeather, getHourlyForecast, getDailyForecast } from '@/services/weatherApi.js'
import { useAutoRefresh } from './useAutoRefresh.js'

export function useLiveWeather(lat = 26.1445, lng = 91.7362, refreshInterval = 120000) {
  const [current, setCurrent] = useState(null)
  const [hourly, setHourly] = useState([])
  const [daily, setDaily] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchWeatherData = useCallback(async () => {
    try {
      const [currData, hourlyData, dailyData] = await Promise.all([
        getCurrentWeather(lat, lng),
        getHourlyForecast(lat, lng),
        getDailyForecast(lat, lng),
      ])
      setCurrent(currData)
      setHourly(hourlyData)
      setDaily(dailyData)
      setError(null)
    } catch (err) {
      console.error('Error fetching weather:', err)
      setError('Failed to fetch live weather data')
    } finally {
      setLoading(false)
    }
  }, [lat, lng])

  useEffect(() => {
    fetchWeatherData()
  }, [fetchWeatherData])

  const refreshState = useAutoRefresh(fetchWeatherData, refreshInterval)

  return {
    current,
    hourly,
    daily,
    loading,
    error,
    ...refreshState,
  }
}

export default useLiveWeather
