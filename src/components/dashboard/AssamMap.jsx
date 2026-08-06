import { useState, useEffect } from 'react'
import { MapContainer, TileLayer, CircleMarker, Tooltip as LeafletTooltip, useMap } from 'react-leaflet'
import { useNavigate } from 'react-router-dom'
import { RISK_LEVELS, districts } from '@/data/dummyData.js'
import 'leaflet/dist/leaflet.css'

const ASSAM_CENTER = [26.2006, 92.9376]

function FlyToDistrict({ district }) {
  const map = useMap()
  useEffect(() => {
    if (district) map.flyTo([district.lat, district.lng], 9, { duration: 0.8 })
  }, [district, map])
  return null
}

export default function AssamMap({ height = 480, onSelect }) {
  const [hovered, setHovered] = useState(null)
  const [selected, setSelected] = useState(null)
  const navigate = useNavigate()

  const handleClick = (d) => {
    setSelected(d)
    onSelect ? onSelect(d) : navigate(`/district/${d.id}`)
  }

  return (
    <div className="relative overflow-hidden rounded-2xl" style={{ height }}>
      <MapContainer center={ASSAM_CENTER} zoom={7} scrollWheelZoom style={{ height: '100%', width: '100%' }}>
        <TileLayer
          attribution='&copy; OpenStreetMap contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FlyToDistrict district={selected} />
        {districts.map((d) => {
          const meta = RISK_LEVELS[d.risk]
          const isHovered = hovered === d.id
          return (
            <CircleMarker
              key={d.id}
              center={[d.lat, d.lng]}
              radius={isHovered ? 14 : 10}
              pathOptions={{
                color: meta.color,
                fillColor: meta.color,
                fillOpacity: 0.55,
                weight: 2,
              }}
              eventHandlers={{
                mouseover: () => setHovered(d.id),
                mouseout: () => setHovered(null),
                click: () => handleClick(d),
              }}
            >
              <LeafletTooltip direction="top" opacity={1} className="!rounded-xl !border-0 !shadow-lg">
                <div className="min-w-[180px] text-xs">
                  <p className="mb-1 text-sm font-semibold">{d.name}</p>
                  <p>Rainfall: <strong>{d.rainfall} mm</strong></p>
                  <p>River Level: <strong>{d.waterLevel} m</strong></p>
                  <p>Flood Risk: <strong style={{ color: meta.color }}>{meta.label}</strong></p>
                  <p>Population: <strong>{d.population.toLocaleString()}</strong></p>
                  <p>Elevation: <strong>{d.elevation} m</strong></p>
                </div>
              </LeafletTooltip>
            </CircleMarker>
          )
        })}
      </MapContainer>

      <div className="glass-card absolute bottom-4 left-4 z-[400] flex gap-3 bg-white/90 px-4 py-2 text-xs font-medium dark:bg-slate-900/90">
        {Object.entries(RISK_LEVELS).map(([key, meta]) => (
          <span key={key} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: meta.color }} />
            {meta.label}
          </span>
        ))}
      </div>
    </div>
  )
}
