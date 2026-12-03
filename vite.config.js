import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

const BASE_CONNECT_ORIGINS = [
  "'self'",
  'https://api.open-meteo.com',
  'https://flood-api.open-meteo.com',
  'https://geocoding-api.open-meteo.com',
  'https://nominatim.openstreetmap.org',
]

const DEV_CONNECT_ORIGINS = [
  'http://localhost:8000',
  'http://127.0.0.1:8000',
  'ws://localhost:5173',
  'ws://127.0.0.1:5173',
]

export function buildCspPolicy({ mode = 'production', extraConnectSrc = '' } = {}) {
  const isDev = mode === 'development'
  const extraTokens = String(extraConnectSrc || '')
    .split(/[\s,]+/)
    .map((token) => token.trim())
    .filter(Boolean)

  if (!isDev && extraTokens.includes('*')) {
    throw new Error("Wildcard '*' is forbidden in VITE_CSP_CONNECT_SRC for production builds.")
  }

  const connectList = [
    ...BASE_CONNECT_ORIGINS,
    ...(isDev ? DEV_CONNECT_ORIGINS : []),
    ...extraTokens.filter((token) => token !== '*'),
  ]
  const dedupedConnect = Array.from(new Set(connectList))

  const scriptSrc = isDev
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
    : "script-src 'self'"

  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://*.basemaps.cartocdn.com https://*.tile.opentopomap.org https://server.arcgisonline.com https://unpkg.com",
    "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    `connect-src ${dedupedConnect.join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
}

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

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const extraConnectSrc = process.env.VITE_CSP_CONNECT_SRC ?? env.VITE_CSP_CONNECT_SRC ?? ''

  return {
    plugins: [react(), floodPredCspPlugin(mode, extraConnectSrc)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined
            if (
              id.includes('/react/') ||
              id.includes('\\react\\') ||
              id.includes('react-dom') ||
              id.includes('react-router') ||
              id.includes('@remix-run/router') ||
              id.includes('scheduler')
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
              return 'apexcharts'
            }
            if (id.includes('jspdf')) {
              return 'export-pdf'
            }
            if (id.includes('exceljs')) {
              return 'export-vendor'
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
