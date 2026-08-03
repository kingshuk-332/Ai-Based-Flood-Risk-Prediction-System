import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import WeatherDashboard from '@/components/monitoring/WeatherDashboard.jsx'
import WeatherForecast from '@/components/monitoring/WeatherForecast.jsx'
import { useLiveWeather } from '@/hooks/useLiveWeather.js'
import { useGeolocation } from '@/hooks/useGeolocation.js'

export default function WeatherPage() {
  const { location } = useGeolocation()
  const weatherState = useLiveWeather(location.lat, location.lng)

  return (
    <div className="container py-6 space-y-6">
      <Breadcrumbs items={[{ label: 'Live Weather' }]} />
      <div>
        <h1 className="text-2xl font-bold text-slate-800 dark:text-white">Live Weather Monitoring &amp; Forecast</h1>
        <p className="text-sm text-slate-500">Real-time weather metrics from Open-Meteo, 48-hour hourly &amp; 7-day forecast</p>
      </div>

      <WeatherDashboard
        weather={weatherState.current}
        secondsRemaining={weatherState.secondsRemaining}
        isRefreshing={weatherState.isRefreshing}
        onRefresh={weatherState.refreshNow}
      />

      <WeatherForecast hourly={weatherState.hourly} daily={weatherState.daily} />
    </div>
  )
}
