import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import PageTransition from '@/components/common/PageTransition.jsx'
import WeatherDashboard from '@/components/monitoring/WeatherDashboard.jsx'
import WeatherForecast from '@/components/monitoring/WeatherForecast.jsx'
import { useLiveWeather } from '@/hooks/useLiveWeather.js'
import { useGeolocation } from '@/hooks/useGeolocation.js'

export default function WeatherPage() {
  const { location } = useGeolocation()
  const weatherState = useLiveWeather(location.lat, location.lng)

  return (
    <PageTransition className="container py-6 space-y-6">
      <Breadcrumbs items={[{ label: 'Live Weather' }]} />
      <div className="border-b border-eco-border pb-4">
        <span className="text-[10px] font-bold tracking-wider uppercase text-eco-primary font-mono">
          Meteorological Telemetry
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-eco-text tracking-tight">
          Live Weather Monitoring &amp; Forecast
        </h1>
        <p className="text-xs sm:text-sm text-eco-muted mt-0.5">
          Real-time weather metrics from Open-Meteo, 48-hour hourly &amp; 7-day forecast
        </p>
      </div>

      <WeatherDashboard
        weather={weatherState.current}
        secondsRemaining={weatherState.secondsRemaining}
        isRefreshing={weatherState.isRefreshing}
        onRefresh={weatherState.refreshNow}
      />

      <WeatherForecast hourly={weatherState.hourly} daily={weatherState.daily} />
    </PageTransition>
  )
}
