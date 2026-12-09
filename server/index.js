// Server produksi: melayani hasil build (dist/) dan API SQLite di satu port.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, extname, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApi } from './api.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const dist = join(root, 'dist')
const api = createApi(process.env.DB_FILE ?? join(root, 'data', 'timeline.db'))
const port = Number(process.env.PORT ?? 3000)

if (!existsSync(join(dist, 'index.html'))) {
  console.error('Folder dist belum ada. Jalankan "npm run build" dulu, atau langsung "npm start" (otomatis build).')
  process.exit(1)
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon',
}

createServer(async (req, res) => {
  await api(req, res, async () => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '')
    let file = join(dist, path)
    if (!file.startsWith(dist)) file = join(dist, 'index.html')
    try {
      const body = await readFile(file)
      res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream')
      res.end(body)
    } catch {
      try {
        res.setHeader('Content-Type', TYPES['.html'])
        res.end(await readFile(join(dist, 'index.html')))
      } catch {
        res.statusCode = 500
        res.end('Hasil build tidak ditemukan. Jalankan npm run build.')
      }
    }
  })
}).listen(port, '0.0.0.0', () => console.log(`Nefta Digital timeline berjalan di http://0.0.0.0:${port}`))
