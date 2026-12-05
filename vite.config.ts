import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// In development and in `vite preview`, /api is forwarded to the membership backend (server/), so the
// frontend can call a relative URL without any manual configuration or CORS setup.
const api = { '/api': { target: process.env.VITE_DEV_API_TARGET ?? 'http://localhost:3001', changeOrigin: false } }

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy: api },
  preview: { proxy: api },
})
