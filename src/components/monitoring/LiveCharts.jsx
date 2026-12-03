import { useState } from 'react'
import Chart from 'react-apexcharts'
import 'apexcharts/dist/apexcharts.css'
import 'apexcharts/dist/apexcharts-legend.css'
import GlassCard from '@/components/common/GlassCard.jsx'
import {
  rainfallTrend, riverLevelTrend
} from '@/data/dummyData.js'

const SHARED_CHART_BASE = {
  toolbar: { show: false },
  injectStyleSheet: false,
}

export default function LiveCharts({ isDarkMode = false }) {
  const [timeRange, setTimeRange] = useState('7d')

  const baseTheme = isDarkMode ? 'dark' : 'light'
  const textColor = isDarkMode ? '#94A3B8' : '#64748B'
  const gridColor = isDarkMode ? '#1E293B' : '#F1F5F9'

  // 1. Rainfall Trend Options & Data
  const rainfallOptions = {
    chart: { ...SHARED_CHART_BASE, id: 'rainfall-chart', animations: { enabled: true, easing: 'easeinout', speed: 800 } },
    theme: { mode: baseTheme },
    colors: ['#2563EB'],
    stroke: { curve: 'smooth', width: 3 },
    fill: { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.45, opacityTo: 0.05, stops: [0, 90, 100] } },
    xaxis: { categories: rainfallTrend.map((d) => d.day), labels: { style: { colors: textColor } } },
    yaxis: { labels: { style: { colors: textColor } }, title: { text: 'mm', style: { color: textColor } } },
    grid: { borderColor: gridColor },
    dataLabels: { enabled: false },
    tooltip: { theme: baseTheme },
  }
  const rainfallSeries = [{ name: 'Rainfall (mm)', data: rainfallTrend.map((d) => d.rainfall) }]

  // 2. River Water Level Options & Data
  const riverOptions = {
    chart: { ...SHARED_CHART_BASE, id: 'river-chart' },
    theme: { mode: baseTheme },
    colors: ['#0EA5E9'],
    stroke: { curve: 'smooth', width: 3 },
    fill: { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.4, opacityTo: 0.05 } },
    xaxis: { categories: riverLevelTrend.map((d) => d.day), labels: { style: { colors: textColor } } },
    yaxis: { labels: { style: { colors: textColor } }, title: { text: 'Meters', style: { color: textColor } } },
    grid: { borderColor: gridColor },
    dataLabels: { enabled: false },
    tooltip: { theme: baseTheme },
  }
  const riverSeries = [{ name: 'Water Level (m)', data: riverLevelTrend.map((d) => d.level) }]

  // 3. Temperature Trend Options & Data
  const tempOptions = {
    chart: { ...SHARED_CHART_BASE, id: 'temp-chart' },
    theme: { mode: baseTheme },
    colors: ['#F97316'],
    stroke: { curve: 'smooth', width: 3 },
    xaxis: { categories: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], labels: { style: { colors: textColor } } },
    yaxis: { labels: { style: { colors: textColor } }, title: { text: '°C', style: { color: textColor } } },
    grid: { borderColor: gridColor },
    dataLabels: { enabled: false },
    tooltip: { theme: baseTheme },
  }
  const tempSeries = [{ name: 'Temp (°C)', data: [28, 29, 31, 27, 26, 28, 30] }]

  // 4. Humidity Trend Options & Data
  const humidityOptions = {
    chart: { ...SHARED_CHART_BASE, id: 'humidity-chart' },
    theme: { mode: baseTheme },
    colors: ['#3B82F6'],
    stroke: { curve: 'smooth', width: 3 },
    xaxis: { categories: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], labels: { style: { colors: textColor } } },
    yaxis: { labels: { style: { colors: textColor } }, title: { text: '%', style: { color: textColor } } },
    grid: { borderColor: gridColor },
    dataLabels: { enabled: false },
    tooltip: { theme: baseTheme },
  }
  const humiditySeries = [{ name: 'Humidity (%)', data: [78, 82, 85, 90, 88, 84, 80] }]

  // 5. Wind Speed Trend Options & Data
  const windOptions = {
    chart: { ...SHARED_CHART_BASE, id: 'wind-chart' },
    theme: { mode: baseTheme },
    colors: ['#6366F1'],
    stroke: { curve: 'smooth', width: 3 },
    xaxis: { categories: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], labels: { style: { colors: textColor } } },
    yaxis: { labels: { style: { colors: textColor } }, title: { text: 'km/h', style: { color: textColor } } },
    grid: { borderColor: gridColor },
    dataLabels: { enabled: false },
    tooltip: { theme: baseTheme },
  }
  const windSeries = [{ name: 'Wind (km/h)', data: [14, 18, 22, 35, 28, 20, 16] }]

  // 6. Flood Alerts Over Time Options & Data
  const alertsOptions = {
    chart: { ...SHARED_CHART_BASE, id: 'alerts-chart', type: 'bar' },
    theme: { mode: baseTheme },
    colors: ['#EF4444'],
    plotOptions: { bar: { borderRadius: 6, columnWidth: '45%' } },
    xaxis: { categories: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], labels: { style: { colors: textColor } } },
    yaxis: { labels: { style: { colors: textColor } } },
    grid: { borderColor: gridColor },
    dataLabels: { enabled: false },
    tooltip: { theme: baseTheme },
  }
  const alertsSeries = [{ name: 'Alerts Triggered', data: [2, 4, 7, 12, 9, 5, 3] }]

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-slate-800 dark:text-white text-lg">Live Analytics &amp; Trends</h3>

        <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {['24h', '7d', '30d'].map((r) => (
            <button
              key={r}
              onClick={() => setTimeRange(r)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold uppercase transition ${
                timeRange === r
                  ? 'bg-white text-primary shadow-xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <GlassCard className="p-4">
          <h4 className="mb-2 text-sm font-bold text-slate-800 dark:text-white">Rainfall Trend</h4>
          <Chart options={rainfallOptions} series={rainfallSeries} type="area" height={200} />
        </GlassCard>

        <GlassCard className="p-4">
          <h4 className="mb-2 text-sm font-bold text-slate-800 dark:text-white">Water Level Trend</h4>
          <Chart options={riverOptions} series={riverSeries} type="area" height={200} />
        </GlassCard>

        <GlassCard className="p-4">
          <h4 className="mb-2 text-sm font-bold text-slate-800 dark:text-white">Temperature Trend</h4>
          <Chart options={tempOptions} series={tempSeries} type="line" height={200} />
        </GlassCard>

        <GlassCard className="p-4">
          <h4 className="mb-2 text-sm font-bold text-slate-800 dark:text-white">Humidity Trend</h4>
          <Chart options={humidityOptions} series={humiditySeries} type="line" height={200} />
        </GlassCard>

        <GlassCard className="p-4">
          <h4 className="mb-2 text-sm font-bold text-slate-800 dark:text-white">Wind Speed Trend</h4>
          <Chart options={windOptions} series={windSeries} type="line" height={200} />
        </GlassCard>

        <GlassCard className="p-4">
          <h4 className="mb-2 text-sm font-bold text-slate-800 dark:text-white">Flood Alerts Over Time</h4>
          <Chart options={alertsOptions} series={alertsSeries} type="bar" height={200} />
        </GlassCard>
      </div>
    </div>
  )
}
