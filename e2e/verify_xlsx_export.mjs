import assert from 'node:assert/strict'
import { Blob, Buffer } from 'node:buffer'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import ExcelJS from 'exceljs'
import { downloadExcel } from '../src/lib/export.js'

async function main() {
  const sampleRows = [
    {
      District: 'Kamrup Metropolitan',
      RiskLevel: 'high',
      FloodProbability: 78,
      Population: 1253938,
    },
    {
      District: 'Dhubri',
      RiskLevel: 'extreme',
      FloodProbability: 91,
      Population: 1949258,
    },
    {
      District: 'Dibrugarh',
      RiskLevel: 'moderate',
      FloodProbability: 42,
      Population: 1326335,
    },
    {
      District: 'Karbi Anglong',
      RiskLevel: 'safe',
      FloodProbability: 12,
      Population: 956313,
    },
  ]

  // Capture the Blob produced by downloadExcel() in a minimal browser-like shim
  let capturedBlob = null
  let capturedDownloadName = null
  let revokedUrl = null

  globalThis.window = { Blob }
  const origCreateObjectURL = globalThis.URL.createObjectURL
  const origRevokeObjectURL = globalThis.URL.revokeObjectURL
  globalThis.URL.createObjectURL = (blob) => {
    capturedBlob = blob
    return 'blob:floodpred-test-xlsx'
  }
  globalThis.URL.revokeObjectURL = (url) => {
    revokedUrl = url
  }
  globalThis.document = {
    body: {
      appendChild() {},
    },
    createElement(tag) {
      assert.equal(tag, 'a')
      return {
        href: '',
        download: '',
        click() {
          capturedDownloadName = this.download
        },
        remove() {},
      }
    },
  }

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'floodpred-r5-xlsx-'))
  const xlsxPath = path.join(tmpDir, 'flood-risk-districts.xlsx')

  try {
    await downloadExcel({
      sheetName: 'Districts',
      data: sampleRows,
      filename: 'flood-risk-districts.xlsx',
    })

    assert.ok(capturedBlob instanceof Blob, 'Expected downloadExcel to create a Blob')
    assert.equal(
      capturedBlob.type,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    )
    assert.equal(capturedDownloadName, 'flood-risk-districts.xlsx')
    assert.equal(revokedUrl, 'blob:floodpred-test-xlsx')

    const arrayBuf = await capturedBlob.arrayBuffer()
    const nodeBuf = Buffer.from(arrayBuf)
    assert.ok(
      nodeBuf.byteLength > 1000,
      `Expected non-empty .xlsx buffer, got ${nodeBuf.byteLength} bytes`
    )
    // Verify ZIP/OOXML magic header PK\x03\x04
    assert.equal(nodeBuf[0], 0x50)
    assert.equal(nodeBuf[1], 0x4b)

    await fs.writeFile(xlsxPath, nodeBuf)

    // Re-read workbook from disk with ExcelJS and assert sheet name, headers, and every cell
    const reader = new ExcelJS.Workbook()
    await reader.xlsx.readFile(xlsxPath)

    assert.equal(reader.worksheets.length, 1, 'Expected exactly 1 worksheet')
    const sheet = reader.worksheets[0]
    assert.equal(sheet.name, 'Districts', 'Expected worksheet name "Districts"')
    assert.equal(sheet.rowCount, sampleRows.length + 1, 'Expected header row + 4 data rows')

    const expectedHeaders = ['District', 'RiskLevel', 'FloodProbability', 'Population']
    const actualHeaders = expectedHeaders.map((_, idx) => sheet.getRow(1).getCell(idx + 1).value)
    assert.deepEqual(actualHeaders, expectedHeaders, 'Header row mismatch')

    sampleRows.forEach((expectedRow, rowIdx) => {
      const excelRow = sheet.getRow(rowIdx + 2)
      expectedHeaders.forEach((colName, colIdx) => {
        const actualVal = excelRow.getCell(colIdx + 1).value
        assert.equal(
          actualVal,
          expectedRow[colName],
          `Mismatch at row ${rowIdx + 2}, col ${colName}: got ${actualVal}, expected ${expectedRow[colName]}`
        )
      })
    })

    // Also verify empty dataset creates a valid 1-sheet workbook without throwing
    await downloadExcel({
      sheetName: 'EmptyReport',
      data: [],
      filename: 'empty.xlsx',
    })
    const emptyReader = new ExcelJS.Workbook()
    await emptyReader.xlsx.load(Buffer.from(await capturedBlob.arrayBuffer()))
    assert.equal(emptyReader.worksheets[0].name, 'EmptyReport')

    process.stdout.write(
      `PASS: verify_xlsx_export.mjs — verified "${sheet.name}" (${sampleRows.length} rows x ${expectedHeaders.length} cols, ${nodeBuf.byteLength} bytes) + empty-sheet edge case.\n`
    )
  } finally {
    globalThis.URL.createObjectURL = origCreateObjectURL
    globalThis.URL.revokeObjectURL = origRevokeObjectURL
    await fs.rm(tmpDir, { recursive: true, force: true })
  }
}

main().catch((err) => {
  process.stderr.write(`FAIL: verify_xlsx_export.mjs: ${err?.stack || err}\n`)
  process.exit(1)
})
