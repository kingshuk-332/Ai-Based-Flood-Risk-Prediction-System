import { useEffect, useState } from 'react'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import RiskBadge from '@/components/common/RiskBadge.jsx'
import SearchBar from '@/components/common/SearchBar.jsx'
import DropdownFilter from '@/components/common/DropdownFilter.jsx'
import MapContainer from '@/components/map/MapContainer.jsx'
import PageTransition from '@/components/common/PageTransition.jsx'
import LiveIndicator from '@/components/common/LiveIndicator.jsx'
import { districts as fallbackDistricts, RISK_LEVELS } from '@/data/dummyData.js'
import { useLanguage } from '@/context/LanguageContext.jsx'
import api from '@/services/api.js'

export default function FloodMap() {
  const { t } = useLanguage()
  const [query, setQuery] = useState('')
  const [riskFilter, setRiskFilter] = useState('')
  const [selected, setSelected] = useState(null)
  const [districts, setDistricts] = useState(fallbackDistricts)
  const [isLive, setIsLive] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    api
      .getDistricts()
      .then((data) => {
        if (!cancelled && Array.isArray(data) && data.length) {
          setDistricts(data)
          setIsLive(true)
        }
      })
      .catch(() => {
        if (!cancelled)
          setError('Live CWC Telemetry offline — displaying cached Assam basin model.')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const filtered = districts.filter(
    (d) =>
      d.name.toLowerCase().includes(query.toLowerCase()) &&
      (riskFilter ? d.risk === riskFilter : true)
  )

  return (
    <PageTransition className="container py-6 space-y-6">
      <Breadcrumbs items={[{ label: 'GIS Flood Studio' }]} />

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end border-b border-eco-border pb-4">
        <div>
          <span className="text-[10px] font-bold tracking-wider uppercase text-eco-primary font-mono">
            Spatial Hydrology
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-eco-text tracking-tight">
            {t('floodMapTitle') || 'Assam Geospatial Flood Studio'}
          </h1>
          <p className="text-xs sm:text-sm text-eco-muted mt-0.5">
            {t('floodMapSubtitle') || 'Interactive multi-layer catchment modeling and 72-hour risk projection.'}
          </p>
          <div className="mt-1.5 text-xs">
            {error ? (
              <span className="text-amber-400 font-mono">{error}</span>
            ) : isLive ? (
              <span className="text-emerald-400 font-mono text-xs flex items-center gap-2">
                <LiveIndicator color="green" />
                Telemetry Active — IMD Weather &amp; CWC Gauge Benchmark Network
              </span>
            ) : (
              <span className="text-eco-muted font-mono text-xs">Syncing live spatial telemetry…</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="w-48 sm:w-56">
            <SearchBar value={query} onChange={setQuery} placeholder="Filter districts..." />
          </div>
          <DropdownFilter
            label="All Risk Levels"
            value={riskFilter}
            onChange={setRiskFilter}
            options={Object.keys(RISK_LEVELS)}
          />
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-3 items-start">
        {/* Main Map Container with All Layer Controls & Scrubber */}
        <div className="xl:col-span-2">
          <MapContainer
            height="620px"
            districts={districts}
            selectedDistrict={selected}
            onSelectDistrict={setSelected}
            showTimeline={true}
          />
        </div>

        {/* District Monitor List Sidebar */}
        <GlassCard delay={0.1} className="h-[620px] flex flex-col p-4">
          <div className="flex items-center justify-between border-b border-eco-border pb-3 mb-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-eco-muted font-mono">Basin Feed</p>
              <h3 className="font-bold text-eco-text text-sm">
                Monitored Districts (<span className="font-mono tabular-nums">{filtered.length}</span>)
              </h3>
            </div>
            <span className="text-[10px] font-mono text-eco-muted">Click to Inspect</span>
          </div>

          <div className="space-y-2 flex-1 overflow-y-auto pr-1 sidebar-scroll">
            {filtered.map((d) => {
              const isSelected = selected?.id === d.id
              return (
                <button
                  key={d.id}
                  onClick={() => setSelected(d)}
                  className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition-all ${
                    isSelected
                      ? 'border-eco-primary bg-eco-primary/15 shadow-eco-glow'
                      : 'border-eco-border bg-eco-bg/60 hover:border-eco-primary/40 hover:bg-eco-surface-light'
                  }`}
                >
                  <div>
                    <p className="text-xs font-bold text-eco-text">{d.name}</p>
                    <p className="text-[11px] font-mono tabular-nums text-eco-muted mt-0.5">
                      {d.river} · <span className="text-eco-primary font-semibold">{d.waterLevel}m</span> · {d.rainfall}mm
                    </p>
                  </div>
                  <RiskBadge level={d.risk} size="sm" />
                </button>
              )
            })}

            {filtered.length === 0 && (
              <p className="py-16 text-center text-xs text-eco-muted font-mono">
                {t('noDistrictsMatchFilters') || 'No districts match filter criteria'}
              </p>
            )}
          </div>
        </GlassCard>
      </div>
    </PageTransition>
  )
}
