import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// API target can be overridden for testing: $env:SEENIT_API="http://localhost:5100"
const apiTarget = process.env.SEENIT_API || 'http://localhost:5000'

export default defineConfig({
  // GitHub Pages serves the site from /<repository>/; the workflow sets VITE_BASE
  base: process.env.VITE_BASE || '/',
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': apiTarget,
    },
  },
})
