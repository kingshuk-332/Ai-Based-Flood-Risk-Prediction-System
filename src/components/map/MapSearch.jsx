import { useState, useRef, useEffect } from 'react'
import { Search, MapPin, Waves, X } from 'lucide-react'
import { districts as defaultDistricts } from '@/data/dummyData.js'
import { RIVER_STATIONS } from '@/services/riverApi.js'

export default function MapSearch({ onSelectLocation, districts = defaultDistricts, className = '' }) {
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const containerRef = useRef(null)

  // Merge searchable items: districts + river stations
  const searchItems = [
    ...districts.map((d) => ({
      id: `district-${d.id}`,
      name: d.name,
      subtitle: `${d.river} Basin · Elevation ${d.elevation}m`,
      lat: d.lat,
      lng: d.lng,
      zoom: 11,
      type: 'district',
      raw: d,
    })),
    ...RIVER_STATIONS.map((s) => ({
      id: `station-${s.id}`,
      name: s.name,
      subtitle: `Gauge Station · ${s.river}`,
      lat: s.lat,
      lng: s.lng,
      zoom: 12,
      type: 'gauge',
      raw: s,
    })),
  ]

  const filtered = query.trim()
    ? searchItems.filter(
        (item) =>
          item.name.toLowerCase().includes(query.toLowerCase()) ||
          item.subtitle.toLowerCase().includes(query.toLowerCase())
      )
    : []

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleSelect = (item) => {
    setQuery(item.name)
    setIsOpen(false)
    setSelectedIndex(-1)
    onSelectLocation?.(item)
  }

  const handleKeyDown = (e) => {
    if (!isOpen || filtered.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((prev) => (prev < filtered.length - 1 ? prev + 1 : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : filtered.length - 1))
    } else if (e.key === 'Enter' && selectedIndex >= 0) {
      e.preventDefault()
      handleSelect(filtered[selectedIndex])
    } else if (e.key === 'Escape') {
      setIsOpen(false)
    }
  }

  return (
    <div ref={containerRef} className={`relative w-72 sm:w-80 ${className}`}>
      <div className="relative flex items-center">
        <Search className="absolute left-3.5 h-4 w-4 text-eco-primary pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setIsOpen(true)
            setSelectedIndex(-1)
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Search district or gauge station…"
          className="w-full rounded-xl border border-eco-border bg-eco-surface/90 backdrop-blur-md py-2 pl-9 pr-8 text-xs text-eco-text placeholder-eco-muted shadow-lg transition-all focus:border-eco-primary focus:outline-none focus:ring-1 focus:ring-eco-primary"
        />
        {query && (
          <button
            onClick={() => {
              setQuery('')
              setIsOpen(false)
            }}
            className="absolute right-2.5 rounded-full p-0.5 text-eco-muted hover:text-eco-text"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {isOpen && filtered.length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-eco-border bg-eco-surface/95 backdrop-blur-xl shadow-2xl z-[600]">
          <div className="p-1 space-y-0.5">
            {filtered.map((item, idx) => (
              <button
                key={item.id}
                onClick={() => handleSelect(item)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs transition ${
                  idx === selectedIndex
                    ? 'bg-eco-primary/20 text-eco-text'
                    : 'text-eco-muted hover:bg-eco-surface-light hover:text-eco-text'
                }`}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-eco-bg text-eco-primary border border-eco-border">
                  {item.type === 'district' ? <MapPin className="h-3.5 w-3.5" /> : <Waves className="h-3.5 w-3.5" />}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-eco-text truncate">{item.name}</p>
                  <p className="text-[10px] text-eco-muted truncate">{item.subtitle}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
