// Shared, real export helpers used by Reports.jsx and Alerts.jsx.
// PDF generation uses jsPDF; Excel generation uses SheetJS (xlsx).
// Both are dynamically imported on demand so initial page loads never download
// heavy PDF/Excel vendor libraries.

/** Download a simple text-based PDF report. `rows` is an array of [label, value] pairs. */
export async function downloadPdf({ title, subtitle, rows = [], filename = 'report.pdf' }) {
  const { default: jsPDF } = await import('jspdf')
  const doc = new jsPDF()
  const marginX = 14
  let y = 20

  doc.setFontSize(16)
  doc.text(title, marginX, y)
  y += 8

  if (subtitle) {
    doc.setFontSize(10)
    doc.setTextColor(120)
    doc.text(subtitle, marginX, y)
    doc.setTextColor(20)
    y += 10
  }

  doc.setFontSize(11)
  rows.forEach(([label, value]) => {
    if (y > 280) {
      doc.addPage()
      y = 20
    }
    doc.setFont(undefined, 'bold')
    doc.text(String(label), marginX, y)
    doc.setFont(undefined, 'normal')
    doc.text(String(value), marginX + 60, y)
    y += 7
  })

  doc.setFontSize(8)
  doc.setTextColor(150)
  doc.text(`Generated ${new Date().toLocaleString()} — AI Based Flood Risk Prediction System`, marginX, 290)

  doc.save(filename)
}

/** Download a real .xlsx workbook from an array of row objects. */
export async function downloadExcel({ sheetName = 'Sheet1', data = [], filename = 'report.xlsx' }) {
  const XLSX = await import('xlsx')
  const worksheet = XLSX.utils.json_to_sheet(data)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName)
  XLSX.writeFile(workbook, filename)
}

/** Share via the native Web Share API if available, else copy a summary to the clipboard. */
export async function shareOrCopy({ title, text, url = window.location.href }) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url })
      return 'shared'
    } catch {
      return 'cancelled'
    }
  }
  await navigator.clipboard.writeText(`${title}\n${text}\n${url}`)
  return 'copied'
}
