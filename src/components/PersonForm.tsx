import { useState, type FormEvent } from 'react'
import { useFamily } from '../context/FamilyContext'
import { storeFamilyImage } from '../lib/photos'
import { resolvePlace } from '../lib/places'
import type { Person } from '../types'
import { Avatar } from './Avatar'

export function PersonForm({
  person,
  onSaved,
  onCancel,
}: {
  person?: Person
  onSaved: (person: Person) => void
  onCancel: () => void
}) {
  const { savePerson } = useFamily()
  const [firstName, setFirstName] = useState(person?.firstName ?? '')
  const [lastName, setLastName] = useState(person?.lastName ?? '')
  const [birthDate, setBirthDate] = useState(person?.birthDate ?? '')
  const [deathDate, setDeathDate] = useState(person?.deathDate ?? '')
  const [birthPlace, setBirthPlace] = useState(person?.birthPlace ?? '')
  const [currentPlace, setCurrentPlace] = useState(person?.currentPlace ?? '')
  const [notes, setNotes] = useState(person?.notes ?? '')
  const [avatarUrl, setAvatarUrl] = useState(person?.avatarUrl ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function onAvatar(file?: File) {
    if (!file) return
    setAvatarUrl(await storeFamilyImage(file, 'caras'))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!firstName.trim()) return
    setBusy(true)
    setError('')
    try {
      const born = await resolvePlace(
        birthPlace,
        person?.birthPlace ?? '',
        person?.birthLat ?? null,
        person?.birthLng ?? null,
      )
      if (birthPlace.trim() && currentPlace.trim() && birthPlace.trim() !== currentPlace.trim()) {
        await new Promise((resolve) => window.setTimeout(resolve, 1100))
      }
      const now = await resolvePlace(
        currentPlace,
        person?.currentPlace ?? '',
        person?.currentLat ?? null,
        person?.currentLng ?? null,
      )
      const saved = await savePerson({
        id: person?.id,
        firstName,
        lastName,
        birthDate,
        deathDate,
        notes,
        avatarUrl,
        birthPlace: born.place,
        birthLat: born.lat,
        birthLng: born.lng,
        currentPlace: now.place,
        currentLat: now.lat,
        currentLng: now.lng,
      })
      onSaved(saved)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudieron guardar los lugares.')
    } finally {
      setBusy(false)
    }
  }

  const preview: Person = {
    id: person?.id ?? 'preview',
    firstName: firstName || 'Nombre',
    lastName,
    birthDate,
    deathDate,
    avatarUrl,
    notes,
    birthPlace,
    birthLat: person?.birthLat ?? null,
    birthLng: person?.birthLng ?? null,
    currentPlace,
    currentLat: person?.currentLat ?? null,
    currentLng: person?.currentLng ?? null,
    createdAt: '',
    updatedAt: '',
  }

  return (
    <form className="stack-form" onSubmit={submit}>
      <div className="avatar-picker">
        <Avatar person={preview} size={92} />
        <div className="picker-actions">
          <label className="btn ghost">
            Galería
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => void onAvatar(event.target.files?.[0])}
            />
          </label>
          <label className="btn ghost">
            Cámara
            <input
              type="file"
              accept="image/*"
              capture="user"
              hidden
              onChange={(event) => void onAvatar(event.target.files?.[0])}
            />
          </label>
        </div>
      </div>
      <label>
        Nombre
        <input value={firstName} onChange={(event) => setFirstName(event.target.value)} required />
      </label>
      <label>
        Apellidos
        <input value={lastName} onChange={(event) => setLastName(event.target.value)} />
      </label>
      <div className="two-col">
        <label>
          Nacimiento
          <input
            type="date"
            value={birthDate}
            onChange={(event) => setBirthDate(event.target.value)}
          />
        </label>
        <label>
          Fallecimiento
          <input
            type="date"
            value={deathDate}
            onChange={(event) => setDeathDate(event.target.value)}
          />
        </label>
      </div>
      <label>
        Lugar de nacimiento
        <input
          value={birthPlace}
          onChange={(event) => setBirthPlace(event.target.value)}
          placeholder="Ciudad, país"
        />
      </label>
      <label>
        Lugar actual
        <input
          value={currentPlace}
          onChange={(event) => setCurrentPlace(event.target.value)}
          placeholder="Ciudad, país"
        />
      </label>
      <label>
        Notas
        <textarea
          rows={3}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Un recuerdo breve, un lugar, un oficio..."
        />
      </label>
      {error ? <p className="form-error">{error}</p> : null}
      <div className="modal-actions">
        <button type="button" className="btn ghost" onClick={onCancel}>
          Cancelar
        </button>
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  )
}
