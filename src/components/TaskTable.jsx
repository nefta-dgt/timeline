import { useMemo, useState } from 'react'
import { memberById, statusOf, progressOf, STATUS } from '../lib/model.js'
import { toDay, formatShort, duration } from '../lib/date.js'

const COLUMNS = [
  { key: 'name', label: 'Tugas' },
  { key: 'assignee', label: 'Orang' },
  { key: 'phase', label: 'Fase' },
  { key: 'start', label: 'Mulai' },
  { key: 'end', label: 'Selesai' },
  { key: 'duration', label: 'Durasi' },
  { key: 'progress', label: 'Progres' },
  { key: 'status', label: 'Status' },
]

const STATUS_ORDER = { terlambat: 0, berjalan: 1, rencana: 2, selesai: 3 }

export default function TaskTable({ tasks, today, onSelect }) {
  const [sort, setSort] = useState({ key: 'start', dir: 1 })

  const rows = useMemo(() => {
    const value = (t, k) => {
      if (k === 'start' || k === 'end') return toDay(t[k])
      if (k === 'duration') return duration(t)
      if (k === 'status') return STATUS_ORDER[statusOf(t, today)]
      if (k === 'assignee') return memberById(t.assignee).name
      if (k === 'progress') return progressOf(t, today)
      return t[k]
    }
    return [...tasks].sort((a, b) => {
      const va = value(a, sort.key)
      const vb = value(b, sort.key)
      return (va > vb ? 1 : va < vb ? -1 : 0) * sort.dir
    })
  }, [tasks, sort, today])

  if (!tasks.length) return null

  return (
    <div className="table-wrap">
      <table className="task-table">
        <thead>
          <tr>
            {COLUMNS.map((c) => (
              <th key={c.key} aria-sort={sort.key === c.key ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
                <button onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key ? -s.dir : 1 }))}>
                  {c.label}
                  <span className="sort-ind" aria-hidden="true">{sort.key === c.key ? (sort.dir > 0 ? '▲' : '▼') : ''}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => {
            const m = memberById(t.assignee)
            const st = statusOf(t, today)
            return (
              <tr key={t.id} onClick={() => onSelect(t.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onSelect(t.id)}>
                <td className="td-name">
                  {t.type === 'milestone' && <span className="ms-glyph" style={{ '--c': m.color }} aria-label="Milestone" />}
                  {t.name}
                </td>
                <td>
                  <span className="person-inline">
                    <span className="avatar sm" style={{ background: m.color }}>{m.name[0]}</span>
                    {m.name}
                  </span>
                </td>
                <td className="muted">{t.phase}</td>
                <td className="num">{formatShort(toDay(t.start))}</td>
                <td className="num">{formatShort(toDay(t.end))}</td>
                <td className="num">{t.type === 'routine' ? 'Harian' : `${duration(t)} hari`}</td>
                <td>
                  <span className="mini-progress">
                    <span className="mini-bar"><span style={{ width: `${progressOf(t, today)}%`, background: m.color }} /></span>
                    <span className="num">{progressOf(t, today)}%</span>
                  </span>
                </td>
                <td><span className={`pill pill-${st}`}>{STATUS[st]}</span></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
