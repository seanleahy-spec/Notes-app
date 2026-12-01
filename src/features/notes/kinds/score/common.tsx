import { useDialogs } from '../../../../components/dialogs'
import { newId } from '../../../../db/db'
import type { ScoreData, ScorePlayer } from '../types'

/** Player chips: tap to rename/remove, plus "+ Player" (up to `max`). */
export function PlayersBar({
  data,
  onChange,
  min = 1,
  max = 8,
  locked = false,
  onRemove,
}: {
  data: ScoreData
  onChange: (d: ScoreData) => void
  min?: number
  max?: number
  /** Players can be renamed but not added/removed (e.g. mid-match). */
  locked?: boolean
  onRemove?: (p: ScorePlayer, next: ScoreData) => ScoreData
}) {
  const { prompt, choose } = useDialogs()
  const add = async () => {
    const name = await prompt({ title: 'Add Player', placeholder: 'Name', confirmLabel: 'Add' })
    if (name?.trim()) onChange({ ...data, players: [...data.players, { id: newId(), name: name.trim() }] })
  }
  const menu = async (p: ScorePlayer) => {
    const canRemove = !locked && data.players.length > min
    const c = await choose({
      title: p.name,
      options: [
        { label: 'Rename', value: 'rename' },
        ...(canRemove ? [{ label: 'Remove Player', value: 'remove', destructive: true }] : []),
      ],
    })
    if (c === 'rename') {
      const name = await prompt({ title: 'Rename Player', initialValue: p.name, confirmLabel: 'Save' })
      if (name?.trim()) onChange({ ...data, players: data.players.map((x) => (x.id === p.id ? { ...x, name: name.trim() } : x)) })
    } else if (c === 'remove') {
      const next = { ...data, players: data.players.filter((x) => x.id !== p.id) }
      onChange(onRemove ? onRemove(p, next) : next)
    }
  }
  return (
    <div className="sc-players" aria-label="Players">
      {data.players.map((p) => (
        <button key={p.id} type="button" className="sc-player-chip" onClick={() => menu(p)} aria-label={`Player ${p.name}`}>
          {p.name}
        </button>
      ))}
      {!locked && data.players.length < max && (
        <button type="button" className="sc-player-chip add" onClick={add}>
          + Player
        </button>
      )}
    </div>
  )
}

/** Small segmented choice used for settings. */
export function Choice<T extends string | number | boolean | null>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  disabled?: boolean
}) {
  return (
    <div className="sc-setting">
      <span className="nt-label">{label}</span>
      <div className="nt-toggle small" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            disabled={disabled}
            aria-pressed={o.value === value}
            className={o.value === value ? 'on' : ''}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export const ensurePlayers = (d: ScoreData, count: number): ScoreData => {
  if (d.players.length >= count) return d
  const extra = Array.from({ length: count - d.players.length }, (_, i) => ({ id: newId(), name: `Player ${d.players.length + i + 1}` }))
  return { ...d, players: [...d.players, ...extra] }
}
