import { useParams, useNavigate } from 'react-router-dom'
import { Users, Waves, MapPin, Home, Hospital, Mountain, Droplet, FileDown } from 'lucide-react'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import RiskBadge from '@/components/common/RiskBadge.jsx'
import SearchBar from '@/components/common/SearchBar.jsx'
import PageTransition from '@/components/common/PageTransition.jsx'
import DeltaBadge from '@/components/analytics/DeltaBadge.jsx'
import ThresholdChart from '@/components/analytics/ThresholdChart.jsx'
import RiskFactorWaterfall from '@/components/xai/RiskFactorWaterfall.jsx'
import ScenarioSimulator from '@/components/xai/ScenarioSimulator.jsx'
import { districts, historicalFloodEvents, shelters, hospitals } from '@/data/dummyData.js'
import { useLanguage } from '@/context/LanguageContext.jsx'
import { useToast } from '@/components/common/Toast.jsx'
import { useState } from 'react'

export default function DistrictDetails() {
  const { t } = useLanguage()
  const toast = useToast()
  const { id } = useParams()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const district = districts.find((d) => d.id === id) || districts[0]
  const events = historicalFloodEvents.filter((e) => e.district === district.name)

  const searchResults = query
    ? districts.filter((d) => d.name.toLowerCase().includes(query.toLowerCase()))
    : []

  const handleExportReport = async () => {
    try {
      const { default: jsPDF } = await import('jspdf')
      const doc = new jsPDF()
      doc.setFontSize(18)
      doc.text(`FloodPred — District Flood Dossier: ${district.name}`, 14, 22)
      doc.setFontSize(10)
      doc.text(`Timestamp: ${new Date().toLocaleString()}`, 14, 30)
      doc.line(14, 34, 196, 34)

      const lines = [
        `Basin: ${district.river} River`,
        `Overall Risk Level: ${district.risk.toUpperCase()}`,
        `Flood Inundation Probability: ${district.floodProbability}%`,
        `Current Precipitation: ${district.rainfall} mm`,
        `River Stage: ${district.waterLevel} meters`,
        `Terrain Elevation: ${district.elevation} meters MSL`,
        `Total Monitored Population: ${district.population?.toLocaleString()}`,
      ]
      lines.forEach((line, i) => doc.text(line, 14, 44 + i * 8))
      doc.save(`floodpred-${district.id}-dossier.pdf`)
    } catch {
      toast?.showToast('Unable to load PDF export module. Check your connection and retry.', 'error')
    }
  }

  // Threshold chart time series
  const stageTimeSeries = [
    { time: '-18h', level: Number((district.waterLevel - 1.2).toFixed(1)) },
    { time: '-12h', level: Number((district.waterLevel - 0.8).toFixed(1)) },
    { time: '-6h',  level: Number((district.waterLevel - 0.3).toFixed(1)) },
    { time: 'Now',  level: district.waterLevel },
    { time: '+6h',  level: Number((district.waterLevel + 0.4).toFixed(1)) },
    { time: '+12h', level: Number((district.waterLevel + 0.7).toFixed(1)) },
    { time: '+24h', level: Number((district.waterLevel + 0.9).toFixed(1)) },
  ]

  return (
    <PageTransition className="container py-6 space-y-6">
      <Breadcrumbs items={[{ label: 'Flood Map', href: '/flood-map' }, { label: district.name }]} />

      {/* Quick Switch District Search Bar */}
      <div className="relative max-w-md">
        <SearchBar value={query} onChange={setQuery} placeholder="Search another district..." />
        {searchResults.length > 0 && (
          <div className="absolute z-30 mt-1.5 w-full rounded-xl border border-eco-border bg-eco-surface/95 backdrop-blur-xl p-2 shadow-2xl">
            {searchResults.map((d) => (
              <button
                key={d.id}
                onClick={() => {
                  navigate(`/district/${d.id}`)
                  setQuery('')
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs text-eco-text hover:bg-eco-surface-light transition"
              >
                <span className="font-semibold">{d.name}</span>
                <span className="font-mono tabular-nums text-eco-muted">{d.river} · {d.waterLevel}m</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* District Header & Headline Info */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-eco-border pb-5">
        <div>
          <span className="text-[10px] font-bold tracking-wider uppercase text-eco-primary font-mono">
            District Catchment Profile
          </span>
          <h1 className="flex items-center gap-2.5 text-2xl sm:text-3xl font-extrabold text-eco-text tracking-tight mt-0.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-eco-primary/15 text-eco-primary border border-eco-primary/30 shadow-eco-glow">
              <MapPin className="h-5 w-5" />
            </span>
            <span>{district.name} District</span>
          </h1>
          <p className="text-xs text-eco-muted mt-1 font-mono tabular-nums">
            {district.river} River Basin · Elevation {district.elevation}m MSL · Coordinate [{district.lat}, {district.lng}]
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleExportReport}
            className="flex items-center gap-2 rounded-xl border border-eco-border bg-eco-surface px-4 py-2 text-xs font-semibold text-eco-text shadow-sm hover:bg-eco-surface-light hover:text-eco-primary transition"
          >
            <FileDown className="h-4 w-4" />
            <span>Export Dossier (PDF)</span>
          </button>
          <RiskBadge level={district.risk} size="lg" />
        </div>
      </div>

      {/* 4 Key Sensor Metric Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          {
            icon: Users,
            label: 'Population At Risk',
            value: district.population.toLocaleString(),
            delta: null,
            color: '#06B6D4',
          },
          {
            icon: Waves,
            label: 'River Water Stage',
            value: `${district.waterLevel} m`,
            delta: { value: 0.3, label: 'vs 6h' },
            color: '#0EA5E9',
          },
          {
            icon: Droplet,
            label: '24h Precipitation',
            value: `${district.rainfall} mm`,
            delta: { value: 14, label: 'vs 24h' },
            color: '#06B6D4',
          },
          {
            icon: Mountain,
            label: 'Topographic Elevation',
            value: `${district.elevation} m`,
            delta: null,
            color: '#10B981',
          },
        ].map((s, i) => (
          <GlassCard key={i} delay={i * 0.04} className="p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span
                className="flex h-8 w-8 items-center justify-center rounded-xl border"
                style={{
                  backgroundColor: `${s.color}15`,
                  borderColor: `${s.color}30`,
                  color: s.color,
                }}
              >
                <s.icon className="h-4 w-4" />
              </span>
              {s.delta && (
                <DeltaBadge delta={s.delta.value} label={s.delta.label} />
              )}
            </div>
            <div>
              <p className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-eco-text">{s.value}</p>
              <p className="text-[10px] font-bold tracking-wider uppercase text-eco-muted mt-1">{s.label}</p>
            </div>
          </GlassCard>
        ))}
      </div>

      {/* Main Hydrological Stage Threshold Chart */}
      <ThresholdChart
        data={stageTimeSeries}
        title={`${district.river} Water Stage Telemetry & Critical Warning Marks`}
        height={260}
      />

      {/* 2-Column Section: XAI Factor Breakdown & Scenario Simulator */}
      <div className="grid gap-6 lg:grid-cols-2">
        <RiskFactorWaterfall district={district} />
        <ScenarioSimulator
          baseline={{
            districtName: district.name,
            rainfall: district.rainfall,
            waterLevel: district.waterLevel,
            floodProbability: district.floodProbability,
            risk: district.risk,
          }}
        />
      </div>

      {/* Historical Floods & Emergency Shelters / Hospitals */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Historical Flood Inundation Log */}
        <GlassCard className="lg:col-span-2 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-eco-border pb-3">
            <h3 className="font-bold text-eco-text text-sm">
              {t('historicalFloodEvents') || 'Historical Inundation Dossier'}
            </h3>
            <span className="text-[10px] font-mono text-eco-muted">10-Year Assam Flood Archive</span>
          </div>

          {events.length > 0 ? (
            <div className="space-y-2.5">
              {events.map((e, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-xl border border-eco-border bg-eco-bg/60 p-3 text-xs"
                >
                  <div>
                    <span className="font-bold text-eco-text">{e.month} {e.year}</span>
                    <p className="text-[10px] text-eco-muted mt-0.5">Monsoon Inundation Phase</p>
                  </div>
                  <div className="text-right">
                    <span className="font-mono tabular-nums text-eco-text">{e.affectedPopulation.toLocaleString()} affected</span>
                    <p className="font-mono tabular-nums font-bold text-eco-coral mt-0.5">₹{e.economicLoss} Cr estimated loss</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-eco-border bg-eco-bg/40 p-6 text-center text-xs text-eco-muted">
              {t('noRecentFloodEvents') || 'No major historical breach recorded in current district record.'}
            </div>
          )}
        </GlassCard>

        {/* Emergency Relocation & Medical Stations */}
        <div className="space-y-4">
          <GlassCard delay={0.1} className="p-4 space-y-3">
            <div className="flex items-center gap-2 border-b border-eco-border pb-2.5">
              <Home className="h-4 w-4 text-eco-primary" />
              <h3 className="font-bold text-eco-text text-xs">Relief &amp; Flood Shelters</h3>
            </div>
            <div className="space-y-2">
              {shelters.map((s, i) => (
                <div key={i} className="rounded-xl border border-eco-border bg-eco-bg/60 p-2.5 text-xs">
                  <p className="font-semibold text-eco-text truncate">{s.name}</p>
                  <p className="text-[10px] font-mono tabular-nums text-eco-muted mt-0.5">
                    Capacity {s.capacity} · {s.distanceKm} km away
                  </p>
                </div>
              ))}
            </div>
          </GlassCard>

          <GlassCard delay={0.15} className="p-4 space-y-3">
            <div className="flex items-center gap-2 border-b border-eco-border pb-2.5">
              <Hospital className="h-4 w-4 text-eco-coral" />
              <h3 className="font-bold text-eco-text text-xs">Emergency Medical Centers</h3>
            </div>
            <div className="space-y-2">
              {hospitals.map((h, i) => (
                <div key={i} className="rounded-xl border border-eco-border bg-eco-bg/60 p-2.5 text-xs">
                  <p className="font-semibold text-eco-text truncate">{h.name}</p>
                  <p className="text-[10px] font-mono tabular-nums text-eco-muted mt-0.5">
                    {h.distanceKm} km · <span className="text-eco-primary">{h.contact}</span>
                  </p>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      </div>
    </PageTransition>
  )
}
