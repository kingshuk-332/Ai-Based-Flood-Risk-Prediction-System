import { FileDown, FileSpreadsheet, Printer, Share2, FileText } from 'lucide-react'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import { districts, overviewStats } from '@/data/dummyData.js'
import { useToast } from '@/components/common/Toast.jsx'

const REPORTS = [
  { title: 'Weekly Flood Risk Summary', date: 'Jul 18 – Jul 24, 2026', size: '1.2 MB' },
  { title: 'District-wise Rainfall Report', date: 'July 2026', size: '850 KB' },
  { title: 'Monthly Historical Comparison', date: 'June 2026', size: '2.1 MB' },
  { title: 'Emergency Response Log', date: 'Jul 24, 2026', size: '640 KB' },
]

export default function Reports() {
  const toast = useToast()
  const notify = (msg) => toast?.showToast(msg, 'success')

  return (
    <div className="container py-6">
      <Breadcrumbs items={[{ label: 'Reports' }]} />
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800 dark:text-white">Reports</h1>
        <p className="text-sm text-slate-500">Generate and export flood risk reports for districts across Assam.</p>
      </div>

      <GlassCard className="mb-6">
        <h3 className="mb-4 font-semibold text-slate-800 dark:text-white">Generate a New Report</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button onClick={() => notify('PDF report downloaded')} className="btn-gradient">
            <FileDown className="h-4 w-4" /> Download PDF
          </button>
          <button onClick={() => notify('Excel report downloaded')} className="btn-outline">
            <FileSpreadsheet className="h-4 w-4" /> Download Excel
          </button>
          <button onClick={() => window.print()} className="btn-outline">
            <Printer className="h-4 w-4" /> Print Report
          </button>
          <button onClick={() => notify('Report link copied')} className="btn-outline">
            <Share2 className="h-4 w-4" /> Share Report
          </button>
        </div>
      </GlassCard>

      <GlassCard className="mb-6">
        <h3 className="mb-4 font-semibold text-slate-800 dark:text-white">Snapshot Summary</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Object.entries(overviewStats).map(([k, v]) => (
            <div key={k} className="rounded-xl bg-slate-50 p-4 text-center dark:bg-slate-800/50">
              <p className="text-xl font-bold text-slate-800 dark:text-white">{v}</p>
              <p className="text-xs capitalize text-slate-500">{k.replace(/([A-Z])/g, ' $1')}</p>
            </div>
          ))}
        </div>
      </GlassCard>

      <GlassCard>
        <h3 className="mb-4 font-semibold text-slate-800 dark:text-white">Recent Reports</h3>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {REPORTS.map((r, i) => (
            <div key={i} className="flex items-center justify-between py-3">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <FileText className="h-4.5 w-4.5" />
                </span>
                <div>
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{r.title}</p>
                  <p className="text-xs text-slate-400">{r.date} · {r.size}</p>
                </div>
              </div>
              <button onClick={() => notify(`${r.title} downloaded`)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-primary dark:hover:bg-slate-800">
                <FileDown className="h-4.5 w-4.5" />
              </button>
            </div>
          ))}
        </div>
      </GlassCard>

      <p className="mt-4 text-xs text-slate-400">
        Showing reports for {districts.length} monitored districts. Connect a Flask/FastAPI backend to generate live reports.
      </p>
    </div>
  )
}
