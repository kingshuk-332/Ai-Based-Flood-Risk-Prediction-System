import { useState, useEffect, useRef } from 'react'
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Tooltip,
  GeoJSON,
  useMap,
} from 'react-leaflet'
import { useNavigate } from 'react-router-dom'
import 'leaflet/dist/leaflet.css'
import LocationSearch from './LocationSearch.jsx'
import RainfallLayer from './RainfallLayer.jsx'
import assamRiversData from '@/data/assamRivers.json'
import assamBoundariesData from '@/data/assamBoundaries.json'
import { RISK_LEVELS, districts as defaultDistricts } from '@/data/dummyData.js'
import { Maximize2, Compass } from 'lucide-react'
import api from '@/services/api.js'

const ASSAM_CENTER = [26.2006, 92.9376]

function MapFlyTo({ target }) {
  const map = useMap()
  useEffect(() => {
    if (target) {
      map.flyTo([target.lat, target.lng], target.zoom || 11, { duration: 1.2 })
    }
  }, [target, map])
  return null
}

function MapControlPanel({ onToggleFullscreen, isFullscreen, onResetView }) {
  return (
    <div className="absolute right-4 top-4 z-[400] flex flex-col gap-2">
      <button
        onClick={onResetView}
        title="Reset Map View"
        className="flex h-9 w-9 items-center justify-center rounded-xl border border-eco-border bg-eco-surface/90 shadow-md backdrop-blur-md transition hover:bg-eco-surface-light text-eco-primary"
      >
        <Compass className="h-4.5 w-4.5" />
      </button>

      <button
        onClick={onToggleFullscreen}
        title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
        className="flex h-9 w-9 items-center justify-center rounded-xl border border-eco-border bg-eco-surface/90 shadow-md backdrop-blur-md transition hover:bg-eco-surface-light text-eco-text"
      >
        <Maximize2 className="h-4.5 w-4.5" />
      </button>
    </div>
  )
}

