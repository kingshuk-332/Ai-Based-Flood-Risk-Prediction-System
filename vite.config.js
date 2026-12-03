import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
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
