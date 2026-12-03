import { Buffer } from 'node:buffer'
import fs from 'node:fs'
import path from 'path'
import zlib from 'node:zlib'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { buildCspPolicy } from './scripts/csp-policy.mjs'

export { buildCspPolicy }

function floodPredCspPlugin(mode, extraConnectSrc) {
  return {
    name: 'floodpred-csp-html',
    transformIndexHtml(html) {
      const csp = buildCspPolicy({ mode, extraConnectSrc })
      const metaTag = `<meta http-equiv="Content-Security-Policy" content="${csp}" />`
      if (html.includes('<!-- CSP_META_INJECT -->')) {
        return html.replace('<!-- CSP_META_INJECT -->', metaTag)
      }
      return html.replace('<head>', `<head>\n    ${metaTag}`)
    },
  }
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function classifyChunk(fileName) {
  const base = path.posix.basename(fileName)
  if (base.endsWith('.css')) return { group: 'css', color: '#0ea5e9' }
  if (base.startsWith('vendor-exceljs-')) return { group: 'vendor-exceljs', color: '#dc2626' }
  if (base.startsWith('vendor-apexcharts-')) return { group: 'vendor-apexcharts', color: '#ea580c' }
  if (base.startsWith('recharts-')) return { group: 'recharts', color: '#d97706' }
  if (base.startsWith('export-pdf-') || base.startsWith('html2canvas') || base.startsWith('purify.es-') || base.startsWith('index.es-')) {
    return { group: 'export-pdf', color: '#9333ea' }
  }
  if (base.startsWith('leaflet-')) return { group: 'leaflet', color: '#16a34a' }
  if (base.startsWith('react-')) return { group: 'react', color: '#2563eb' }
  if (base.startsWith('index-')) return { group: 'entry', color: '#0d9488' }
  return { group: 'route-chunk', color: '#475569' }
}

function layoutTreemap(items, x, y, w, h) {
  if (items.length === 0 || w <= 0 || h <= 0) return []
  if (items.length === 1) {
    return [{ ...items[0], x, y, w, h }]
  }
  const total = items.reduce((sum, item) => sum + item.gzipBytes, 0)
  if (total <= 0) return []

  let acc = 0
  let splitIdx = 0
  for (let i = 0; i < items.length - 1; i += 1) {
    acc += items[i].gzipBytes
    splitIdx = i + 1
    if (acc >= total / 2) break
  }

  const ratio = acc / total
  const left = items.slice(0, splitIdx)
  const right = items.slice(splitIdx)

  if (w >= h) {
    const leftW = w * ratio
    return [
      ...layoutTreemap(left, x, y, leftW, h),
      ...layoutTreemap(right, x + leftW, y, w - leftW, h),
    ]
  }
  const topH = h * ratio
  return [
    ...layoutTreemap(left, x, y, w, topH),
    ...layoutTreemap(right, x, y + topH, w, h - topH),
  ]
}

function buildTreemapHtml(entries) {
  const sorted = [...entries].sort(
    (a, b) => b.gzipBytes - a.gzipBytes || a.label.localeCompare(b.label)
  )
  const totalRaw = sorted.reduce((sum, e) => sum + e.rawBytes, 0)
  const totalGzip = sorted.reduce((sum, e) => sum + e.gzipBytes, 0)
  const rects = layoutTreemap(sorted, 4, 4, 1272, 632)

  const svgTiles = rects
    .map((tile, idx) => {
      const pct = totalGzip > 0 ? ((tile.gzipBytes / totalGzip) * 100).toFixed(1) : '0.0'
      const rawKb = (tile.rawBytes / 1024).toFixed(2)
      const gzipKb = (tile.gzipBytes / 1024).toFixed(2)
      const padW = Math.max(1, tile.w - 2)
      const padH = Math.max(1, tile.h - 2)
      const showTitle = padW >= 68 && padH >= 24
      const showSize = padW >= 84 && padH >= 42
      const topMods = tile.topModules.length > 0 ? `\nTop modules:\n  ${tile.topModules.join('\n  ')}` : ''
      const tip = `${tile.label} (${tile.group})\nGzip: ${gzipKb} kB (${pct}%)\nRaw: ${rawKb} kB${topMods}`
      return [
        `    <g class="tile">`,
        `      <clipPath id="clip-${idx}"><rect x="${(tile.x + 3).toFixed(1)}" y="${(tile.y + 3).toFixed(1)}" width="${Math.max(0, padW - 6).toFixed(1)}" height="${Math.max(0, padH - 6).toFixed(1)}" /></clipPath>`,
        `      <rect x="${(tile.x + 1).toFixed(1)}" y="${(tile.y + 1).toFixed(1)}" width="${padW.toFixed(1)}" height="${padH.toFixed(1)}" rx="4" fill="${tile.color}" />`,
        `      <title>${escapeHtml(tip)}</title>`,
        showTitle
          ? `      <g clip-path="url(#clip-${idx})"><text x="${(tile.x + 8).toFixed(1)}" y="${(tile.y + 19).toFixed(1)}" class="tile-label">${escapeHtml(tile.label)}</text>${
              showSize
                ? `<text x="${(tile.x + 8).toFixed(1)}" y="${(tile.y + 35).toFixed(1)}" class="tile-sub">${gzipKb} kB gz (${pct}%)</text>`
                : ''
            }</g>`
          : '',
        `    </g>`,
      ]
        .filter(Boolean)
        .join('\n')
    })
    .join('\n')

  const tableRows = sorted
    .map((e) => {
      const pct = totalGzip > 0 ? ((e.gzipBytes / totalGzip) * 100).toFixed(2) : '0.00'
      return `        <tr><td><code>${escapeHtml(e.label)}</code></td><td>${escapeHtml(e.group)}</td><td class="num">${(e.rawBytes / 1024).toFixed(2)}</td><td class="num">${(e.gzipBytes / 1024).toFixed(2)}</td><td class="num">${pct}%</td></tr>`
    })
    .join('\n')

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>FloodPred Production Bundle Treemap (Gzip-Proportional)</title>
  <style>
    body { margin: 0; padding: 24px; font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #e2e8f0; }
    h1 { margin: 0 0 6px; font-size: 20px; }
    p.meta { margin: 0 0 16px; font-size: 13px; color: #94a3b8; }
    svg.treemap { width: 100%; max-width: 1280px; height: auto; background: #020617; border: 1px solid #1e293b; border-radius: 10px; display: block; }
    .tile rect { stroke: #0f172a; stroke-width: 1.5; transition: opacity 0.15s ease; }
    .tile:hover rect { opacity: 0.84; stroke: #f8fafc; }
    .tile-label { fill: #f8fafc; font-size: 12px; font-weight: 700; pointer-events: none; }
    .tile-sub { fill: #cbd5e1; font-size: 11px; font-family: ui-monospace, monospace; pointer-events: none; }
    table { width: 100%; max-width: 1280px; margin-top: 20px; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 7px 10px; border-bottom: 1px solid #1e293b; text-align: left; }
    th { color: #94a3b8; font-weight: 600; background: #020617; }
    td.num, th.num { text-align: right; font-family: ui-monospace, monospace; }
    code { color: #38bdf8; }
  </style>
</head>
<body>
  <h1>FloodPred Production Bundle Treemap</h1>
  <p class="meta">Chunks: ${sorted.length} | Total Raw: ${(totalRaw / 1024).toFixed(2)} kB | Total Gzip: ${(totalGzip / 1024).toFixed(2)} kB (hover any tile for module breakdown)</p>
  <svg class="treemap" viewBox="0 0 1280 640" role="img" aria-label="Production bundle gzip treemap">
${svgTiles}
  </svg>
  <table>
    <thead>
      <tr><th>Chunk (hash-normalized)</th><th>Group</th><th class="num">Raw (kB)</th><th class="num">Gzip (kB)</th><th class="num">Share (Gzip)</th></tr>
    </thead>
    <tbody>
${tableRows}
    </tbody>
  </table>
</body>
</html>
`
}

function floodPredBundleTreemapPlugin() {
  return {
    name: 'floodpred-bundle-treemap',
    generateBundle(outputOptions, bundle) {
      const entries = []
      for (const [fileName, item] of Object.entries(bundle)) {
        if (!fileName.endsWith('.js') && !fileName.endsWith('.css')) continue
        const rawSource = item.type === 'chunk' ? item.code : item.source
        const buf = Buffer.isBuffer(rawSource) ? rawSource : Buffer.from(String(rawSource), 'utf8')
        const rawBytes = buf.byteLength
        const gzipBytes = zlib.gzipSync(buf).byteLength
        const baseName = path.posix.basename(fileName)
        const normalizedLabel = baseName.replace(/-[A-Za-z0-9_-]{8}\.(js|css)$/, '.$1')
        const { group, color } = classifyChunk(fileName)

        const topModules =
          item.type === 'chunk' && item.modules
            ? Object.entries(item.modules)
                .map(([modId, modInfo]) => ({
                  id: modId.replace(/\\/g, '/').split('/node_modules/').pop().split('/src/').pop(),
                  len: modInfo.renderedLength || 0,
                }))
                .sort((a, b) => b.len - a.len)
                .slice(0, 5)
                .map((m) => `${m.id} (${(m.len / 1024).toFixed(1)} kB)`)
            : []

        entries.push({
          fileName,
          label: normalizedLabel,
          group,
          color,
          rawBytes,
          gzipBytes,
          topModules,
        })
      }

      const html = buildTreemapHtml(entries)
      this.emitFile({
        type: 'asset',
        fileName: 'treemap.html',
        source: html,
      })

      const repoTreemapPath = path.resolve(__dirname, 'docs', 'verification', 'bundle', 'treemap.html')
      if (process.env.UPDATE_BUNDLE_TREEMAP === '1' || !fs.existsSync(repoTreemapPath)) {
        fs.mkdirSync(path.dirname(repoTreemapPath), { recursive: true })
        fs.writeFileSync(repoTreemapPath, html, 'utf8')
      }
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const extraConnectSrc = process.env.VITE_CSP_CONNECT_SRC ?? env.VITE_CSP_CONNECT_SRC ?? ''

  return {
    plugins: [react(), floodPredCspPlugin(mode, extraConnectSrc), floodPredBundleTreemapPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('vite/preload-helper')) {
              return 'react'
            }
            if (!id.includes('node_modules')) return undefined
            if (
              id.includes('/react/') ||
              id.includes('\\react\\') ||
              id.includes('react-dom') ||
              id.includes('react-router') ||
              id.includes('@remix-run/router') ||
              id.includes('scheduler') ||
              id.includes('/clsx/') ||
              id.includes('\\clsx\\')
            ) {
              return 'react'
            }
            if (
              id.includes('leaflet') ||
              id.includes('react-leaflet') ||
              id.includes('@react-leaflet') ||
              id.includes('leaflet.markercluster') ||
              id.includes('leaflet-fullscreen')
            ) {
              return 'leaflet'
            }
            if (
              id.includes('recharts') ||
              id.includes('victory-vendor') ||
              id.includes('/d3-') ||
              id.includes('\\d3-')
            ) {
              return 'recharts'
            }
            if (id.includes('apexcharts') || id.includes('react-apexcharts')) {
              return 'vendor-apexcharts'
            }
            if (id.includes('jspdf')) {
              return 'export-pdf'
            }
            if (id.includes('exceljs')) {
              return 'vendor-exceljs'
            }
            return undefined
          },
        },
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:8000',
          changeOrigin: true,
        },
      },
    },
  }
})
