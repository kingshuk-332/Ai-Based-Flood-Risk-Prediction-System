import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ReferenceArea,
} from 'recharts'
import { CHART_THEME, WATER_THRESHOLDS } from '@/theme/ecoTheme.js'

function CustomThresholdTooltip({ active, payload, label, warningLevel, dangerLevel, unit }) {
  if (active && payload && payload.length) {
    const val = payload[0].value
    const isAboveDanger = dangerLevel && val >= dangerLevel
    const isAboveWarning = warningLevel && val >= warningLevel

    return (
      <div className="rounded-xl border border-eco-border bg-eco-surface/95 backdrop-blur-md p-2.5 shadow-xl text-xs text-eco-text">
        <p className="font-semibold text-eco-muted mb-1">{label}</p>
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: payload[0].color }} />
          <span className="font-mono font-bold text-sm text-eco-text">
            {val} {unit}
          </span>
        </div>
        {isAboveDanger ? (
          <p className="mt-1 font-mono text-[10px] font-bold text-eco-coral">
            ⚠️ +{(val - dangerLevel).toFixed(2)}m above Danger Mark
          </p>
        ) : isAboveWarning ? (
          <p className="mt-1 font-mono text-[10px] font-bold text-amber-400">
            ⚡ Warning Level Exceeded ({(val - warningLevel).toFixed(2)}m)
          </p>
        ) : (
          <p className="mt-1 text-[10px] text-emerald-400">● Flow Within Normal Bounds</p>
        )}
      </div>
    )
  }
  return null
}

export default function ThresholdChart({
  data = [
    { time: '00:00', level: 5.2 },
    { time: '04:00', level: 5.8 },
    { time: '08:00', level: 6.4 },
    { time: '12:00', level: 7.2 },
    { time: '16:00', level: 7.9 },
    { time: '20:00', level: 8.4 },
    { time: '24:00', level: 8.8 },
  ],
  dataKey = 'level',
  timeKey = 'time',
  warningLevel = WATER_THRESHOLDS.warning.value,
  dangerLevel = WATER_THRESHOLDS.danger.value,
  title = 'River Water Stage & Threshold Tracking',
  unit = 'm',
  height = 240,
  className = '',
}) {
  const maxVal = Math.max(...data.map((d) => d[dataKey] || 0), dangerLevel + 1)
  const minVal = Math.max(0, Math.min(...data.map((d) => d[dataKey] || 0), warningLevel - 2))

  return (
    <div className={`rounded-2xl border border-eco-border bg-eco-surface/80 backdrop-blur-md p-4 sm:p-5 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h4 className="text-sm font-bold text-eco-text">{title}</h4>
          <p className="text-xs text-eco-muted">Real-time CWC telemetric gauge vs statutory flood marks</p>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-mono">
          <span className="flex items-center gap-1.5 text-amber-400">
            <span className="h-2 w-3 border-b-2 border-dashed border-amber-400" />
            Warning ({warningLevel}m)
          </span>
          <span className="flex items-center gap-1.5 text-eco-coral">
            <span className="h-2 w-3 border-b-2 border-dashed border-eco-coral" />
            Danger ({dangerLevel}m)
          </span>
        </div>
      </div>

      <div style={{ height: `${height}px`, width: '100%' }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="ecoThresholdGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#06B6D4" stopOpacity={0.4} />
                <stop offset="100%" stopColor="#06B6D4" stopOpacity={0.0} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="3 3" stroke="#0B5A47" vertical={false} opacity={0.6} />

            <XAxis
              dataKey={timeKey}
              stroke={CHART_THEME.axisColor}
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: '#0B5A47' }}
            />

            <YAxis
              domain={[Math.floor(minVal), Math.ceil(maxVal)]}
              stroke={CHART_THEME.axisColor}
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: '#0B5A47' }}
              tickFormatter={(v) => `${v}m`}
            />

            {/* Shaded Red/Coral Critical Zone Above Danger Mark */}
            {dangerLevel && (
              <ReferenceArea
                y1={dangerLevel}
                y2={Math.ceil(maxVal) + 1}
                fill="#F97316"
                fillOpacity={0.08}
              />
            )}

            {/* Warning Level Horizontal Line */}
            {warningLevel && (
              <ReferenceLine
                y={warningLevel}
                stroke="#FACC15"
                strokeDasharray="4 4"
                strokeWidth={1.5}
                label={{
                  value: `Warning ${warningLevel}m`,
                  fill: '#FACC15',
                  fontSize: 10,
                  position: 'insideBottomRight',
                }}
              />
            )}

            {/* Danger Level Horizontal Line */}
            {dangerLevel && (
              <ReferenceLine
                y={dangerLevel}
                stroke="#F97316"
                strokeDasharray="4 4"
                strokeWidth={2}
                label={{
                  value: `Danger ${dangerLevel}m`,
                  fill: '#F97316',
                  fontSize: 10,
                  position: 'insideTopRight',
                }}
              />
            )}

            <Tooltip
              content={
                <CustomThresholdTooltip
                  warningLevel={warningLevel}
                  dangerLevel={dangerLevel}
                  unit={unit}
                />
              }
            />

            <Area
              type="monotone"
              dataKey={dataKey}
              stroke="#06B6D4"
              strokeWidth={2.5}
              fill="url(#ecoThresholdGrad)"
              activeDot={{ r: 5, fill: '#06B6D4', stroke: '#041E17', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
