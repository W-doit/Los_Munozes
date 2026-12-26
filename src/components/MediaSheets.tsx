import { useState, type FormEvent } from 'react'
import { storeFamilyImage } from '../lib/photos'
import type { Photo } from '../types'
import { PersonTags } from './PersonTags'

type PersonOption = { id: string; firstName: string; lastName: string }

export function PhotoSheet({
  people,
  initialPersonIds = [],
  onClose,
  onSave,
}: {
  people: PersonOption[]
  initialPersonIds?: string[]
  onClose: () => void
  onSave: (photo: {
    personId: string
    personIds: string[]
    url: string
    caption: string
    notes: string
    sharedWith: string[]
  }) => Promise<void>
}) {
  const [preview, setPreview] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [caption, setCaption] = useState('')
  const [notes, setNotes] = useState('')
  const [personIds, setPersonIds] = useState<string[]>(initialPersonIds)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function pick(next?: File) {
    if (!next) return
    setFile(next)
    setPreview(URL.createObjectURL(next))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!file || personIds.length === 0) {
      setError('Elegid una foto y al menos una persona.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const url = await storeFamilyImage(file, 'fotos')
      await onSave({
        personId: personIds[0],
        personIds,
        url,
        caption,
        notes,
        sharedWith: personIds.slice(1),
      })
      onClose()
    } catch {
      setError('No se pudo guardar la foto en el bucket.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form className="sheet" onClick={(event) => event.stopPropagation()} onSubmit={submit}>
        <h2>Nueva foto</h2>
        {preview ? <img className="preview-photo" src={preview} alt="" /> : null}
        <div className="picker-actions">
          <label className="btn ghost">
            Galería
            <input type="file" accept="image/*" hidden onChange={(event) => void pick(event.target.files?.[0])} />
          </label>
          <label className="btn ghost">
            Cámara
            <input
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={(event) => void pick(event.target.files?.[0])}
            />
          </label>
        </div>
        <label>
          Título
          <input value={caption} onChange={(event) => setCaption(event.target.value)} />
        </label>
        <label>
          Nota o historia debajo
          <textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} />
        </label>
        <PersonTags people={people} value={personIds} onChange={setPersonIds} />
        {error ? <p className="error">{error}</p> : null}
        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            Guardar foto
          </button>
        </div>
      </form>
    </div>
  )
}

export function StorySheet({
  people,
  photos,
  initialPersonIds = [],
  onClose,
  onSave,
}: {
  people: PersonOption[]
  photos: Pick<Photo, 'id' | 'caption'>[]
  initialPersonIds?: string[]
  onClose: () => void
  onSave: (story: {
    personId: string
    personIds: string[]
    title: string
    body: string
    photoId: string | null
    sharedWith: string[]
  }) => Promise<void>
}) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [photoId, setPhotoId] = useState('')
  const [personIds, setPersonIds] = useState<string[]>(initialPersonIds)
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!title.trim() || !body.trim() || personIds.length === 0) {
      setError('Completad la historia y marcad al menos una persona.')
      return
    }
    await onSave({
      personId: personIds[0],
      personIds,
      title,
      body,
      photoId: photoId || null,
      sharedWith: personIds.slice(1),
    })
    onClose()
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form className="sheet" onClick={(event) => event.stopPropagation()} onSubmit={submit}>
        <h2>Nueva historia</h2>
        <label>
          Título
          <input value={title} onChange={(event) => setTitle(event.target.value)} required />
        </label>
        <label>
          Historia
          <textarea rows={5} value={body} onChange={(event) => setBody(event.target.value)} required />
        </label>
        <label>
          Foto relacionada
          <select value={photoId} onChange={(event) => setPhotoId(event.target.value)}>
            <option value="">Ninguna</option>
            {photos.map((photo) => (
              <option key={photo.id} value={photo.id}>
                {photo.caption || 'Foto'}
              </option>
            ))}
          </select>
        </label>
        <PersonTags people={people} value={personIds} onChange={setPersonIds} />
        {error ? <p className="error">{error}</p> : null}
        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn primary">
            Guardar historia
          </button>
        </div>
      </form>
    </div>
  )
}