export default function LiveMap({ height = '600px', districts: propDistricts, onSelectDistrict }) {
  const [internalDistricts, setInternalDistricts] = useState(defaultDistricts)
  const [selectedTarget, setSelectedTarget] = useState(null)
  const [showRainfallLayer, setShowRainfallLayer] = useState(true)
  const [showRivers, setShowRivers] = useState(true)
  const [showBoundaries, setShowBoundaries] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [hoveredDistrict, setHoveredDistrict] = useState(null)
  const containerRef = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!propDistricts || propDistricts.length === 0) {
      let cancelled = false
      api
        .getDistricts()
        .then((data) => {
          if (!cancelled && Array.isArray(data) && data.length > 0) {
            setInternalDistricts(data)
          }
        })
        .catch(() => {})
      return () => {
        cancelled = true
      }
    }
  }, [propDistricts])

  const activeDistricts = propDistricts && propDistricts.length > 0 ? propDistricts : internalDistricts

  const handleMarkerClick = (d) => {
    setSelectedTarget({ lat: d.lat, lng: d.lng, zoom: 10 })
    if (onSelectDistrict) {
      onSelectDistrict(d)
    } else {
      navigate(`/district/${d.id}`)
    }
  }

  const handleSelectSearchLocation = (item) => {
    setSelectedTarget({ lat: item.lat, lng: item.lng, zoom: 12 })
  }

  const toggleFullscreen = () => {
    if (!containerRef.current) return
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch((err) => console.error(err))
      setIsFullscreen(true)
    } else {
      document.exitFullscreen().catch((err) => console.error(err))
      setIsFullscreen(false)
    }
  }

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden rounded-2xl border border-eco-border bg-eco-bg shadow-2xl transition-all ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none h-screen' : ''
      }`}
      style={{ height: isFullscreen ? '100vh' : height }}
    >
      {/* Top Bar Overlay */}
      <div className="absolute left-4 top-4 z-[400] flex flex-wrap items-center gap-2">
        <LocationSearch onSelectLocation={handleSelectSearchLocation} />

        <div className="flex items-center gap-1.5 rounded-xl border border-eco-border bg-eco-surface/90 px-3 py-2 text-xs font-medium shadow-md backdrop-blur-md text-eco-text">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showRainfallLayer}
              onChange={(e) => setShowRainfallLayer(e.target.checked)}
              className="rounded text-eco-primary accent-eco-primary border-eco-border bg-eco-bg"
            />
            <span>Rainfall Heatmap</span>
          </label>
        </div>
      </div>

      <MapContainer
        center={ASSAM_CENTER}
        zoom={7}
        scrollWheelZoom
        style={{ height: '100%', width: '100%', background: '#041E17' }}
      >
        <MapFlyTo target={selectedTarget} />
        <MapControlPanel
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
          onResetView={() => setSelectedTarget({ lat: ASSAM_CENTER[0], lng: ASSAM_CENTER[1], zoom: 7 })}
        />

        {/* Esri Dark Canvas Vector Base Layer */}
        <TileLayer
          attribution='&copy; <a href="https://www.esri.com/">Esri</a>, OpenStreetMap contributors'
          url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
        />
        <TileLayer
          attribution=""
          url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}"
          pane="shadowPane"
        />

        {/* State Boundary Overlay */}
        {showBoundaries && (
          <GeoJSON
            data={assamBoundariesData}
            style={{
              color: '#06B6D4',
              weight: 2,
              dashArray: '6, 6',
              fillOpacity: 0.03,
              fillColor: '#06B6D4',
            }}
          />
        )}

        {/* Rivers Overlay */}
        {showRivers && (
          <GeoJSON
            data={assamRiversData}
            style={{
              color: '#0EA5E9',
              weight: 3,
              opacity: 0.85,
            }}
          />
        )}

        {/* Live Rainfall Overlay */}
        <RainfallLayer districts={activeDistricts} visible={showRainfallLayer} />

        {/* District Markers with Pulse & Clustering */}
        {activeDistricts.map((d) => {
          const meta = RISK_LEVELS[d.risk] || RISK_LEVELS.safe
          const isHovered = hoveredDistrict === d.id
          const isExtreme = d.risk === 'extreme'

          return (
            <CircleMarker
              key={d.id}
              center={[d.lat, d.lng]}
              radius={isHovered ? 16 : isExtreme ? 13 : 10}
              pathOptions={{
                color: meta.color,
                fillColor: meta.color,
                fillOpacity: isExtreme ? 0.85 : 0.65,
                weight: isExtreme ? 3 : 2,
              }}
              eventHandlers={{
                mouseover: () => setHoveredDistrict(d.id),
                mouseout: () => setHoveredDistrict(null),
                click: () => handleMarkerClick(d),
              }}
            >
              <Tooltip direction="top" opacity={1} className="!rounded-xl !border-0 !p-3 !shadow-xl">
                <div className="min-w-[180px] text-xs font-sans">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-slate-100">{d.name}</p>
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white"
                      style={{ backgroundColor: meta.color }}
                    >
                      {meta.label}
                    </span>
                  </div>
                  <div className="space-y-0.5 text-slate-300 font-mono">
                    <p>Rainfall: <strong>{d.rainfall} mm</strong></p>
                    <p>Water Level: <strong>{d.waterLevel} m</strong></p>
                    <p>Elevation: <strong>{d.elevation} m</strong></p>
                  </div>
                </div>
              </Tooltip>
            </CircleMarker>
          )
        })}
      </MapContainer>

      {/* Map Legend */}
      <div className="absolute bottom-4 left-4 z-[400] flex flex-wrap items-center gap-3 rounded-xl border border-eco-border bg-eco-surface/90 px-4 py-2 text-xs font-medium shadow-lg backdrop-blur-md text-eco-text">
        <span className="text-eco-muted font-semibold uppercase tracking-wider text-[10px]">
          Risk Levels:
        </span>
        {Object.entries(RISK_LEVELS).map(([key, meta]) => (
          <span key={key} className="flex items-center gap-1.5 text-[11px]">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: meta.color }} />
            {meta.label}
          </span>
        ))}
      </div>
    </div>
  )
}
