import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Gantt from './components/Gantt.jsx'
import TaskTable from './components/TaskTable.jsx'
import TaskDrawer from './components/TaskDrawer.jsx'
import ProjectDialog from './components/ProjectDialog.jsx'
import { api } from './lib/api.js'
import { TEAM, STATUS, statusOf, weightedProgress, spanOf, uid } from './lib/model.js'
import { todayDay, fromDay, toDay, formatLong, formatWeekday } from './lib/date.js'

const ACTIVE_KEY = 'nefta-digital-active-project'

const readActive = () => {
  try { return localStorage.getItem(ACTIVE_KEY) } catch { return null }
}

export default function App() {
  const today = useMemo(() => todayDay(), [])
  const [state, setState] = useState({ projects: [], activeId: readActive() })
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [view, setView] = useState('timeline')
  const [groupBy, setGroupBy] = useState('phase')
  const [zoom, setZoom] = useState('minggu')
  const [people, setPeople] = useState([])
  const [statusFilter, setStatusFilter] = useState('semua')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null) // { task, isNew }
  const [projectDialog, setProjectDialog] = useState(null) // { project, isNew }
  const [menuOpen, setMenuOpen] = useState(false)
  const [toast, setToast] = useState('')
  const fileRef = useRef(null)

  const reload = useCallback(async () => {
    try {
      const data = await api.state()
      setState((s) => ({ ...s, projects: data.projects }))
      setLoadError('')
    } catch (err) {
      setLoadError(err.message)
    } finally {
      setLoaded(true)
    }
  }, [])

  useEffect(() => { reload() }, [reload])

  useEffect(() => {
    try { if (state.activeId) localStorage.setItem(ACTIVE_KEY, state.activeId) } catch { /* abaikan */ }
  }, [state.activeId])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2600)
    return () => clearTimeout(t)
  }, [toast])

  // Perubahan langsung tampil, lalu disimpan ke SQLite. Kalau gagal, data dimuat ulang dari server.
  const persist = useCallback(
    (request, okMessage) =>
      request
        .then(() => okMessage && setToast(okMessage))
        .catch((err) => {
          setToast(`Gagal menyimpan: ${err.message}`)
          reload()
        }),
    [reload],
  )

  const project = state.projects.find((p) => p.id === state.activeId) ?? state.projects[0]
  const tasks = useMemo(() => project?.tasks ?? [], [project])

  const updateTasks = useCallback(
    (projectId, fn) =>
      setState((s) => ({
        ...s,
        projects: s.projects.map((p) => (p.id === projectId ? { ...p, tasks: fn(p.tasks) } : p)),
      })),
    [],
  )

  const changeTask = useCallback(
    (id, patch) => {
      const current = tasks.find((t) => t.id === id)
      if (!current) return
      const next = { ...current, ...patch }
      updateTasks(project.id, (ts) => ts.map((t) => (t.id === id ? next : t)))
      persist(api.updateTask(next))
    },
    [tasks, project, updateTasks, persist],
  )

  const toggleDay = useCallback(
    (id, day) => {
      const current = tasks.find((t) => t.id === id)
      if (!current) return
      const done = current.done ?? []
      const on = !done.includes(day)
      updateTasks(project.id, (ts) =>
        ts.map((t) => (t.id === id ? { ...t, done: on ? [...done, day] : done.filter((d) => d !== day) } : t)),
      )
      persist(api.checkDay(id, day, on))
    },
    [tasks, project, updateTasks, persist],
  )

  const selectTask = useCallback(
    (id) => {
      const task = tasks.find((t) => t.id === id)
      if (task) setEditing({ task, isNew: false })
    },
    [tasks],
  )

  const phases = useMemo(() => [...new Set(tasks.map((t) => t.phase))], [tasks])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return tasks.filter(
      (t) =>
        (!people.length || people.includes(t.assignee)) &&
        (statusFilter === 'semua' || statusOf(t, today) === statusFilter) &&
        (!q || t.name.toLowerCase().includes(q) || t.phase.toLowerCase().includes(q)),
    )
  }, [tasks, people, statusFilter, query, today])

  const groups = useMemo(() => {
    const byStart = (a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0)
    if (groupBy === 'person') {
      return TEAM.map((m) => ({
        key: m.id,
        label: m.name,
        color: m.color,
        tasks: filtered.filter((t) => t.assignee === m.id).sort(byStart),
      })).filter((g) => g.tasks.length)
    }
    return phases
      .map((p) => ({ key: p, label: p, tasks: filtered.filter((t) => t.phase === p).sort(byStart) }))
      .filter((g) => g.tasks.length)
  }, [filtered, groupBy, phases])

  const progress = weightedProgress(tasks, today)
  const span = spanOf(tasks)
  const workCount = tasks.filter((t) => t.type !== 'milestone').length
  const counts = useMemo(() => {
    const c = { rencana: 0, berjalan: 0, terlambat: 0, selesai: 0 }
    tasks.forEach((t) => c[statusOf(t, today)]++)
    return c
  }, [tasks, today])

  const nextMilestone = useMemo(
    () =>
      tasks
        .filter((t) => t.type === 'milestone' && t.progress < 100 && t.start >= fromDay(today))
        .sort((a, b) => (a.start < b.start ? -1 : 1))[0],
    [tasks, today],
  )

  const teamLoad = useMemo(
    () =>
      TEAM.map((m) => {
        const mine = tasks.filter((t) => t.assignee === m.id && t.type !== 'milestone')
        return {
          ...m,
          active: mine.filter((t) => ['berjalan', 'terlambat'].includes(statusOf(t, today))).length,
          late: mine.filter((t) => statusOf(t, today) === 'terlambat').length,
          total: mine.length,
          progress: weightedProgress(mine, today),
        }
      }),
    [tasks, today],
  )

  const newTask = () =>
    setEditing({
      isNew: true,
      task: {
        id: uid(), name: '', phase: phases[0] ?? '', type: 'task',
        start: fromDay(today), end: fromDay(today + 4), progress: 0,
        assignee: people[0] ?? TEAM[0].id, notes: '', done: [],
      },
    })

  const saveTask = (task) => {
    if (editing.isNew) {
      updateTasks(project.id, (ts) => [...ts, task])
      persist(api.createTask(project.id, task), 'Tugas ditambahkan')
    } else {
      updateTasks(project.id, (ts) => ts.map((t) => (t.id === task.id ? task : t)))
      persist(api.updateTask(task), 'Perubahan disimpan')
    }
    setEditing(null)
  }

  const deleteTask = (id) => {
    const t = tasks.find((x) => x.id === id)
    if (!confirm(`Hapus tugas "${t.name}"?`)) return
    updateTasks(project.id, (ts) => ts.filter((x) => x.id !== id))
    persist(api.deleteTask(id), 'Tugas dihapus')
    setEditing(null)
  }

  const newProject = () =>
    setProjectDialog({ isNew: true, project: { id: uid(), name: '', client: '', description: '', tasks: [] } })

  const saveProject = (p) => {
    if (projectDialog.isNew) {
      setState((s) => ({ projects: [...s.projects, p], activeId: p.id }))
      persist(api.createProject(p), 'Proyek dibuat')
    } else {
      setState((s) => ({ ...s, projects: s.projects.map((x) => (x.id === p.id ? { ...x, ...p } : x)) }))
      persist(api.updateProject(p), 'Proyek disimpan')
    }
    setProjectDialog(null)
  }

  const deleteProject = (id) => {
    const p = state.projects.find((x) => x.id === id)
    if (!confirm(`Hapus proyek "${p.name}" beserta ${p.tasks.length} tugasnya?`)) return
    setState((s) => {
      const projects = s.projects.filter((x) => x.id !== id)
      return { projects, activeId: projects[0]?.id ?? null }
    })
    persist(api.deleteProject(id), 'Proyek dihapus')
    setProjectDialog(null)
  }

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ projects: state.projects }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `timeline-nefta-digital-${fromDay(today)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
    setMenuOpen(false)
  }

  const importJson = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    setMenuOpen(false)
    if (!file) return
    let data
    try {
      data = JSON.parse(await file.text())
      if (!Array.isArray(data.projects)) throw new Error()
    } catch {
      return setToast('File tidak bisa dibaca. Pilih file JSON hasil ekspor aplikasi ini.')
    }
    if (!confirm('Impor akan mengganti semua data di database. Lanjutkan?')) return
    try {
      const fresh = await api.importAll(data)
      setState({ projects: fresh.projects, activeId: fresh.projects[0]?.id ?? null })
      setToast('Data berhasil diimpor')
    } catch (err) {
      setToast(`Impor gagal: ${err.message}`)
    }
  }

  const togglePerson = (id) => setPeople((ps) => (ps.includes(id) ? ps.filter((x) => x !== id) : [...ps, id]))
  const clearFilters = () => { setPeople([]); setStatusFilter('semua'); setQuery('') }
  const hasFilter = people.length || statusFilter !== 'semua' || query

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <img src="/logo.png" alt="" className="brand-mark" width="32" height="32" />
          <span className="brand-name">Nefta Digital</span>
        </div>

        <nav className="project-tabs" aria-label="Proyek">
          {state.projects.map((p) => (
            <button
              key={p.id}
              className={`project-tab${p.id === project?.id ? ' active' : ''}`}
              onClick={() => setState((s) => ({ ...s, activeId: p.id }))}
            >
              {p.name}
            </button>
          ))}
          {state.projects.length > 0 && (
            <button className="project-tab add" onClick={newProject}>+ Proyek baru</button>
          )}
        </nav>

        <div className="topbar-date">
          <span>{formatWeekday(today)}</span>
          <strong>{formatLong(today)}</strong>
        </div>
      </header>

      <main className="main">
        {!loaded ? null : loadError ? (
          <div className="empty empty-page">
            <h3>Database tidak bisa dihubungi</h3>
            <p className="form-error">{loadError}</p>
            <button className="btn btn-primary" onClick={reload}>Coba lagi</button>
          </div>
        ) : !project ? (
          <div className="empty empty-page">
            <h3>Belum ada proyek</h3>
            <button className="btn btn-primary" onClick={newProject}>+ Proyek baru</button>
          </div>
        ) : (
          <>
            <section className="overview">
              <div className="overview-title">
                {project.client && <p className="client">{project.client}</p>}
                <h1>{project.name}</h1>
                <div className="overview-actions">
                  <button className="btn btn-ghost sm" onClick={() => setProjectDialog({ isNew: false, project })}>Edit proyek</button>
                </div>
              </div>

              <dl className="facts">
                <div className="fact fact-progress">
                  <dt>Progres keseluruhan</dt>
                  <dd>
                    <span className="fact-big">{progress}%</span>
                    <span className="segbar" aria-hidden="true">
                      {teamLoad.map((m) => (
                        <span key={m.id} style={{ flex: workCount ? m.total / workCount || 0.0001 : 1, '--c': m.color }}>
                          <span style={{ width: `${m.progress}%` }} />
                        </span>
                      ))}
                    </span>
                  </dd>
                </div>
                <div className="fact">
                  <dt>Jadwal</dt>
                  <dd>{span ? `${formatLong(span.start)} – ${formatLong(span.end)}` : '–'}</dd>
                  {span && <dd className="fact-sub">{span.end >= today ? `Sisa ${span.end - today} hari` : 'Jadwal sudah lewat'}</dd>}
                </div>
                <div className="fact">
                  <dt>Milestone berikutnya</dt>
                  <dd>{nextMilestone ? nextMilestone.name : '–'}</dd>
                  {nextMilestone && (
                    <dd className="fact-sub">
                      {formatLong(toDay(nextMilestone.start))}, {toDay(nextMilestone.start) - today} hari lagi
                    </dd>
                  )}
                </div>
                <div className="fact">
                  <dt>Status tugas</dt>
                  <dd className="status-counts">
                    {Object.entries(counts).map(([k, v]) => (
                      <button
                        key={k}
                        className={`status-count${statusFilter === k ? ' on' : ''}`}
                        onClick={() => setStatusFilter((s) => (s === k ? 'semua' : k))}
                      >
                        <span className={`dot dot-${k}`} />
                        <strong>{v}</strong> {STATUS[k]}
                      </button>
                    ))}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="team" aria-label="Tim">
              {teamLoad.map((m) => (
                <button
                  key={m.id}
                  className={`member${people.includes(m.id) ? ' on' : ''}${people.length && !people.includes(m.id) ? ' dim' : ''}`}
                  style={{ '--c': m.color }}
                  onClick={() => togglePerson(m.id)}
                  aria-pressed={people.includes(m.id)}
                >
                  <span className="avatar lg" style={{ background: m.color }}>{m.name[0]}</span>
                  <span className="member-text">
                    <strong>{m.name}</strong>
                    <small>{m.role}</small>
                  </span>
                  <span className="member-stats">
                    <span>{m.active} aktif{m.late ? `, ${m.late} terlambat` : ''}</span>
                    <span className="member-bar"><span style={{ width: `${m.progress}%` }} /></span>
                    <small>{m.progress}% dari {m.total} tugas</small>
                  </span>
                </button>
              ))}
            </section>

            <section className="board">
              <div className="toolbar">
                <div className="seg" role="tablist" aria-label="Tampilan">
                  <button role="tab" aria-selected={view === 'timeline'} className={view === 'timeline' ? 'on' : ''} onClick={() => setView('timeline')}>Timeline</button>
                  <button role="tab" aria-selected={view === 'list'} className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>Daftar</button>
                </div>

                {view === 'timeline' && (
                  <>
                    <label className="select-inline">
                      <span>Kelompokkan</span>
                      <select value={groupBy} onChange={(e) => setGroupBy(e.target.value)}>
                        <option value="phase">Per fase</option>
                        <option value="person">Per orang</option>
                      </select>
                    </label>
                    <div className="seg" aria-label="Skala waktu">
                      {['hari', 'minggu', 'bulan'].map((z) => (
                        <button key={z} className={zoom === z ? 'on' : ''} onClick={() => setZoom(z)} aria-pressed={zoom === z}>
                          {z[0].toUpperCase() + z.slice(1)}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                <label className="search">
                  <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari tugas atau fase" aria-label="Cari tugas" />
                </label>

                {hasFilter ? <button className="btn btn-ghost sm" onClick={clearFilters}>Hapus filter</button> : null}

                <span className="spacer" />

                <div className="menu-wrap">
                  <button className="btn btn-ghost" onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen} aria-haspopup="menu">
                    Data
                    <svg viewBox="0 0 16 16" width="14" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
                  </button>
                  {menuOpen && (
                    <>
                      <div className="menu-scrim" onClick={() => setMenuOpen(false)} />
                      <div className="menu" role="menu">
                        <button role="menuitem" onClick={exportJson}>Ekspor ke JSON</button>
                        <button role="menuitem" onClick={() => fileRef.current?.click()}>Impor dari JSON</button>
                        <button role="menuitem" onClick={() => { setMenuOpen(false); setTimeout(() => window.print(), 50) }}>Cetak / simpan PDF</button>
                      </div>
                    </>
                  )}
                  <input ref={fileRef} type="file" accept="application/json" hidden onChange={importJson} />
                </div>

                <button className="btn btn-primary" onClick={newTask}>+ Tambah tugas</button>
              </div>

              {filtered.length === 0 ? (
                <div className="empty">
                  {tasks.length === 0 ? (
                    <>
                      <h3>Belum ada tugas</h3>
                      <button className="btn btn-primary" onClick={newTask}>+ Tambah tugas</button>
                    </>
                  ) : (
                    <>
                      <h3>Tidak ada tugas yang cocok</h3>
                      <button className="btn btn-ghost" onClick={clearFilters}>Hapus filter</button>
                    </>
                  )}
                </div>
              ) : view === 'timeline' ? (
                <Gantt
                  groups={groups}
                  zoom={zoom}
                  today={today}
                  selectedId={editing?.task.id}
                  onSelect={selectTask}
                  onChange={changeTask}
                  onToggleDay={toggleDay}
                />
              ) : (
                <TaskTable tasks={filtered} today={today} onSelect={selectTask} />
              )}
            </section>
          </>
        )}
      </main>

      <footer className="foot">
        <span>Nefta Digital</span>
        <span>{TEAM.map((m) => m.name).join(', ')}</span>
      </footer>

      {editing && (
        <TaskDrawer
          task={editing.task}
          isNew={editing.isNew}
          phases={phases}
          today={today}
          onSave={saveTask}
          onDelete={deleteTask}
          onClose={() => setEditing(null)}
        />
      )}

      {projectDialog && (
        <ProjectDialog
          project={projectDialog.project}
          isNew={projectDialog.isNew}
          onSave={saveProject}
          onDelete={deleteProject}
          onClose={() => setProjectDialog(null)}
        />
      )}

      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
