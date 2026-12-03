// Shared, real export helpers used by Reports.jsx and Alerts.jsx.
// PDF generation uses jsPDF; Excel generation uses ExcelJS (exceljs).
// Both are dynamically imported on demand so initial page loads never download
// heavy PDF/Excel vendor libraries.

async function loadJsPdf() {
  try {
    const mod = await import('jspdf')
    return mod.default ?? mod
  } catch (err) {
    const wrapped = new Error('Unable to load PDF export module. Check your connection and retry.')
    wrapped.cause = err
    throw wrapped
  }
}

async function loadExcelJs() {
  try {
    const excelModule = await import('exceljs')
    return excelModule.default ?? excelModule
  } catch (err) {
    const wrapped = new Error('Unable to load Excel export module. Check your connection and retry.')
    wrapped.cause = err
    throw wrapped
  }
}

/** Download a simple text-based PDF report. `rows` is an array of [label, value] pairs. */
export async function downloadPdf({ title, subtitle, rows = [], filename = 'report.pdf' }) {
  const JsPDF = await loadJsPdf()
  const doc = new JsPDF()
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

/** Build a real .xlsx workbook buffer from an array of row objects using ExcelJS. */
export async function buildExcelBuffer({ sheetName = 'Sheet1', data = [] }) {
  const ExcelJS = await loadExcelJs()
  const workbook = new ExcelJS.Workbook()
  const worksheet = workbook.addWorksheet(sheetName)

  const headerSet = new Set()
  data.forEach((row) => {
    if (row && typeof row === 'object') {
      Object.keys(row).forEach((key) => headerSet.add(key))
    }
  })
  const headers = Array.from(headerSet)
  if (headers.length > 0) {
    worksheet.columns = headers.map((key) => ({ header: key, key }))
    data.forEach((row) => {
      worksheet.addRow(row)
    })
  }

  return workbook.xlsx.writeBuffer()
}

/** Download a real .xlsx workbook from an array of row objects. */
export async function downloadExcel({ sheetName = 'Sheet1', data = [], filename = 'report.xlsx' }) {
  const buffer = await buildExcelBuffer({ sheetName, data })
  const blob = new window.Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(objectUrl)
  return buffer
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
