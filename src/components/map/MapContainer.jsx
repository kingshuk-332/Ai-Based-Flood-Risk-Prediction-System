import { useState, useEffect, useRef } from 'react'
import {
  MapContainer as LeafletMap,
  TileLayer,
  CircleMarker,
  Tooltip,
  GeoJSON,
  useMap,
} from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { Maximize2, Compass } from 'lucide-react'
import assamRiversData from '@/data/assamRivers.json'
import assamBoundariesData from '@/data/assamBoundaries.json'
import { RISK_LEVELS, districts as defaultDistricts } from '@/data/dummyData.js'
import RainfallLayer from '@/components/monitoring/RainfallLayer.jsx'
import TimeScrubber from './TimeScrubber.jsx'
import DistrictDrawer from './DistrictDrawer.jsx'
import MapSearch from './MapSearch.jsx'
import LayerControl from './LayerControl.jsx'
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

function MapControlPanel({ onResetView, isFullscreen, onToggleFullscreen }) {
  return (
    <div className="absolute right-4 top-4 z-[400] flex flex-col gap-2">
      <button
        onClick={onResetView}
        title="Reset Map View"
        className="flex h-9 w-9 items-center justify-center rounded-xl border border-eco-border bg-eco-surface/90 shadow-md backdrop-blur-md transition hover:bg-eco-surface-light text-eco-text"
      >
        <Compass className="h-4.5 w-4.5 text-eco-primary" />
      </button>

      <button
        onClick={onToggleFullscreen}
        title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
        className="flex h-9 w-9 items-center justify-center rounded-xl border border-eco-border bg-eco-surface/90 shadow-md backdrop-blur-md transition hover:bg-eco-surface-light text-eco-text"
      >
        <Maximize2 className="h-4.5 w-4.5 text-eco-text" />
      </button>
    </div>
  )
}

