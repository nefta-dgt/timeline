// Tanggal disimpan sebagai string 'YYYY-MM-DD' dan dihitung sebagai nomor hari (UTC)
// supaya tidak bergeser karena zona waktu.
const MS_DAY = 86400000

export function toDay(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / MS_DAY)
}

export function fromDay(n) {
  return new Date(n * MS_DAY).toISOString().slice(0, 10)
}

export function todayDay() {
  const now = new Date()
  return Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / MS_DAY)
}

// 0 = Senin … 6 = Minggu
export function weekday(n) {
  return (new Date(n * MS_DAY).getUTCDay() + 6) % 7
}

export function dateParts(n) {
  const d = new Date(n * MS_DAY)
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() }
}

const fmtShort = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const fmtLong = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const fmtMonth = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const fmtWeekday = new Intl.DateTimeFormat('id-ID', { weekday: 'long', timeZone: 'UTC' })

export const formatShort = (n) => fmtShort.format(new Date(n * MS_DAY))
export const formatLong = (n) => fmtLong.format(new Date(n * MS_DAY))
export const formatMonth = (n) => fmtMonth.format(new Date(n * MS_DAY))
export const formatWeekday = (n) => fmtWeekday.format(new Date(n * MS_DAY))

export function duration(t) {
  return toDay(t.end) - toDay(t.start) + 1
}
