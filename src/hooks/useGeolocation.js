import { useState, useEffect } from 'react'

// Default fallback location: Guwahati, Assam
const DEFAULT_LOCATION = {
  lat: 26.1445,
  lng: 91.7362,
  name: 'Guwahati (Default)',
  accuracy: null,
  error: null,
}

export function useGeolocation() {
  const [location, setLocation] = useState(DEFAULT_LOCATION)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocation((prev) => ({ ...prev, error: 'Geolocation is not supported by your browser' }))
      setLoading(false)
      return
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          name: 'Current Location',
          error: null,
        })
        setLoading(false)
      },
      (err) => {
        setLocation((prev) => ({
          ...prev,
          error: err.message || 'Unable to retrieve location',
        }))
        setLoading(false)
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 300000,
      }
    )
  }, [])

  return { location, loading }
}

export default useGeolocation