export default function MapContainer({
  height = '620px',
  districts: propDistricts,
  onSelectDistrict,
  selectedDistrict: propSelectedDistrict,
  onTimeChange,
  showTimeline = true,
  className = '',
}) {
  const [districts, setDistricts] = useState(propDistricts || defaultDistricts)
  const [selectedTarget, setSelectedTarget] = useState(null)
  const [activeDistrict, setActiveDistrict] = useState(propSelectedDistrict || null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [hoveredDistrict, setHoveredDistrict] = useState(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isLightMode, setIsLightMode] = useState(() => document.documentElement.classList.contains('light'))
  const [layers, setLayers] = useState({
    rainfall: true,
    rivers: true,
    dem: false,
    boundaries: true,
  })
  const [currentTimeOffset, setCurrentTimeOffset] = useState(0)
  const containerRef = useRef(null)

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsLightMode(document.documentElement.classList.contains('light'))
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!propDistricts || propDistricts.length === 0) {
      let cancelled = false
      api.getDistricts()
        .then((data) => {
          if (!cancelled && Array.isArray(data) && data.length > 0) {
            setDistricts(data)
          }
        })
        .catch(() => {})
      return () => { cancelled = true }
    } else {
      setDistricts(propDistricts)
    }
  }, [propDistricts])

  useEffect(() => {
    if (propSelectedDistrict) {
      setActiveDistrict(propSelectedDistrict)
      setSelectedTarget({ lat: propSelectedDistrict.lat, lng: propSelectedDistrict.lng, zoom: 11 })
      setDrawerOpen(true)
    }
  }, [propSelectedDistrict])

  const handleToggleLayer = (key) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const handleSelectDistrict = (d) => {
    setActiveDistrict(d)
    setSelectedTarget({ lat: d.lat, lng: d.lng, zoom: 11 })
    setDrawerOpen(true)
    onSelectDistrict?.(d)
  }

  const handleSelectSearchLocation = (item) => {
    setSelectedTarget({ lat: item.lat, lng: item.lng, zoom: item.zoom || 11 })
    if (item.type === 'district') {
      const match = districts.find((d) => d.id === item.raw?.id || d.name === item.name)
      if (match) {
        setActiveDistrict(match)
        setDrawerOpen(true)
        onSelectDistrict?.(match)
      }
    }
  }

  const handleTimeChange = (offset) => {
    setCurrentTimeOffset(offset)
    onTimeChange?.(offset)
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

  // Compute time-progressed district values for scrubber projection
  const displayedDistricts = districts.map((d) => {
    if (currentTimeOffset === 0) return d
    const factor = 1 + (currentTimeOffset / 72) * (d.risk === 'extreme' ? 0.35 : d.risk === 'high' ? 0.2 : 0.05)
    const simulatedRain = Math.round(d.rainfall * Math.max(0.4, factor))
    const simulatedWater = Number((d.waterLevel * Math.max(0.6, factor)).toFixed(1))
    const simulatedProb = Math.min(99, Math.max(5, Math.round(d.floodProbability * factor)))
    let simRisk = d.risk
    if (simulatedProb >= 80) simRisk = 'extreme'
    else if (simulatedProb >= 60) simRisk = 'high'
    else if (simulatedProb >= 35) simRisk = 'moderate'
    else simRisk = 'safe'

    return {
      ...d,
      rainfall: simulatedRain,
      waterLevel: simulatedWater,
      floodProbability: simulatedProb,
      risk: simRisk,
    }
  })

  const tileUrl = isLightMode
    ? 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}'
    : 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'

  const labelUrl = isLightMode
    ? 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}'
    : 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}'

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden rounded-2xl border border-eco-border bg-eco-bg shadow-2xl flex flex-col ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none h-screen' : ''
      } ${className}`}
      style={{ height: isFullscreen ? '100vh' : height }}
    >
      {/* Top Floating Controls */}
      <div className="absolute left-4 top-4 z-[400] flex flex-wrap items-center gap-2">
        <MapSearch onSelectLocation={handleSelectSearchLocation} districts={districts} />
      </div>

      <div className="absolute right-16 top-4 z-[400]">
        <LayerControl layers={layers} onToggleLayer={handleToggleLayer} />
      </div>

      {/* Main Leaflet Map with Theme-Adaptive Vector Tiles */}
      <div className="relative flex-1 w-full h-full min-h-0">
        <LeafletMap
          center={ASSAM_CENTER}
          zoom={7}
          scrollWheelZoom
          style={{ height: '100%', width: '100%', background: isLightMode ? '#F8FAFC' : '#041E17' }}
        >
          <MapFlyTo target={selectedTarget} />
          <MapControlPanel
            isFullscreen={isFullscreen}
            onToggleFullscreen={toggleFullscreen}
            onResetView={() => setSelectedTarget({ lat: ASSAM_CENTER[0], lng: ASSAM_CENTER[1], zoom: 7 })}
          />

          <TileLayer
            key={tileUrl}
            attribution='&copy; <a href="https://www.esri.com/">Esri</a>, OpenStreetMap contributors'
            url={tileUrl}
          />
          <TileLayer
            key={labelUrl}
            attribution=""
            url={labelUrl}
            pane="shadowPane"
          />

          {/* DEM Topo Tile Layer when DEM layer active */}
          {layers.dem && (
            <TileLayer
              attribution='Map data: &copy; <a href="https://opentopomap.org">OpenTopoMap</a>'
              url="https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png"
              opacity={0.35}
            />
          )}

          {/* State Boundary Overlay */}
          {layers.boundaries && (
            <GeoJSON
              data={assamBoundariesData}
              style={{
                color: isLightMode ? '#0284C7' : '#06B6D4',
                weight: 1.8,
                dashArray: '5, 5',
                fillOpacity: 0.02,
                fillColor: '#06B6D4',
              }}
            />
          )}

          {/* Rivers Overlay */}
          {layers.rivers && (
            <GeoJSON
              data={assamRiversData}
              style={{
                color: '#0EA5E9',
                weight: 3,
                opacity: 0.85,
              }}
            />
          )}

          {/* Rainfall Heatmap Layer */}
          <RainfallLayer districts={displayedDistricts} visible={layers.rainfall} />

          {/* District Risk Markers */}
          {displayedDistricts.map((d) => {
            const meta = RISK_LEVELS[d.risk] || RISK_LEVELS.safe
            const isHovered = hoveredDistrict === d.id
            const isSelected = activeDistrict?.id === d.id
            const isExtreme = d.risk === 'extreme'

            return (
              <CircleMarker
                key={d.id}
                center={[d.lat, d.lng]}
                radius={isSelected ? 18 : isHovered ? 16 : isExtreme ? 13 : 9}
                pathOptions={{
                  color: isSelected ? (isLightMode ? '#0284C7' : '#06B6D4') : meta.color,
                  fillColor: meta.color,
                  fillOpacity: isSelected ? 0.95 : isExtreme ? 0.85 : 0.7,
                  weight: isSelected ? 3.5 : isExtreme ? 2.5 : 1.5,
                }}
                eventHandlers={{
                  mouseover: () => setHoveredDistrict(d.id),
                  mouseout: () => setHoveredDistrict(null),
                  click: () => handleSelectDistrict(d),
                }}
              >
                <Tooltip direction="top" opacity={1} className="!rounded-2xl !p-3.5 !shadow-2xl">
                  <div className="min-w-[190px] text-xs font-sans">
                    <div className="mb-2 flex items-center justify-between gap-2 border-b border-eco-border pb-1.5">
                      <p className="text-sm font-bold text-eco-text">{d.name}</p>
                      <span
                        className="rounded px-2 py-0.5 text-[10px] font-bold uppercase text-white shadow-sm"
                        style={{ backgroundColor: meta.color }}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <div className="space-y-1 font-mono text-[11px]">
                      <p className="flex justify-between">
                        <span className="text-eco-muted font-sans">Rainfall:</span>
                        <strong className="text-eco-primary font-bold">{d.rainfall} mm</strong>
                      </p>
                      <p className="flex justify-between">
                        <span className="text-eco-muted font-sans">Gauge Level:</span>
                        <strong className="text-eco-primary font-bold">{d.waterLevel} m</strong>
                      </p>
                      <p className="flex justify-between">
                        <span className="text-eco-muted font-sans">Flood Risk:</span>
                        <strong className={d.floodProbability >= 70 ? 'text-eco-coral font-bold' : 'text-eco-primary font-bold'}>
                          {d.floodProbability}%
                        </strong>
                      </p>
                    </div>
                  </div>
                </Tooltip>
              </CircleMarker>
            )
          })}

          {/* Selected Pulse Marker Effect */}
          {selectedTarget && (
            <CircleMarker
              center={[selectedTarget.lat, selectedTarget.lng]}
              radius={24}
              pathOptions={{
                color: isLightMode ? '#0284C7' : '#06B6D4',
                fillColor: isLightMode ? '#0284C7' : '#06B6D4',
                fillOpacity: 0.15,
                weight: 2,
                dashArray: '4, 4',
              }}
            />
          )}
        </LeafletMap>
      </div>

      {/* Map Legend */}
      <div className="absolute bottom-16 left-4 z-[400] flex flex-wrap items-center gap-3 rounded-xl border border-eco-border bg-eco-surface/90 px-3.5 py-1.5 text-xs font-medium backdrop-blur-md shadow-lg text-eco-text">
        <span className="text-eco-muted font-bold uppercase tracking-wider text-[9px]">Risk Tier:</span>
        {Object.entries(RISK_LEVELS).map(([key, meta]) => (
          <span key={key} className="flex items-center gap-1.5 text-[11px]">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: meta.color }} />
            {meta.label}
          </span>
        ))}
      </div>

      {/* Time Scrubber at Bottom */}
      {showTimeline && (
        <TimeScrubber onTimeChange={handleTimeChange} className="relative z-[401]" />
      )}

      {/* Quick-Peek District Drawer */}
      <DistrictDrawer
        district={activeDistrict}
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  )
}
