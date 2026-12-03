import { FileDown, FileSpreadsheet, Printer, Share2, FileText } from 'lucide-react'
import Breadcrumbs from '@/components/common/Breadcrumbs.jsx'
import GlassCard from '@/components/common/GlassCard.jsx'
import PageTransition from '@/components/common/PageTransition.jsx'
import { districts, overviewStats } from '@/data/dummyData.js'
import { useToast } from '@/components/common/Toast.jsx'
import { downloadPdf, downloadExcel, shareOrCopy } from '@/lib/export.js'
import { useLanguage } from '@/context/LanguageContext.jsx'

const REPORTS = [
  { title: 'Weekly Flood Risk Summary', date: 'Aug 14 – Aug 21, 2026', size: '1.2 MB' },
  { title: 'District-wise Rainfall Report', date: 'August 2026', size: '850 KB' },
  { title: 'Monthly Historical Comparison', date: 'July 2026', size: '2.1 MB' },
  { title: 'Emergency Response & Evacuation Log', date: 'Aug 21, 2026', size: '640 KB' },
]

export default function Reports() {
  const toast = useToast()
  const { t } = useLanguage()
  const notify = (msg, type = 'success') => toast?.showToast(msg, type)

  const handlePdf = async (label = 'Flood Risk Summary Report') => {
    try {
      await downloadPdf({
        title: label,
        subtitle: `Assam — ${districts.length} districts monitored`,
        rows: Object.entries(overviewStats).map(([k, v]) => [k.replace(/([A-Z])/g, ' $1'), v]),
        filename: `${label.toLowerCase().replace(/\s+/g, '-')}.pdf`,
      })
      notify(`${label}.pdf downloaded`)
    } catch (err) {
      notify(err?.message || 'Failed to download PDF report. Please retry.', 'error')
    }
  }

  const handleExcel = async () => {
    try {
      await downloadExcel({
        sheetName: 'Districts',
        data: districts.map((d) => ({
          District: d.name,
          RiskLevel: d.risk,
          FloodProbability: d.floodProbability,
          Population: d.population,
        })),
        filename: 'flood-risk-districts.xlsx',
      })
      notify('flood-risk-districts.xlsx downloaded')
    } catch (err) {
      notify(err?.message || 'Failed to export Excel spreadsheet. Please retry.', 'error')
    }
  }

  const handleShare = async () => {
    try {
      const result = await shareOrCopy({
        title: 'FloodPred — Flood Risk Report',
        text: `Flood risk snapshot for ${districts.length} districts across Assam.`,
      })
      if (result === 'shared') notify('Report shared')
      if (result === 'copied') notify('Report link copied to clipboard')
    } catch {
      notify('Unable to share or copy report summary.', 'error')
    }
  }

  return (
    <PageTransition className="container py-6 space-y-6">
      <Breadcrumbs items={[{ label: 'Reports & Exports' }]} />
      <div className="border-b border-eco-border pb-4">
        <span className="text-[10px] font-bold tracking-wider uppercase text-eco-primary font-mono">
          Documentation &amp; Analytics
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-eco-text tracking-tight">
          {t('reportsTitle') || 'Hydrological Reports & Exports'}
        </h1>
        <p className="text-xs sm:text-sm text-eco-muted mt-0.5">
          {t('reportsSubtitle') || 'Generate formal situation summaries, spatial GIS spreadsheets and emergency dossiers.'}
        </p>
      </div>

      <GlassCard className="p-5 space-y-4">
        <h3 className="font-bold text-eco-text text-sm">Generate Situation Reports</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button onClick={() => handlePdf()} className="btn-gradient flex items-center justify-center gap-2 shadow-eco-glow">
            <FileDown className="h-4 w-4" /> Download PDF
          </button>
          <button onClick={handleExcel} className="btn-outline flex items-center justify-center gap-2">
            <FileSpreadsheet className="h-4 w-4" /> Export XLSX
          </button>
          <button onClick={() => window.print()} className="btn-outline flex items-center justify-center gap-2">
            <Printer className="h-4 w-4" /> Print Dossier
          </button>
          <button onClick={handleShare} className="btn-outline flex items-center justify-center gap-2">
            <Share2 className="h-4 w-4" /> Share Summary
          </button>
        </div>
      </GlassCard>

      <GlassCard className="p-5 space-y-4">
        <h3 className="font-bold text-eco-text text-sm">State-Wide Snapshot Summary</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Object.entries(overviewStats).map(([k, v]) => (
            <div key={k} className="rounded-xl border border-eco-border bg-eco-bg/60 p-4 text-center">
              <p className="text-2xl font-bold font-mono tabular-nums text-eco-text">{v}</p>
              <p className="text-[10px] font-bold tracking-wider uppercase text-eco-muted mt-1">{k.replace(/([A-Z])/g, ' $1')}</p>
            </div>
          ))}
        </div>
      </GlassCard>

      <GlassCard className="p-5 space-y-3">
        <h3 className="font-bold text-eco-text text-sm border-b border-eco-border pb-3">Archived Situational Bulletins</h3>
        <div className="divide-y divide-eco-border">
          {REPORTS.map((r) => (
            <div key={r.title} className="flex items-center justify-between py-3">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-eco-primary/15 text-eco-primary border border-eco-primary/30">
                  <FileText className="h-4.5 w-4.5" />
                </span>
                <div>
                  <p className="text-xs font-bold text-eco-text">{r.title}</p>
                  <p className="text-[10px] font-mono tabular-nums text-eco-muted">{r.date} · {r.size}</p>
                </div>
              </div>
              <button
                onClick={() => handlePdf(r.title)}
                className="rounded-lg p-2 text-eco-muted hover:bg-eco-surface-light hover:text-eco-primary transition"
                title="Download PDF"
              >
                <FileDown className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </GlassCard>
    </PageTransition>
  )
}
