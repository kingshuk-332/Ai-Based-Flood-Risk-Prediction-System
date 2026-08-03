import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import EmergencyPanel from '@/components/monitoring/EmergencyPanel.jsx'
import UserLocation from '@/components/monitoring/UserLocation.jsx'
import { useGeolocation } from '@/hooks/useGeolocation.js'
import { useLiveWeather } from '@/hooks/useLiveWeather.js'

export default function EmergencyPage() {
  const { location } = useGeolocation()
  const weatherState = useLiveWeather(location.lat, location.lng)

  return (
    <div className="container py-6 space-y-6">
      <Breadcrumbs items={[{ label: 'Emergency Services' }]} />
      <div>
        <h1 className="text-2xl font-bold text-slate-800 dark:text-white">Emergency Services &amp; Relief Camps</h1>
        <p className="text-sm text-slate-500">Nearby hospitals, relief centers, police, fire stations, NDRF centers &amp; hotlines</p>
      </div>

      <UserLocation location={location} weather={weatherState.current} />

      <EmergencyPanel userLat={location.lat} userLng={location.lng} />
    </div>
  )
}
