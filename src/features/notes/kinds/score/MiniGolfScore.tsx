import { format } from 'date-fns'
import { enAU } from 'date-fns/locale'
import { useDialogs } from '../../../../components/dialogs'
import { ChevronLeftIcon, ChevronRightIcon } from '../../../../components/Icons'
import { newId } from '../../../../db/db'
import type { BodyProps, MiniGolfState, ScoreData } from '../types'
import { Choice, PlayersBar } from './common'

/*
 * Mini golf (stroke play): count every stroke on each hole; lowest total wins.
 * Many courses cap a hole (commonly 6; some use 5 or 7), so there's an optional limit.
 */
export const newMiniGolf = (holes: 9 | 18): MiniGolfState => ({ holes, cap: 6, hole: 0, strokes: {}, history: [] })

const strokesFor = (g: MiniGolfState, playerId: string) =>
  Array.from({ length: g.holes }, (_, i) => g.strokes[playerId]?.[i] ?? null)

export function golfTotals(d: ScoreData): number[] {
  const g = d.minigolf
  if (!g) return d.players.map(() => 0)
  return d.players.map((p) => strokesFor(g, p.id).reduce<number>((s, v) => s + (v ?? 0), 0))
}

export function MiniGolfScore({ data, onChange }: BodyProps<ScoreData>) {
  const { confirm } = useDialogs()
  const g = data.minigolf ?? newMiniGolf(18)
  const set = (next: MiniGolfState) => onChange({ ...data, minigolf: next })
  const totals = golfTotals(data)
  const played = data.players.some((p) => strokesFor(g, p.id).some((v) => v !== null))
  const holesDone = Math.min(...data.players.map((p) => strokesFor(g, p.id).filter((v) => v !== null).length))
  const best = played ? Math.min(...totals) : null
  const leaders = best === null ? [] : data.players.filter((_, i) => totals[i] === best).map((p) => p.id)
  const finished = played && holesDone === g.holes

  const setStroke = (playerId: string, value: number | null) => {
    const row = strokesFor(g, playerId)
    row[g.hole] = value
    set({ ...g, strokes: { ...g.strokes, [playerId]: row } })
  }
  const bump = (playerId: string, by: 1 | -1) => {
    const current = strokesFor(g, playerId)[g.hole]
    let next = (current ?? 0) + by
    if (g.cap !== null) next = Math.min(next, g.cap)
    setStroke(playerId, next <= 0 ? null : next)
  }
  const go = (dir: 1 | -1) => set({ ...g, hole: Math.max(0, Math.min(g.holes - 1, g.hole + dir)) })

  const newRound = async () => {
    if (played && !(await confirm({ title: 'Start a New Round?', message: finished ? 'This round will be saved below.' : 'The current scores will be cleared.', confirmLabel: 'New Round' })))
      return
    const history = finished
      ? [
          {
            id: newId(),
            date: Date.now(),
            winner: data.players.filter((p) => leaders.includes(p.id)).map((p) => p.name).join(' & '),
            totals: data.players.map((p, i) => ({ name: p.name, total: totals[i] })),
          },
          ...g.history,
        ]
      : g.history
    set({ ...g, hole: 0, strokes: {}, history })
  }

  return (
    <div className="sc-golf">
      <PlayersBar data={data} onChange={onChange} min={1} max={8} />

      <div className="sc-golf-hole">
        <button type="button" className="nt-icon" aria-label="Previous hole" disabled={g.hole === 0} onClick={() => go(-1)}>
          <ChevronLeftIcon size={18} />
        </button>
        <span className="sc-golf-hole-label" data-testid="golf-hole">
          Hole {g.hole + 1} <i>of {g.holes}</i>
        </span>
        <button type="button" className="nt-icon" aria-label="Next hole" disabled={g.hole === g.holes - 1} onClick={() => go(1)}>
          <ChevronRightIcon size={18} />
        </button>
      </div>

      <ul className="sc-golf-players">
        {data.players.map((p, i) => {
          const v = strokesFor(g, p.id)[g.hole]
          const atCap = g.cap !== null && v === g.cap
          return (
            <li key={p.id} className={leaders.includes(p.id) ? 'lead' : ''}>
              <span className="sc-darts-name">
                <span className="sc-name">{p.name}</span>
                <span className="sc-sub">
                  Total {totals[i]}
                  {leaders.includes(p.id) ? (leaders.length > 1 ? ' · Tied' : ' · Leads') : ''}
                </span>
              </span>
              <div className="sc-stepper">
                <button type="button" aria-label={`One less stroke for ${p.name}`} onClick={() => bump(p.id, -1)} disabled={v === null}>
                  −
                </button>
                <span className="sc-stepper-value" data-testid={`golf-${p.name}`}>
                  {v ?? '–'}
                </span>
                <button type="button" aria-label={`One more stroke for ${p.name}`} onClick={() => bump(p.id, 1)} disabled={atCap}>
                  +
                </button>
              </div>
              {atCap && <span className="sc-cap">Max</span>}
            </li>
          )
        })}
      </ul>

      {finished && (
        <p className="sc-status" data-testid="golf-status">
          {data.players.filter((p) => leaders.includes(p.id)).map((p) => p.name).join(' & ')} win{leaders.length > 1 ? '' : 's'} with {best}
        </p>
      )}

      <div className="sc-card-wrap" aria-label="Scorecard">
        <table className="sc-card">
          <thead>
            <tr>
              <th />
              {Array.from({ length: g.holes }, (_, h) => (
                <th key={h} className={h === g.hole ? 'cur' : ''}>
                  <button type="button" onClick={() => set({ ...g, hole: h })} aria-label={`Go to hole ${h + 1}`}>
                    {h + 1}
                  </button>
                </th>
              ))}
              <th>Tot</th>
            </tr>
          </thead>
          <tbody>
            {data.players.map((p, i) => (
              <tr key={p.id}>
                <th>{p.name}</th>
                {strokesFor(g, p.id).map((v, h) => (
                  <td key={h} className={h === g.hole ? 'cur' : ''}>
                    {v ?? ''}
                  </td>
                ))}
                <td className="tot">{totals[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="nt-actions">
        <button type="button" onClick={newRound}>
          New round
        </button>
      </div>

      {!played && (
        <div className="sc-settings">
          <Choice
            label="Holes"
            value={g.holes}
            options={[
              { value: 9 as const, label: '9' },
              { value: 18 as const, label: '18' },
            ]}
            onChange={(holes) => set({ ...g, holes, hole: Math.min(g.hole, holes - 1) })}
          />
          <Choice
            label="Max per hole"
            value={g.cap}
            options={[
              { value: null, label: 'None' },
              { value: 5, label: '5' },
              { value: 6, label: '6' },
              { value: 7, label: '7' },
            ]}
            onChange={(cap) => set({ ...g, cap })}
          />
          <p className="sc-rules">Count every stroke. Lowest total wins. Many courses cap each hole at 6 (some 5 or 7), so check the course’s rule.</p>
        </div>
      )}

      {g.history.length > 0 && (
        <section aria-label="Past rounds">
          <div className="nt-section-head">
            <span className="nt-label">Past rounds</span>
          </div>
          <ul className="nt-rows">
            {g.history.map((h) => (
              <li key={h.id}>
                <div className="nt-row">
                  <span className="nt-entry-date">{format(h.date, 'd MMM', { locale: enAU })}</span>
                  <span className="nt-row-text">
                    <span className="nt-row-title">{h.winner} won</span>
                    <span className="nt-row-sub">{h.totals.map((t) => `${t.name} ${t.total}`).join(' · ')}</span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
