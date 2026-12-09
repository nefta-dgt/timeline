import { useEffect, useRef, useState } from 'react'

export default function ProjectDialog({ project, isNew, onSave, onDelete, onClose }) {
  const ref = useRef(null)
  const [form, setForm] = useState(project)
  const [error, setError] = useState('')

  useEffect(() => {
    ref.current?.showModal()
  }, [])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = (e) => {
    e.preventDefault()
    if (!form.name.trim()) return setError('Isi nama proyek dulu.')
    onSave({ ...form, name: form.name.trim(), client: form.client.trim() })
  }

  return (
    <dialog ref={ref} className="modal" onClose={onClose} onCancel={onClose}>
      <form onSubmit={submit}>
        <h2>{isNew ? 'Proyek baru' : 'Edit proyek'}</h2>
        <label className="field">
          <span>Nama proyek</span>
          <input autoFocus value={form.name} onChange={set('name')} />
        </label>
        <label className="field">
          <span>Klien</span>
          <input value={form.client} onChange={set('client')} />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-foot">
          {!isNew && (
            <button type="button" className="btn btn-danger-ghost" onClick={() => onDelete(form.id)}>Hapus proyek</button>
          )}
          <span className="spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}>Batal</button>
          <button type="submit" className="btn btn-primary">{isNew ? 'Buat proyek' : 'Simpan'}</button>
        </div>
      </form>
    </dialog>
  )
}
