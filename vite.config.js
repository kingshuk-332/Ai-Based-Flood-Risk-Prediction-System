import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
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
})
