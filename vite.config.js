import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// Saat `npm run dev`, API SQLite ikut berjalan di dalam dev server Vite.
const sqliteApi = () => ({
  name: 'sqlite-api',
  async configureServer(server) {
    // ?t= supaya perubahan di server/api.js ikut terbaca saat Vite restart
    const { createApi } = await import(`${new URL('./server/api.js', import.meta.url).href}?t=${Date.now()}`)
    server.middlewares.use(createApi(fileURLToPath(new URL('./data/timeline.db', import.meta.url))))
  },
})

export default defineConfig({
  plugins: [react(), sqliteApi()],
  server: { host: '0.0.0.0', watch: { ignored: ['**/data/**'] } },
  preview: { host: '0.0.0.0' },
})
