export function PersonTags({
  people,
  value,
  onChange,
}: {
  people: { id: string; firstName: string; lastName: string }[]
  value: string[]
  onChange: (next: string[]) => void
}) {
  return (
    <fieldset className="share-picker">
      <legend>¿A quién pertenece?</legend>
      <p className="muted">Podéis marcar a varias personas.</p>
      {people.map((item) => {
        const checked = value.includes(item.id)
        return (
          <label key={item.id} className="check">
            <input
              type="checkbox"
              checked={checked}
              onChange={() =>
                onChange(checked ? value.filter((id) => id !== item.id) : [...value, item.id])
              }
            />
            {item.firstName} {item.lastName}
          </label>
        )
      })}
    </fieldset>
  )
}
