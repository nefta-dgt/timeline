import { useEffect, useRef, useState } from 'react'
import { TEAM, STATUS, statusOf, routineStats } from '../lib/model.js'
import { toDay } from '../lib/date.js'

export default function TaskDrawer({ task, isNew, phases, today, onSave, onDelete, onClose }) {
  const [form, setForm] = useState(task)
  const [error, setError] = useState('')
  const firstField = useRef(null)

  useEffect(() => {
    setForm(task)
    setError('')
    firstField.current?.focus()
  }, [task])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const set = (k) => (e) => {
    const v = e.target.type === 'range' || e.target.type === 'number' ? Number(e.target.value) : e.target.value
    setForm((f) => {
      const next = { ...f, [k]: v }
      if (k === 'type' && v === 'milestone') next.end = next.start
      if (k === 'start' && next.type === 'milestone') next.end = v
      return next
    })
  }

  const submit = (e) => {
    e.preventDefault()
    if (!form.name.trim()) return setError('Isi nama tugas dulu.')
    if (!form.start || !form.end) return setError('Isi tanggal mulai dan selesai.')
    if (toDay(form.end) < toDay(form.start)) return setError('Tanggal selesai tidak boleh sebelum tanggal mulai.')
    onSave({ ...form, name: form.name.trim(), phase: form.phase.trim() || 'Umum' })
  }

  const status = statusOf(form, today)

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <form onSubmit={submit} className="drawer-form">
          <header className="drawer-head">
            <h2 id="drawer-title">{isNew ? 'Tugas baru' : 'Detail tugas'}</h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Tutup">
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
            </button>
          </header>

          <div className="drawer-body">
            {!isNew && <span className={`pill pill-${status}`}>{STATUS[status]}</span>}

            <label className="field">
              <span>Nama tugas</span>
              <input ref={firstField} value={form.name} onChange={set('name')} />
            </label>

            <fieldset className="field">
              <legend>Dikerjakan oleh</legend>
              <div className="people-pick">
                {TEAM.map((m) => (
                  <label key={m.id} className={`person-opt${form.assignee === m.id ? ' on' : ''}`} style={{ '--c': m.color }}>
                    <input type="radio" name="assignee" value={m.id} checked={form.assignee === m.id} onChange={set('assignee')} />
                    <span className="avatar" style={{ background: m.color }}>{m.name[0]}</span>
                    <span>
                      <strong>{m.name}</strong>
                      <small>{m.role}</small>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="field-row">
              <label className="field">
                <span>Fase</span>
                <input list="phase-list" value={form.phase} onChange={set('phase')} />
                <datalist id="phase-list">
                  {phases.map((p) => <option key={p} value={p} />)}
                </datalist>
              </label>
              <label className="field">
                <span>Jenis</span>
                <select value={form.type} onChange={set('type')}>
                  <option value="task">Tugas</option>
                  <option value="milestone">Milestone</option>
                  <option value="routine">Rutin harian</option>
                </select>
              </label>
            </div>

            <div className="field-row">
              <label className="field">
                <span>{form.type === 'milestone' ? 'Tanggal' : 'Mulai'}</span>
                <input type="date" value={form.start} onChange={set('start')} />
              </label>
              {form.type !== 'milestone' && (
                <label className="field">
                  <span>Selesai</span>
                  <input type="date" value={form.end} min={form.start} onChange={set('end')} />
                </label>
              )}
            </div>

            {form.type === 'routine' ? (
              <p className="routine-info">
                Senin–Jumat, {routineStats(form, today).checked} dari {routineStats(form, today).due} hari selesai
              </p>
            ) : form.type === 'milestone' ? (
              <label className="check">
                <input type="checkbox" checked={form.progress >= 100} onChange={(e) => setForm((f) => ({ ...f, progress: e.target.checked ? 100 : 0 }))} />
                <span>Milestone sudah tercapai</span>
              </label>
            ) : (
              <label className="field">
                <span className="field-split">
                  Progres <output>{form.progress}%</output>
                </span>
                <input type="range" min="0" max="100" step="5" value={form.progress} onChange={set('progress')} style={{ '--p': `${form.progress}%` }} />
              </label>
            )}

            <label className="field">
              <span>Catatan</span>
              <textarea rows="4" value={form.notes} onChange={set('notes')} />
            </label>

            {error && <p className="form-error" role="alert">{error}</p>}
          </div>

          <footer className="drawer-foot">
            {!isNew && (
              <button type="button" className="btn btn-danger-ghost" onClick={() => onDelete(form.id)}>
                Hapus tugas
              </button>
            )}
            <span className="spacer" />
            <button type="button" className="btn btn-ghost" onClick={onClose}>Batal</button>
            <button type="submit" className="btn btn-primary">{isNew ? 'Tambah tugas' : 'Simpan perubahan'}</button>
          </footer>
        </form>
      </aside>
    </>
  )
}
