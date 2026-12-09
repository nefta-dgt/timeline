async function request(method, path, body) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? 'Server tidak merespons.')
  return data
}

export const api = {
  state: () => request('GET', '/state'),
  createProject: (p) => request('POST', '/projects', p),
  updateProject: (p) => request('PUT', `/projects/${encodeURIComponent(p.id)}`, p),
  deleteProject: (id) => request('DELETE', `/projects/${encodeURIComponent(id)}`),
  createTask: (projectId, t) => request('POST', `/projects/${encodeURIComponent(projectId)}/tasks`, t),
  updateTask: (t) => request('PUT', `/tasks/${encodeURIComponent(t.id)}`, t),
  deleteTask: (id) => request('DELETE', `/tasks/${encodeURIComponent(id)}`),
  checkDay: (id, day, on) => request(on ? 'PUT' : 'DELETE', `/tasks/${encodeURIComponent(id)}/checks/${day}`),
  importAll: (data) => request('POST', '/import', data),
}
