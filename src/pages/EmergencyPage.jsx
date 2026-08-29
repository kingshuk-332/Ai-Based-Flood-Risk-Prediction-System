import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import PageTransition from '@/components/common/PageTransition.jsx'
import EmergencyPanel from '@/components/monitoring/EmergencyPanel.jsx'
import UserLocation from '@/components/monitoring/UserLocation.jsx'
import { useGeolocation } from '@/hooks/useGeolocation.js'
import { useLiveWeather } from '@/hooks/useLiveWeather.js'

export default function EmergencyPage() {
  const { location } = useGeolocation()
  const weatherState = useLiveWeather(location.lat, location.lng)

  return (
    <PageTransition className="container py-6 space-y-6">
      <Breadcrumbs items={[{ label: 'Emergency Services' }]} />
      <div className="border-b border-eco-border pb-4">
        <span className="text-[10px] font-bold tracking-wider uppercase text-eco-coral font-mono">
          Disaster Response Units
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-eco-text tracking-tight">
          Emergency Services &amp; Relief Camps
        </h1>
        <p className="text-xs sm:text-sm text-eco-muted mt-0.5">
          Nearby hospitals, relief centers, police, fire stations, NDRF centers &amp; hotlines
        </p>
      </div>

      <UserLocation location={location} weather={weatherState.current} />

      <EmergencyPanel userLat={location.lat} userLng={location.lng} />
    </PageTransition>
  )
}
