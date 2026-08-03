import { Circle } from 'react-leaflet'

// Color map according to requirements:
// Blue → Low (<10mm), Yellow → Moderate (10-30mm), Orange → Heavy (30-60mm), Red → Extreme (>60mm)
export function getRainfallColor(rainfall) {
  if (rainfall >= 60) return '#EF4444' // Red - Extreme
  if (rainfall >= 30) return '#F97316' // Orange - Heavy
  if (rainfall >= 10) return '#FACC15' // Yellow - Moderate
  return '#3B82F6'                     // Blue - Low
}

export function getRainfallLabel(rainfall) {
  if (rainfall >= 60) return 'Extreme (>60mm)'
  if (rainfall >= 30) return 'Heavy (30-60mm)'
  if (rainfall >= 10) return 'Moderate (10-30mm)'
  return 'Low (<10mm)'
}

export default function RainfallLayer({ districts = [], visible = true }) {
  if (!visible) return null

  return (
    <>
      {districts.map((d) => {
        const color = getRainfallColor(d.rainfall)
        // Scale radius proportional to rainfall intensity
        const radius = Math.max(15000, Math.min(45000, (d.rainfall || 10) * 400))

        return (
          <Circle
            key={`rain_${d.id}`}
            center={[d.lat, d.lng]}
            radius={radius}
            pathOptions={{
              color,
              fillColor: color,
              fillOpacity: 0.3,
              weight: 1.5,
              dashArray: '4, 4',
            }}
          />
        )
      })}
    </>
  )
}
