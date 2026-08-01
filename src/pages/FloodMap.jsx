import { useState } from 'react'
import { Link } from 'react-router-dom'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import RiskBadge from '@/components/common/RiskBadge.jsx'
import SearchBar from '@/components/common/SearchBar.jsx'
import DropdownFilter from '@/components/common/DropdownFilter.jsx'
import AssamMap from '@/components/dashboard/AssamMap.jsx'
import { districts, RISK_LEVELS } from '@/data/dummyData.js'

export default function FloodMap() {
  const [query, setQuery] = useState('')
  const [riskFilter, setRiskFilter] = useState('')
  const [selected, setSelected] = useState(null)

  const filtered = districts.filter(
    (d) =>
      d.name.toLowerCase().includes(query.toLowerCase()) &&
      (riskFilter ? d.risk === riskFilter : true)
  )

  return (
    <div className="container py-6">
      <Breadcrumbs items={[{ label: 'Flood Map' }]} />
      <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-white">Interactive Flood Risk Map</h1>
          <p className="text-sm text-slate-500">Hover a district for a quick summary, click for full details.</p>
        </div>
        <div className="flex gap-2">
          <SearchBar value={query} onChange={setQuery} placeholder="Search district..." />
          <DropdownFilter
            label="All Risk Levels"
            value={riskFilter}
            onChange={setRiskFilter}
            options={Object.keys(RISK_LEVELS)}
          />
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <GlassCard className="xl:col-span-2 p-0 overflow-hidden">
          <div className="p-5">
            <AssamMap height={520} onSelect={setSelected} />
          </div>
        </GlassCard>

        <GlassCard delay={0.1} className="max-h-[560px] overflow-y-auto">
          <h3 className="mb-3 font-semibold text-slate-800 dark:text-white">
            Districts ({filtered.length})
          </h3>
          <div className="space-y-2">
            {filtered.map((d) => (
              <Link
                key={d.id}
                to={`/district/${d.id}`}
                className={`flex items-center justify-between rounded-xl border p-3 transition hover:border-primary/40 hover:bg-primary/5 ${
                  selected?.id === d.id ? 'border-primary/40 bg-primary/5' : 'border-slate-100 dark:border-slate-800'
                }`}
              >
                <div>
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{d.name}</p>
                  <p className="text-xs text-slate-400">{d.river} · {d.waterLevel} m</p>
                </div>
                <RiskBadge level={d.risk} size="sm" />
              </Link>
            ))}
            {filtered.length === 0 && (
              <p className="py-6 text-center text-sm text-slate-400">No districts match your filters.</p>
            )}
          </div>
        </GlassCard>
      </div>
    </div>
  )
}
