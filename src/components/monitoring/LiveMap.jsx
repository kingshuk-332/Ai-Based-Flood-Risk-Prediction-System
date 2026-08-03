import { useState, useEffect, useRef } from 'react'
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Tooltip,
  LayersControl,
  GeoJSON,
  useMap,
} from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import LocationSearch from './LocationSearch.jsx'
import RainfallLayer, { getRainfallColor } from './RainfallLayer.jsx'
import assamRiversData from '@/data/assamRivers.json'
import assamBoundariesData from '@/data/assamBoundaries.json'
import { RISK_LEVELS, districts as defaultDistricts } from '@/data/dummyData.js'
import { Maximize2, Compass, Ruler, RefreshCw, Eye } from 'lucide-react'

const ASSAM_CENTER = [26.2006, 92.9376]

// Helper component to center map on selected location
function MapFlyTo({ target }) {
  const map = useMap()
  useEffect(() => {
    if (target) {
      map.flyTo([target.lat, target.lng], target.zoom || 11, { duration: 1.2 })
    }
  }, [target, map])
  return null
}

// Map Controls component (Scale, Compass, Fullscreen toggle, Measure distance toggle)
function MapControlPanel({ onToggleFullscreen, isFullscreen, onToggleMeasure, isMeasuring }) {
  const map = useMap()

  const handleResetView = () => {
    map.flyTo(ASSAM_CENTER, 7, { duration: 1 })
  }

  return (
    <div className="absolute right-4 top-4 z-[400] flex flex-col gap-2">
      <button
        onClick={handleResetView}
        title="Reset Map View"
        className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/90 shadow-md backdrop-blur-md transition hover:bg-white dark:bg-slate-900/90 dark:hover:bg-slate-800"
      >
        <Compass className="h-4.5 w-4.5 text-slate-700 dark:text-slate-200" />
      </button>

      <button
        onClick={onToggleFullscreen}
        title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
        className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/90 shadow-md backdrop-blur-md transition hover:bg-white dark:bg-slate-900/90 dark:hover:bg-slate-800"
      >
        <Maximize2 className="h-4.5 w-4.5 text-slate-700 dark:text-slate-200" />
      </button>

      <button
        onClick={onToggleMeasure}
        title={isMeasuring ? 'Disable Distance Measurement' : 'Measure Distance'}
        className={`flex h-9 w-9 items-center justify-center rounded-xl shadow-md backdrop-blur-md transition ${
          isMeasuring
            ? 'bg-primary text-white'
            : 'bg-white/90 text-slate-700 hover:bg-white dark:bg-slate-900/90 dark:text-slate-200 dark:hover:bg-slate-800'
        }`}
      >
        <Ruler className="h-4.5 w-4.5" />
      </button>
    </div>
  )
}

export default function LiveMap({ height = '600px', districts = defaultDistricts, onSelectDistrict }) {
  const [selectedTarget, setSelectedTarget] = useState(null)
  const [showRainfallLayer, setShowRainfallLayer] = useState(true)
  const [showRivers, setShowRivers] = useState(true)
  const [showBoundaries, setShowBoundaries] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isMeasuring, setIsMeasuring] = useState(false)
  const [measurePoints, setMeasurePoints] = useState([])
  const [hoveredDistrict, setHoveredDistrict] = useState(null)
  const containerRef = useRef(null)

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
      className={`relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-xl transition-all dark:border-slate-800 ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none h-screen' : ''
      }`}
      style={{ height: isFullscreen ? '100vh' : height }}
    >
      {/* Top Bar Overlay */}
      <div className="absolute left-4 top-4 z-[400] flex flex-wrap items-center gap-2">
        <LocationSearch onSelectLocation={handleSelectSearchLocation} />

        <div className="flex items-center gap-1.5 rounded-xl bg-white/90 px-3 py-2 text-xs font-medium shadow-md backdrop-blur-md dark:bg-slate-900/90 dark:text-slate-200">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showRainfallLayer}
              onChange={(e) => setShowRainfallLayer(e.target.checked)}
              className="rounded text-primary accent-primary"
            />
            <span>Rainfall Layer</span>
          </label>
        </div>
      </div>

      <MapContainer
        center={ASSAM_CENTER}
        zoom={7}
        scrollWheelZoom
        style={{ height: '100%', width: '100%' }}
      >
        <MapFlyTo target={selectedTarget} />
        <MapControlPanel
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
          isMeasuring={isMeasuring}
          onToggleMeasure={() => setIsMeasuring(!isMeasuring)}
        />

        <LayersControl position="bottomright">
          <LayersControl.BaseLayer checked name="OpenStreetMap (Street)">
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
          </LayersControl.BaseLayer>

          <LayersControl.BaseLayer name="Esri (Satellite)">
            <TileLayer
              attribution="Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            />
          </LayersControl.BaseLayer>

          <LayersControl.BaseLayer name="OpenTopoMap (Terrain)">
            <TileLayer
              attribution='Map data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, <a href="http://viewfinderpanoramas.org">SRTM</a> | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</a>)'
              url="https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png"
            />
          </LayersControl.BaseLayer>

          <LayersControl.BaseLayer name="CartoDB (Dark)">
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
              url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
            />
          </LayersControl.BaseLayer>
        </LayersControl>

        {/* State Boundary Overlay */}
        {showBoundaries && (
          <GeoJSON
            data={assamBoundariesData}
            style={{
              color: '#3B82F6',
              weight: 2,
              dashArray: '6, 6',
              fillOpacity: 0.03,
            }}
          />
        )}

        {/* Rivers Overlay */}
        {showRivers && (
          <GeoJSON
            data={assamRiversData}
            style={{
              color: '#0EA5E9',
              weight: 3.5,
              opacity: 0.8,
            }}
          />
        )}

        {/* Live Rainfall Overlay */}
        <RainfallLayer districts={districts} visible={showRainfallLayer} />

        {/* District Markers with Pulse & Clustering */}
        {districts.map((d) => {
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
                fillOpacity: isExtreme ? 0.85 : 0.6,
                weight: isExtreme ? 3 : 2,
              }}
              eventHandlers={{
                mouseover: () => setHoveredDistrict(d.id),
                mouseout: () => setHoveredDistrict(null),
                click: () => {
                  setSelectedTarget({ lat: d.lat, lng: d.lng, zoom: 10 })
                  if (onSelectDistrict) onSelectDistrict(d)
                },
              }}
            >
              <Tooltip direction="top" opacity={1} className="!rounded-xl !border-0 !p-3 !shadow-xl">
                <div className="min-w-[180px] text-xs">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-slate-800">{d.name}</p>
                    <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white" style={{ backgroundColor: meta.color }}>
                      {meta.label}
                    </span>
                  </div>
                  <div className="space-y-0.5 text-slate-600">
                    <p>Rainfall: <strong>{d.rainfall} mm</strong></p>
                    <p>River Water Level: <strong>{d.waterLevel} m</strong></p>
                    <p>Population: <strong>{d.population?.toLocaleString()}</strong></p>
                    <p>Elevation: <strong>{d.elevation} m</strong></p>
                  </div>
                </div>
              </Tooltip>
            </CircleMarker>
          )
        })}
      </MapContainer>

      {/* Map Legend */}
      <div className="glass-card absolute bottom-4 left-4 z-[400] flex flex-wrap items-center gap-3 bg-white/95 px-4 py-2 text-xs font-medium shadow-lg dark:bg-slate-900/95 dark:text-slate-200">
        <span className="text-slate-400 font-semibold uppercase tracking-wider text-[10px]">Risk Levels:</span>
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
