import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// dev: UI on :5173, /api proxied to FastAPI (server.py, port 8001)
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://127.0.0.1:8001' },
  },
})
