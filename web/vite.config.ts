import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const server = process.env.PUNTERS_SERVER ?? 'http://localhost:4400'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 4401,
    host: true,
    proxy: {
      '/api': { target: server, changeOrigin: true },
      '/files': { target: server, changeOrigin: true },
      '/mcp': { target: server, changeOrigin: true },
    },
  },
  build: { outDir: 'dist', sourcemap: false, chunkSizeWarningLimit: 900 },
})
