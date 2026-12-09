import { toDay, fromDay, weekday, duration } from './date.js'

export const TEAM = [
  { id: 'adam', name: 'Adam', role: 'Developer', color: '#0F9488' },
  { id: 'cinta', name: 'Cinta', role: 'Maintenance', color: '#D9467A' },
  { id: 'veronica', name: 'Veronica', role: 'Project Manager', color: '#6B4FD8' },
]

export const memberById = (id) => TEAM.find((m) => m.id === id) ?? { id, name: id || 'Belum ditugaskan', role: '', color: '#8A8FA3' }

export const STATUS = {
  rencana: 'Belum mulai',
  berjalan: 'Berjalan',
  terlambat: 'Terlambat',
  selesai: 'Selesai',
}

// Tugas rutin: muncul setiap hari kerja (Senin–Jumat) di antara tanggal mulai dan selesai.
export function workdays(t) {
  const out = []
  for (let n = toDay(t.start), e = toDay(t.end); n <= e; n++) if (weekday(n) < 5) out.push(n)
  return out
}

// Progres tugas rutin = hari kerja yang sudah dicentang dibanding hari kerja yang sudah lewat (termasuk hari ini).
export function routineStats(t, today) {
  const done = new Set(t.done ?? [])
  const due = workdays(t).filter((n) => n <= today)
  const checked = due.filter((n) => done.has(fromDay(n))).length
  return { due: due.length, checked, pct: due.length ? Math.round((checked / due.length) * 100) : 0 }
}

export function progressOf(t, today) {
  return t.type === 'routine' ? routineStats(t, today).pct : t.progress
}

// Terlambat = lewat tenggat, atau progres tertinggal jauh dari yang seharusnya.
export function statusOf(t, today) {
  if (t.type === 'routine') {
    if (toDay(t.start) > today) return 'rencana'
    return toDay(t.end) < today ? 'selesai' : 'berjalan'
  }
  if (t.progress >= 100) return 'selesai'
  const s = toDay(t.start)
  const e = toDay(t.end)
  if (e < today) return 'terlambat'
  if (s > today) return 'rencana'
  const expected = ((today - s + 1) / (e - s + 1)) * 100
  return t.progress < expected - 30 ? 'terlambat' : 'berjalan'
}

export function weightedProgress(tasks, today) {
  const work = tasks.filter((t) => t.type !== 'milestone')
  const total = work.reduce((a, t) => a + duration(t), 0)
  if (!total) return 0
  return Math.round(work.reduce((a, t) => a + duration(t) * progressOf(t, today), 0) / total)
}

export function spanOf(tasks) {
  if (!tasks.length) return null
  let s = Infinity
  let e = -Infinity
  for (const t of tasks) {
    s = Math.min(s, toDay(t.start))
    e = Math.max(e, toDay(t.end))
  }
  return { start: s, end: e }
}

export const uid = () => Math.random().toString(36).slice(2, 10)
