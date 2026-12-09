import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { toDay, fromDay, weekday, dateParts, formatMonth, formatShort, duration } from '../lib/date.js'
import { memberById, statusOf, weightedProgress, spanOf, workdays, routineStats } from '../lib/model.js'

const DAY_WIDTH = { hari: 38, minggu: 18, bulan: 6 }
const ROW_H = 44

export default function Gantt({ groups, zoom, today, selectedId, onSelect, onChange, onToggleDay }) {
  const dw = DAY_WIDTH[zoom]
  const LABEL_W = useLabelWidth()
  const scrollRef = useRef(null)
  const [collapsed, setCollapsed] = useState({})
  const [drag, setDrag] = useState(null)

  const allTasks = useMemo(() => groups.flatMap((g) => g.tasks), [groups])

  // Rentang tampilan: dari Senin sebelum tugas pertama sampai beberapa minggu setelah tugas terakhir.
  const range = useMemo(() => {
    const span = spanOf(allTasks) ?? { start: today, end: today + 30 }
    let start = Math.min(span.start, today) - 7
    start -= weekday(start)
    const end = Math.max(span.end, today) + 21
    return { start, end, days: end - start + 1 }
  }, [allTasks, today])

  const width = range.days * dw
  const x = (day) => (day - range.start) * dw

  const months = useMemo(() => {
    const out = []
    for (let n = range.start; n <= range.end; n++) {
      const p = dateParts(n)
      const key = `${p.y}-${p.m}`
      if (!out.length || out[out.length - 1].key !== key) out.push({ key, start: n, days: 0 })
      out[out.length - 1].days++
    }
    return out
  }, [range])

  const ticks = useMemo(() => {
    const out = []
    const step = zoom === 'hari' ? 1 : 7
    for (let n = range.start; n <= range.end; n += step) out.push(n)
    return out
  }, [range, zoom])

  // Gulir ke "hari ini" saat pertama tampil dan saat zoom berubah.
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    el.scrollLeft = Math.max(0, x(today) - (el.clientWidth - LABEL_W) * 0.45)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, range.start])

  // Seret bar untuk menggeser jadwal, tarik ujung kanan untuk mengubah durasi.
  useEffect(() => {
    if (!drag) return
    const move = (e) => {
      const delta = Math.round((e.clientX - drag.startX) / dw)
      if (delta !== drag.delta) setDrag((d) => ({ ...d, delta }))
    }
    const up = () => {
      const { task, mode, delta } = drag
      if (delta === 0) onSelect(task.id)
      else onChange(task.id, shifted(task, mode, delta))
      setDrag(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [drag, dw, onChange, onSelect])

  const view = (t) => (drag && drag.task.id === t.id ? { ...t, ...shifted(t, drag.mode, drag.delta) } : t)

  const gridBg = useMemo(() => {
    const week = 7 * dw
    const layers = [
      `linear-gradient(to right, var(--grid-strong) 1px, transparent 1px) 0 0 / ${week}px 100%`,
    ]
    if (zoom === 'hari') layers.push(`linear-gradient(to right, var(--grid) 1px, transparent 1px) 0 0 / ${dw}px 100%`)
    if (zoom !== 'bulan')
      layers.push(
        `linear-gradient(to right, transparent ${5 * dw}px, var(--weekend) ${5 * dw}px) 0 0 / ${week}px 100%`,
      )
    return layers.join(', ')
  }, [dw, zoom])

  return (
    <div className="gantt" ref={scrollRef} style={{ '--label-w': `${LABEL_W}px`, '--row-h': `${ROW_H}px` }}>
      <div className="gantt-inner" style={{ width: LABEL_W + width }}>
        <div className="g-head">
          <div className="g-head-label">
            <span>Tugas</span>
            <span className="muted">{allTasks.length} item</span>
          </div>
          <div className="g-head-scale" style={{ width }}>
            <div className="g-months">
              {months.map((m) => (
                <div key={m.key} className="g-month" style={{ left: x(m.start), width: m.days * dw }}>
                  <span>{m.days * dw > 70 ? formatMonth(m.start) : ''}</span>
                </div>
              ))}
            </div>
            <div className="g-ticks">
              {ticks.map((n) => (
                <div
                  key={n}
                  className={`g-tick${n === today ? ' is-today' : ''}${zoom === 'hari' && weekday(n) >= 5 ? ' is-weekend' : ''}`}
                  style={{ left: x(n), width: (zoom === 'hari' ? 1 : 7) * dw }}
                >
                  {zoom === 'hari' ? dateParts(n).d : zoom === 'minggu' ? formatShort(n) : dateParts(n).d}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="g-body">
          <div className="g-today" style={{ left: LABEL_W + x(today) + dw / 2 }}>
            <span className="g-today-flag">Hari ini</span>
          </div>

          {groups.map((g) => {
            const isClosed = collapsed[g.key]
            const span = spanOf(g.tasks)
            const pct = weightedProgress(g.tasks, today)
            return (
              <section key={g.key} className="g-group">
                <div className="g-row g-row-group">
                  <button
                    className="g-label g-group-label"
                    onClick={() => setCollapsed((c) => ({ ...c, [g.key]: !c[g.key] }))}
                    aria-expanded={!isClosed}
                  >
                    <svg className={`chev${isClosed ? '' : ' open'}`} viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {g.color && <span className="avatar sm" style={{ background: g.color }}>{g.label[0]}</span>}
                    <span className="g-group-name">{g.label}</span>
                    <span className="g-group-meta">{pct}%</span>
                  </button>
                  <div className="g-track" style={{ width, background: gridBg }}>
                    {span && (
                      <div className="g-summary" style={{ left: x(span.start), width: (span.end - span.start + 1) * dw }}>
                        <div className="g-summary-fill" style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </div>
                </div>

                {!isClosed &&
                  g.tasks.map((raw) => {
                    const t = view(raw)
                    const member = memberById(t.assignee)
                    const status = statusOf(t, today)
                    const s = toDay(t.start)
                    const len = duration(t)
                    const isSel = selectedId === t.id
                    if (t.type === 'routine') {
                      const done = new Set(t.done ?? [])
                      const todayIso = fromDay(today)
                      const isWorkday = weekday(today) < 5 && s <= today && toDay(t.end) >= today
                      const stats = routineStats(t, today)
                      return (
                        <div key={t.id} className={`g-row${isSel ? ' is-selected' : ''}`}>
                          <div className="g-label g-task-label">
                            <button className="g-label-open" onClick={() => onSelect(t.id)}>
                              <span className="avatar" style={{ background: member.color }} title={member.name}>{member.name[0]}</span>
                              <span className="g-task-text">
                                <span className="g-task-name">{t.name}</span>
                                <span className="g-task-sub">Harian, {stats.checked}/{stats.due} hari</span>
                              </span>
                            </button>
                            {isWorkday && (
                              <button
                                className={`day-check${done.has(todayIso) ? ' on' : ''}`}
                                style={{ '--c': member.color }}
                                onClick={() => onToggleDay(t.id, todayIso)}
                                aria-pressed={done.has(todayIso)}
                                aria-label={`${t.name}: selesai hari ini`}
                                title="Hari ini"
                              >
                                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                              </button>
                            )}
                          </div>
                          <div className="g-track" style={{ width, background: gridBg }}>
                            {workdays(t).map((n) => {
                              const iso = fromDay(n)
                              const state = done.has(iso) ? 'done' : n < today ? 'missed' : n === today ? 'today' : 'future'
                              return (
                                <button
                                  key={n}
                                  className={`g-day ${state}`}
                                  style={{ left: x(n) + 2, width: Math.max(dw - 4, 3), '--c': member.color }}
                                  disabled={n > today}
                                  onClick={() => onToggleDay(t.id, iso)}
                                  title={`${formatShort(n)}: ${done.has(iso) ? 'selesai' : n > today ? 'belum waktunya' : 'belum dicentang'}`}
                                  aria-label={`${t.name} ${formatShort(n)}`}
                                />
                              )
                            })}
                          </div>
                        </div>
                      )
                    }
                    return (
                      <div key={t.id} className={`g-row${isSel ? ' is-selected' : ''}`}>
                        <button className="g-label g-task-label" onClick={() => onSelect(t.id)}>
                          <span className="avatar" style={{ background: member.color }} title={member.name}>
                            {member.name[0]}
                          </span>
                          <span className="g-task-text">
                            <span className="g-task-name">{t.name}</span>
                            <span className="g-task-sub">
                              {t.type === 'milestone' || len === 1 ? formatShort(s) : `${formatShort(s)} – ${formatShort(toDay(t.end))}`}
                            </span>
                          </span>
                          <span className={`dot dot-${status}`} title={status} />
                        </button>
                        <div className="g-track" style={{ width, background: gridBg }}>
                          {t.type === 'milestone' ? (
                            <div
                              className={`g-milestone${t.progress >= 100 ? ' done' : ''}`}
                              style={{ left: x(s) + dw / 2, '--c': member.color }}
                              onPointerDown={(e) => startDrag(e, raw, 'move')}
                              title={t.name}
                            >
                              <span className="g-bar-caption">{t.name}</span>
                            </div>
                          ) : (
                            <div
                              className={`g-bar status-${status}${drag?.task.id === t.id ? ' is-dragging' : ''}`}
                              style={{ left: x(s) + 1, width: Math.max(len * dw - 2, 6), '--c': member.color }}
                              onPointerDown={(e) => startDrag(e, raw, 'move')}
                              title={`${t.name} · ${t.progress}%`}
                            >
                              <div className="g-bar-fill" style={{ width: `${t.progress}%` }} />
                              {len * dw > 46 && t.progress > 0 && <span className={`g-bar-pct${(len * dw * t.progress) / 100 < 40 ? ' dark' : ''}`}>{t.progress}%</span>}
                              <span
                                className="g-bar-handle"
                                onPointerDown={(e) => startDrag(e, raw, 'resize')}
                                aria-hidden="true"
                              />
                              <span className="g-bar-caption">{t.name}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
              </section>
            )
          })}
        </div>
      </div>
    </div>
  )

  function startDrag(e, task, mode) {
    if (e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    setDrag({ task, mode, startX: e.clientX, delta: 0 })
  }
}

function shifted(task, mode, delta) {
  const s = toDay(task.start)
  const e = toDay(task.end)
  if (mode === 'resize') return { end: fromDay(Math.max(s, e + delta)) }
  return { start: fromDay(s + delta), end: fromDay(e + delta) }
}

function useLabelWidth() {
  const query = '(max-width: 760px)'
  const [narrow, setNarrow] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setNarrow(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return narrow ? 200 : 320
}
