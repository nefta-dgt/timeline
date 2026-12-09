# Timeline Proyek · Nefta Digital

Aplikasi timeline (Gantt) untuk tim Nefta Digital: Adam, Cinta, dan Veronica.
React + Vite, data disimpan di SQLite (`data/timeline.db`) memakai modul bawaan `node:sqlite` (Node 22.13+).

## Menjalankan

```bash
npm install
npm run dev
```

`npm run dev` menjalankan frontend dan API sekaligus di http://localhost:5173.

Produksi:

```bash
npm run build
npm start
```

Server produksi berjalan di http://localhost:3000 (ubah dengan `PORT`, lokasi database dengan `DB_FILE`).

## Struktur

- `server/api.js` – skema SQLite dan endpoint `/api/*`
- `server/index.js` – server produksi (dist + API)
- `src/lib/model.js` – anggota tim (`TEAM`), status, perhitungan progres

## Backup

Salin file `data/timeline.db`, atau pakai menu Data → Ekspor ke JSON.
