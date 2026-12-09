import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

const SCHEMA = `
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS projects (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    client      TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS tasks (
    id         TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    phase      TEXT NOT NULL DEFAULT '',
    name       TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date   TEXT NOT NULL,
    progress   INTEGER NOT NULL DEFAULT 0,
    assignee   TEXT NOT NULL DEFAULT '',
    type       TEXT NOT NULL DEFAULT 'task',
    notes      TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS tasks_project ON tasks(project_id);
  -- Centang per hari untuk tugas rutin harian
  CREATE TABLE IF NOT EXISTS task_checks (
    task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    day     TEXT NOT NULL,
    PRIMARY KEY (task_id, day)
  );
`
const TYPES = ['task', 'milestone', 'routine']

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export function createApi(file) {
  mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec(SCHEMA)

  const q = {
    projects: db.prepare('SELECT id, name, client, description FROM projects ORDER BY created_at, rowid'),
    tasks: db.prepare(
      `SELECT id, project_id, phase, name, start_date, end_date, progress, assignee, type, notes
       FROM tasks ORDER BY start_date, rowid`,
    ),
    insertProject: db.prepare('INSERT INTO projects (id, name, client, description) VALUES (?, ?, ?, ?)'),
    updateProject: db.prepare('UPDATE projects SET name = ?, client = ?, description = ? WHERE id = ?'),
    deleteProject: db.prepare('DELETE FROM projects WHERE id = ?'),
    insertTask: db.prepare(
      `INSERT INTO tasks (id, project_id, phase, name, start_date, end_date, progress, assignee, type, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ),
    updateTask: db.prepare(
      `UPDATE tasks SET phase = ?, name = ?, start_date = ?, end_date = ?, progress = ?, assignee = ?, type = ?, notes = ?
       WHERE id = ?`,
    ),
    deleteTask: db.prepare('DELETE FROM tasks WHERE id = ?'),
    checks: db.prepare('SELECT task_id, day FROM task_checks ORDER BY day'),
    addCheck: db.prepare('INSERT OR IGNORE INTO task_checks (task_id, day) VALUES (?, ?)'),
    removeCheck: db.prepare('DELETE FROM task_checks WHERE task_id = ? AND day = ?'),
  }

  const readState = () => {
    const projects = q.projects.all().map((p) => ({ ...p, tasks: [] }))
    const byId = new Map(projects.map((p) => [p.id, p]))
    const done = new Map()
    for (const c of q.checks.all()) {
      if (!done.has(c.task_id)) done.set(c.task_id, [])
      done.get(c.task_id).push(c.day)
    }
    for (const t of q.tasks.all()) {
      byId.get(t.project_id)?.tasks.push({
        id: t.id, phase: t.phase, name: t.name, start: t.start_date, end: t.end_date,
        progress: t.progress, assignee: t.assignee, type: t.type, notes: t.notes,
        done: done.get(t.id) ?? [],
      })
    }
    return { projects }
  }

  const project = (b) => {
    const name = String(b.name ?? '').trim()
    if (!b.id || !name) throw new HttpError(400, 'Nama proyek wajib diisi.')
    return [String(b.id), name, String(b.client ?? ''), String(b.description ?? '')]
  }

  const task = (b) => {
    const name = String(b.name ?? '').trim()
    if (!b.id || !name) throw new HttpError(400, 'Nama tugas wajib diisi.')
    if (!ISO_DATE.test(b.start) || !ISO_DATE.test(b.end) || b.end < b.start)
      throw new HttpError(400, 'Tanggal tugas tidak valid.')
    const progress = Math.max(0, Math.min(100, Math.round(Number(b.progress) || 0)))
    return {
      id: String(b.id), phase: String(b.phase ?? ''), name, start: b.start, end: b.end, progress,
      assignee: String(b.assignee ?? ''), type: TYPES.includes(b.type) ? b.type : 'task', notes: String(b.notes ?? ''),
    }
  }

  const tx = (fn) => {
    db.exec('BEGIN')
    try {
      const out = fn()
      db.exec('COMMIT')
      return out
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }

  const routes = [
    ['GET', /^\/api\/state$/, () => readState()],
    ['POST', /^\/api\/projects$/, (_, b) => {
      q.insertProject.run(...project(b))
      return { ok: true }
    }],
    ['PUT', /^\/api\/projects\/([^/]+)$/, ([id], b) => {
      const [, name, client, description] = project({ ...b, id })
      if (!q.updateProject.run(name, client, description, id).changes) throw new HttpError(404, 'Proyek tidak ditemukan.')
      return { ok: true }
    }],
    ['DELETE', /^\/api\/projects\/([^/]+)$/, ([id]) => {
      q.deleteProject.run(id)
      return { ok: true }
    }],
    ['POST', /^\/api\/projects\/([^/]+)\/tasks$/, ([projectId], b) => {
      const t = task(b)
      q.insertTask.run(t.id, projectId, t.phase, t.name, t.start, t.end, t.progress, t.assignee, t.type, t.notes)
      return { ok: true }
    }],
    ['PUT', /^\/api\/tasks\/([^/]+)$/, ([id], b) => {
      const t = task({ ...b, id })
      const r = q.updateTask.run(t.phase, t.name, t.start, t.end, t.progress, t.assignee, t.type, t.notes, id)
      if (!r.changes) throw new HttpError(404, 'Tugas tidak ditemukan.')
      return { ok: true }
    }],
    ['PUT', /^\/api\/tasks\/([^/]+)\/checks\/(\d{4}-\d{2}-\d{2})$/, ([id, day]) => {
      q.addCheck.run(id, day)
      return { ok: true }
    }],
    ['DELETE', /^\/api\/tasks\/([^/]+)\/checks\/(\d{4}-\d{2}-\d{2})$/, ([id, day]) => {
      q.removeCheck.run(id, day)
      return { ok: true }
    }],
    ['DELETE', /^\/api\/tasks\/([^/]+)$/, ([id]) => {
      q.deleteTask.run(id)
      return { ok: true }
    }],
    // Impor mengganti seluruh isi database dengan data dari file JSON.
    ['POST', /^\/api\/import$/, (_, b) => {
      if (!Array.isArray(b.projects)) throw new HttpError(400, 'Format file tidak dikenali.')
      tx(() => {
        db.exec('DELETE FROM task_checks; DELETE FROM tasks; DELETE FROM projects;')
        for (const p of b.projects) {
          q.insertProject.run(...project(p))
          for (const raw of p.tasks ?? []) {
            const t = task(raw)
            q.insertTask.run(t.id, p.id, t.phase, t.name, t.start, t.end, t.progress, t.assignee, t.type, t.notes)
            for (const day of raw.done ?? []) if (ISO_DATE.test(day)) q.addCheck.run(t.id, day)
          }
        }
      })
      return readState()
    }],
  ]

  return async function api(req, res, next) {
    const url = new URL(req.url, 'http://localhost')
    if (!url.pathname.startsWith('/api/')) return next?.()
    const route = routes.find(([m, re]) => m === req.method && re.test(url.pathname))
    try {
      if (!route) throw new HttpError(404, 'Endpoint tidak ditemukan.')
      const params = url.pathname.match(route[1]).slice(1).map(decodeURIComponent)
      const body = ['POST', 'PUT'].includes(req.method) ? await readJson(req) : {}
      send(res, 200, route[2](params, body))
    } catch (err) {
      const status = err instanceof HttpError ? err.status : String(err.message).includes('constraint') ? 409 : 500
      if (status === 500) console.error(err)
      send(res, status, { error: status === 500 ? 'Terjadi kesalahan di server.' : err.message })
    }
  }
}

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

async function readJson(req) {
  let raw = ''
  for await (const chunk of req) raw += chunk
  if (!raw) return {}
  try {
    return JSON.parse(raw)
  } catch {
    throw new HttpError(400, 'Body bukan JSON yang valid.')
  }
}

function send(res, status, data) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(data))
}
