import { Buffer } from 'node:buffer'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '..')

// Vite reports chunk sizes in decimal kB (1 kB = 1000 bytes). Using 1000 bytes/kB
// aligns reported numbers 1:1 with `vite build` output and is stricter than KiB (1024).
const BYTES_PER_KB = 1000
const ENTRY_MAX_GZIP_KB = 120
const NON_VENDOR_MAX_GZIP_KB = 150
const VENDOR_MAX_GROWTH_RATIO = 0.10

const VENDOR_PATTERNS = {
  'vendor-exceljs': /^vendor-exceljs-[A-Za-z0-9_-]+\.js$/,
  'vendor-apexcharts': /^vendor-apexcharts-[A-Za-z0-9_-]+\.js$/,
  recharts: /^recharts-[A-Za-z0-9_-]+\.js$/,
  'export-pdf': /^export-pdf-[A-Za-z0-9_-]+\.js$/,
  leaflet: /^leaflet-[A-Za-z0-9_-]+\.js$/,
  react: /^react-[A-Za-z0-9_-]+\.js$/,
}

const ENTRY_PATTERN = /^index-[A-Za-z0-9_-]+\.js$/
const FORBIDDEN_PRELOAD_TOKENS = ['vendor-exceljs', 'vendor-apexcharts']

function formatKb(bytes) {
  return `${(bytes / BYTES_PER_KB).toFixed(2)} kB`
}

function measureFile(filePath) {
  const rawBuf = fs.readFileSync(filePath)
  const gzipBuf = zlib.gzipSync(rawBuf)
  return {
    rawBytes: rawBuf.byteLength,
    gzipBytes: gzipBuf.byteLength,
  }
}

function parseModulePreloadHrefs(indexHtml) {
  const linkTags = indexHtml.match(/<link\b[^>]*>/gi) || []
  const hrefs = []
  for (const tag of linkTags) {
    if (!/\brel\s*=\s*["']modulepreload["']/i.test(tag)) {
      continue
    }
    const hrefMatch = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i)
    if (hrefMatch) {
      hrefs.push(hrefMatch[1])
    }
  }
  return hrefs
}

function parseArgs(argv) {
  let distDir = path.join(REPO_ROOT, 'dist')
  let baselinePath = path.join(REPO_ROOT, 'bundle-baseline.json')
  let updateBaseline = false

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--dist' && argv[i + 1]) {
      distDir = path.resolve(argv[i + 1])
      i += 1
    } else if (arg === '--baseline' && argv[i + 1]) {
      baselinePath = path.resolve(argv[i + 1])
      i += 1
    } else if (arg === '--update-baseline') {
      updateBaseline = true
    }
  }

  return { distDir, baselinePath, updateBaseline }
}

function collectBuildMetrics(distDir) {
  const indexHtmlPath = path.join(distDir, 'index.html')
  const assetsDir = path.join(distDir, 'assets')

  if (!fs.existsSync(indexHtmlPath) || !fs.existsSync(assetsDir)) {
    throw new Error(
      `Missing production build artifacts under ${distDir}. Run "npx vite build" before "npm run check:size".`
    )
  }

  const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8')
  const preloadHrefs = parseModulePreloadHrefs(indexHtml)

  const jsFiles = fs
    .readdirSync(assetsDir)
    .filter((f) => f.endsWith('.js'))
    .sort()

  let entryChunk = null
  const vendorChunks = {}
  const nonVendorChunks = []

  for (const fileName of jsFiles) {
    const fullPath = path.join(assetsDir, fileName)
    const sizes = measureFile(fullPath)

    if (ENTRY_PATTERN.test(fileName)) {
      entryChunk = { fileName, ...sizes }
      continue
    }

    let matchedVendor = null
    for (const [vendorKey, regex] of Object.entries(VENDOR_PATTERNS)) {
      if (regex.test(fileName)) {
        matchedVendor = vendorKey
        break
      }
    }

    if (matchedVendor) {
      vendorChunks[matchedVendor] = { fileName, ...sizes }
    } else {
      nonVendorChunks.push({ fileName, ...sizes })
    }
  }

  return {
    preloadHrefs,
    entryChunk,
    vendorChunks,
    nonVendorChunks,
  }
}

