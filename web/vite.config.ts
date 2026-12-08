import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    // Same origin in dev, like the Vercel rewrite in production (ADR-0007).
    proxy: { '/api': { target: 'http://localhost:8080' } },
  },
})
