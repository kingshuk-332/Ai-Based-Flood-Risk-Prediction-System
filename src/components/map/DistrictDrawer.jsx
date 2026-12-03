import { motion, AnimatePresence } from 'framer-motion'
import { X, MapPin, Droplets, Waves, TrendingUp, Mountain, Users, FileDown, ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ResponsiveContainer, AreaChart, Area } from 'recharts'
import { RISK_COLORS, CHART_THEME } from '@/theme/ecoTheme.js'
import { rainfallTrend, riverLevelTrend } from '@/data/dummyData.js'
import { useToast } from '@/components/common/Toast.jsx'

function MiniSparkline({ data, dataKey, color }) {
  return (
    <ResponsiveContainer width="100%" height={40}>
      <AreaChart data={data}>
        <defs>
          <linearGradient id={`spark-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.3} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <Area
          type="monotone"
          dataKey={dataKey}
          stroke={color}
          strokeWidth={1.5}
          fill={`url(#spark-${dataKey})`}
          dot={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export default function DistrictDrawer({ district, isOpen, onClose }) {
  const toast = useToast()
  if (!district) return null

  const risk = RISK_COLORS[district.risk] || RISK_COLORS.safe

  const handleExportPDF = async () => {
    try {
      const { default: jsPDF } = await import('jspdf')
      const doc = new jsPDF()
      doc.setFontSize(18)
      doc.text(`FloodPred — ${district.name} Risk Report`, 14, 22)
      doc.setFontSize(11)
      doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 32)
      doc.setLineWidth(0.5)
      doc.line(14, 36, 196, 36)

      doc.setFontSize(12)
      const y = 44
      const lines = [
        `District: ${district.name}`,
        `River: ${district.river}`,
        `Risk Level: ${risk.label}`,
        `Rainfall: ${district.rainfall} mm`,
        `Water Level: ${district.waterLevel} m`,
        `Elevation: ${district.elevation} m`,
        `Population: ${district.population?.toLocaleString()}`,
        `Flood Probability: ${district.floodProbability}%`,
      ]
      lines.forEach((line, i) => doc.text(line, 14, y + i * 8))
      doc.save(`floodpred-${district.id}-report.pdf`)
    } catch {
      toast?.showToast('Unable to load PDF export module. Check your connection and retry.', 'error')
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-[500] bg-black/40 backdrop-blur-sm"
          />

          {/* Drawer — Side sheet on desktop, bottom drawer on mobile */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="fixed right-0 top-0 z-[501] h-full w-full sm:w-96 eco-glass-drawer overflow-y-auto
                       max-sm:top-auto max-sm:bottom-0 max-sm:h-[75vh] max-sm:w-full max-sm:rounded-t-3xl"
          >
            {/* Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-eco-border bg-eco-surface/95 backdrop-blur-md p-4">
              <div className="flex items-center gap-2">
                <MapPin className="h-5 w-5 text-eco-primary" />
                <h2 className="text-lg font-bold text-eco-text">{district.name}</h2>
              </div>
              <div className="flex items-center gap-2">
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${risk.bg} ${risk.text} ${risk.border}`}>
                  {risk.label}
                </span>
                <button
                  onClick={onClose}
                  className="p-1.5 rounded-lg text-eco-muted hover:text-eco-text hover:bg-eco-surface-light transition"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="p-4 space-y-4">
              {/* Key Metrics */}
              <div className="grid grid-cols-2 gap-3">
                {[
                  { icon: Droplets, label: 'Rainfall', value: `${district.rainfall}`, unit: 'mm', color: CHART_THEME.cyan },
                  { icon: Waves, label: 'Water Level', value: `${district.waterLevel}`, unit: 'm', color: CHART_THEME.cyan },
                  { icon: TrendingUp, label: 'Flood Risk', value: `${district.floodProbability}`, unit: '%', color: district.floodProbability > 70 ? CHART_THEME.coral : CHART_THEME.cyan },
                  { icon: Mountain, label: 'Elevation', value: `${district.elevation}`, unit: 'm', color: CHART_THEME.emerald },
                ].map((m) => (
                  <div key={m.label} className="rounded-xl bg-eco-bg/50 border border-eco-border p-3">
                    <div className="flex items-center gap-1.5 mb-1">
                      <m.icon className="h-3.5 w-3.5" style={{ color: m.color }} />
                      <span className="text-[10px] uppercase tracking-wider text-eco-muted font-semibold">{m.label}</span>
                    </div>
                    <div className="flex items-baseline gap-1">
                      <span className="text-xl font-bold font-mono text-eco-text">{m.value}</span>
                      <span className="text-xs text-eco-muted">{m.unit}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Population & River */}
              <div className="flex items-center gap-4 rounded-xl bg-eco-bg/50 border border-eco-border p-3">
                <div className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-eco-primary" />
                  <span className="text-xs text-eco-muted">Pop:</span>
                  <span className="text-xs font-semibold text-eco-text">{district.population?.toLocaleString()}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Waves className="h-3.5 w-3.5 text-eco-primary" />
                  <span className="text-xs text-eco-muted">River:</span>
                  <span className="text-xs font-semibold text-eco-text">{district.river}</span>
                </div>
              </div>

              {/* Sparkline Charts */}
              <div className="space-y-3">
                <div className="rounded-xl bg-eco-bg/50 border border-eco-border p-3">
                  <p className="text-[10px] uppercase tracking-wider text-eco-muted font-semibold mb-1">7-Day Rainfall Trend</p>
                  <MiniSparkline data={rainfallTrend} dataKey="rainfall" color={CHART_THEME.cyan} />
                </div>
                <div className="rounded-xl bg-eco-bg/50 border border-eco-border p-3">
                  <p className="text-[10px] uppercase tracking-wider text-eco-muted font-semibold mb-1">7-Day River Level Trend</p>
                  <MiniSparkline data={riverLevelTrend} dataKey="level" color={CHART_THEME.emerald} />
                </div>
              </div>

              {/* View Full Details */}
              <Link
                to={`/district/${district.id}`}
                className="flex items-center justify-center gap-2 w-full rounded-xl bg-eco-primary/10 border border-eco-primary/30 py-2.5 text-sm font-semibold text-eco-primary hover:bg-eco-primary/20 transition"
              >
                <ExternalLink className="h-4 w-4" />
                View Full District Analysis
              </Link>
            </div>

            {/* Floating Export FAB */}
            <div className="sticky bottom-4 px-4">
              <button
                onClick={handleExportPDF}
                className="flex items-center justify-center gap-2 w-full rounded-xl py-3 text-sm font-bold text-white transition-all btn-gradient shadow-eco-glow"
              >
                <FileDown className="h-4 w-4" />
                Export PDF Report
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