function writeBaseline(baselinePath, metrics) {
  if (!metrics.entryChunk) {
    throw new Error('Cannot write baseline: entry chunk index-*.js not found in dist/assets.')
  }
  const vendorRecord = {}
  for (const key of Object.keys(VENDOR_PATTERNS)) {
    const chunk = metrics.vendorChunks[key]
    if (!chunk) {
      throw new Error(`Cannot write baseline: expected vendor chunk "${key}" not found in dist/assets.`)
    }
    vendorRecord[key] = {
      rawBytes: chunk.rawBytes,
      gzipBytes: chunk.gzipBytes,
    }
  }

  const payload = {
    budgets: {
      entryMaxGzipBytes: ENTRY_MAX_GZIP_KB * BYTES_PER_KB,
      nonVendorMaxGzipBytes: NON_VENDOR_MAX_GZIP_KB * BYTES_PER_KB,
      vendorMaxGzipGrowthRatio: VENDOR_MAX_GROWTH_RATIO,
      forbiddenModulePreloads: FORBIDDEN_PRELOAD_TOKENS,
    },
    entry: {
      rawBytes: metrics.entryChunk.rawBytes,
      gzipBytes: metrics.entryChunk.gzipBytes,
    },
    vendorChunks: vendorRecord,
  }

  fs.writeFileSync(baselinePath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
  process.stdout.write(`[check:size] Updated ${path.relative(REPO_ROOT, baselinePath)}\n`)
}

function main() {
  const { distDir, baselinePath, updateBaseline } = parseArgs(process.argv.slice(2))
  const metrics = collectBuildMetrics(distDir)

  if (updateBaseline) {
    writeBaseline(baselinePath, metrics)
    return
  }

  if (!fs.existsSync(baselinePath)) {
    process.stderr.write(`FAIL [check:size]: Missing baseline file at ${baselinePath}\n`)
    process.exit(1)
  }

  const rawBaseline = Buffer.from(fs.readFileSync(baselinePath)).toString('utf8').replace(/^\uFEFF/, '')
  const baseline = JSON.parse(rawBaseline)

  const failures = []
  const entryCeilingBytes = ENTRY_MAX_GZIP_KB * BYTES_PER_KB
  const nonVendorCeilingBytes = NON_VENDOR_MAX_GZIP_KB * BYTES_PER_KB

  // 1. Entry JS check (gzip <= 120 kB)
  if (!metrics.entryChunk) {
    failures.push('Entry chunk matching index-*.js was not found in dist/assets.')
  } else if (metrics.entryChunk.gzipBytes > entryCeilingBytes) {
    failures.push(
      `Entry JS ${metrics.entryChunk.fileName} gzip is ${formatKb(metrics.entryChunk.gzipBytes)} (${metrics.entryChunk.gzipBytes} B), exceeding ceiling ${ENTRY_MAX_GZIP_KB} kB (${entryCeilingBytes} B).`
    )
  }

  // 2. Non-vendor single chunk check (gzip <= 150 kB)
  for (const chunk of metrics.nonVendorChunks) {
    if (chunk.gzipBytes > nonVendorCeilingBytes) {
      failures.push(
        `Non-vendor chunk ${chunk.fileName} gzip is ${formatKb(chunk.gzipBytes)} (${chunk.gzipBytes} B), exceeding ceiling ${NON_VENDOR_MAX_GZIP_KB} kB (${nonVendorCeilingBytes} B).`
      )
    }
  }

  // 3. Lazy vendor chunk regression check (<= +10% gzip vs bundle-baseline.json)
  for (const vendorKey of Object.keys(VENDOR_PATTERNS)) {
    const current = metrics.vendorChunks[vendorKey]
    const base = baseline.vendorChunks?.[vendorKey]
    if (!current) {
      failures.push(`Expected lazy vendor chunk "${vendorKey}" was not found in dist/assets.`)
      continue
    }
    if (!base || typeof base.gzipBytes !== 'number' || base.gzipBytes <= 0) {
      failures.push(`Baseline missing valid gzipBytes entry for vendor chunk "${vendorKey}".`)
      continue
    }
    const maxAllowedBytes = Math.floor(base.gzipBytes * (1 + VENDOR_MAX_GROWTH_RATIO))
    if (current.gzipBytes > maxAllowedBytes) {
      const pct = (((current.gzipBytes - base.gzipBytes) / base.gzipBytes) * 100).toFixed(2)
      failures.push(
        `Vendor chunk "${vendorKey}" (${current.fileName}) grew +${pct}% gzip (${formatKb(base.gzipBytes)} -> ${formatKb(current.gzipBytes)}), exceeding +${(VENDOR_MAX_GROWTH_RATIO * 100).toFixed(0)}% ceiling (${formatKb(maxAllowedBytes)}).`
      )
    }
  }

  // 4. Modulepreload guard on dist/index.html
  for (const href of metrics.preloadHrefs) {
    for (const forbidden of FORBIDDEN_PRELOAD_TOKENS) {
      if (href.includes(forbidden)) {
        failures.push(
          `dist/index.html contains forbidden <link rel="modulepreload" href="${href}"> referencing lazy chunk "${forbidden}".`
        )
      }
    }
  }

  // Print concise report
  process.stdout.write('[check:size] Bundle Size & Lazy-Chunk Budget Report\n')
  if (metrics.entryChunk) {
    process.stdout.write(
      `  Entry (${metrics.entryChunk.fileName}): raw ${formatKb(metrics.entryChunk.rawBytes)} | gzip ${formatKb(metrics.entryChunk.gzipBytes)} (limit <= ${ENTRY_MAX_GZIP_KB}.00 kB)\n`
    )
  }
  const largestNonVendor = [...metrics.nonVendorChunks].sort((a, b) => b.gzipBytes - a.gzipBytes)[0]
  if (largestNonVendor) {
    process.stdout.write(
      `  Largest non-vendor (${largestNonVendor.fileName}): gzip ${formatKb(largestNonVendor.gzipBytes)} across ${metrics.nonVendorChunks.length} chunks (limit <= ${NON_VENDOR_MAX_GZIP_KB}.00 kB)\n`
    )
  }
  for (const vendorKey of Object.keys(VENDOR_PATTERNS)) {
    const current = metrics.vendorChunks[vendorKey]
    const base = baseline.vendorChunks?.[vendorKey]
    if (current && base?.gzipBytes) {
      const deltaPct = (((current.gzipBytes - base.gzipBytes) / base.gzipBytes) * 100).toFixed(2)
      const sign = Number(deltaPct) >= 0 ? '+' : ''
      process.stdout.write(
        `  Vendor [${vendorKey}] (${current.fileName}): raw ${formatKb(current.rawBytes)} | gzip ${formatKb(current.gzipBytes)} (${sign}${deltaPct}% vs baseline ${formatKb(base.gzipBytes)}, max +10%)\n`
      )
    }
  }
  process.stdout.write(
    `  dist/index.html modulepreload links (${metrics.preloadHrefs.length}): ${metrics.preloadHrefs.join(', ') || '(none)'}\n`
  )

  if (failures.length > 0) {
    process.stderr.write(`FAIL [check:size]: ${failures.length} budget violation(s):\n`)
    for (const msg of failures) {
      process.stderr.write(`  - ${msg}\n`)
    }
    process.exit(1)
  }

  process.stdout.write('PASS [check:size]: All bundle size and modulepreload budgets satisfied.\n')
}

main()
