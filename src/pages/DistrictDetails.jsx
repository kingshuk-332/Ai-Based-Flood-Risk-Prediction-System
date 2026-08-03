import { useParams, useNavigate } from 'react-router-dom'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts'
import { Users, Waves, MapPin, Home, Hospital, Mountain } from 'lucide-react'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import RiskBadge from '@/components/common/RiskBadge.jsx'
import SearchBar from '@/components/common/SearchBar.jsx'
import { districts, historicalFloodEvents, shelters, hospitals, floodProbabilityTrend } from '@/data/dummyData.js'
import { useLanguage } from '@/context/LanguageContext.jsx'
import { useState } from 'react'

export default function DistrictDetails() {
  const { t } = useLanguage()
  const { id } = useParams()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const district = districts.find((d) => d.id === id) || districts[0]
  const events = historicalFloodEvents.filter((e) => e.district === district.name)

  const searchResults = query
    ? districts.filter((d) => d.name.toLowerCase().includes(query.toLowerCase()))
    : []

  return (
    <div className="container py-6">
      <Breadcrumbs items={[{ label: 'Flood Map', href: '/flood-map' }, { label: district.name }]} />

      <div className="relative mb-6 max-w-md">
        <SearchBar value={query} onChange={setQuery} placeholder="Search another district..." />
        {searchResults.length > 0 && (
          <div className="glass-card absolute z-10 mt-1 w-full bg-white/95 p-2 dark:bg-slate-900/95">
            {searchResults.map((d) => (
              <button
                key={d.id}
                onClick={() => { navigate(`/district/${d.id}`); setQuery('') }}
                className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {d.name}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-800 dark:text-white">
            <MapPin className="h-6 w-6 text-primary" /> {district.name}
          </h1>
          <p className="text-sm text-slate-500">Along the {district.river} river</p>
        </div>
        <RiskBadge level={district.risk} size="lg" />
      </div>

      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { icon: Users, label: 'Population', value: district.population.toLocaleString() },
          { icon: Waves, label: 'River', value: district.river },
          { icon: Mountain, label: 'Elevation', value: `${district.elevation} m` },
          { icon: Waves, label: 'Water Level', value: `${district.waterLevel} m` },
        ].map((s, i) => (
          <GlassCard key={i} delay={i * 0.05} className="text-center">
            <s.icon className="mx-auto mb-2 h-5 w-5 text-primary" />
            <p className="font-bold text-slate-800 dark:text-white">{s.value}</p>
            <p className="text-xs text-slate-500">{s.label}</p>
          </GlassCard>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <GlassCard className="lg:col-span-2">
          <h3 className="mb-4 font-semibold text-slate-800 dark:text-white">Flood Risk Graph</h3>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={floodProbabilityTrend}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EEF2F7" />
              <XAxis dataKey="day" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip />
              <Line type="monotone" dataKey="probability" stroke="#EF4444" strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>

          <h3 className="mb-3 mt-6 font-semibold text-slate-800 dark:text-white">{t('historicalFloodEvents')}</h3>
          {events.length > 0 ? (
            <div className="space-y-2">
              {events.map((e, i) => (
                <div key={i} className="flex items-center justify-between rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/50">
                  <span>{e.month} {e.year}</span>
                  <span>{e.affectedPopulation.toLocaleString()} affected</span>
                  <span className="font-semibold text-risk-extreme">₹{e.economicLoss} Cr loss</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-400">{t('noRecentFloodEvents')}</p>
          )}
        </GlassCard>

        <div className="space-y-4">
          <GlassCard delay={0.1}>
            <div className="mb-3 flex items-center gap-2">
              <Home className="h-4.5 w-4.5 text-primary" />
              <h3 className="font-semibold text-slate-800 dark:text-white">Flood Shelters</h3>
            </div>
            <div className="space-y-2">
              {shelters.map((s, i) => (
                <div key={i} className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/50">
                  <p className="font-medium">{s.name}</p>
                  <p className="text-xs text-slate-500">Capacity {s.capacity} · {s.distanceKm} km away</p>
                </div>
              ))}
            </div>
          </GlassCard>

          <GlassCard delay={0.15}>
            <div className="mb-3 flex items-center gap-2">
              <Hospital className="h-4.5 w-4.5 text-risk-extreme" />
              <h3 className="font-semibold text-slate-800 dark:text-white">Nearby Hospitals</h3>
            </div>
            <div className="space-y-2">
              {hospitals.map((h, i) => (
                <div key={i} className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/50">
                  <p className="font-medium">{h.name}</p>
                  <p className="text-xs text-slate-500">{h.distanceKm} km · {h.contact}</p>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  )
}
