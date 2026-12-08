import { rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const demo = process.env.VITE_DEMO === '1'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // The demo's frame stills live in public/demo/; only the demo build (ADR-0008) ships them.
    !demo && (() => {
      let outDir = 'dist'
      return {
        name: 'drop-demo-frames',
        apply: 'build' as const,
        configResolved: (c: { root: string; build: { outDir: string } }) => { outDir = resolve(c.root, c.build.outDir) },
        closeBundle: () => rmSync(resolve(outDir, 'demo'), { recursive: true, force: true }),
      }
    })(),
  ],
  server: {
    port: 5173,
    strictPort: true,
    // Same origin in dev, like the self-host single origin (the API serves web/dist).
    proxy: { '/api': { target: 'http://localhost:8080' } },
  },
})
