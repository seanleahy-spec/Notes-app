import { format } from 'date-fns'
import { enAU } from 'date-fns/locale'
import { useDialogs } from '../../../../components/dialogs'
import { XCircleFillIcon } from '../../../../components/Icons'
import { newId } from '../../../../db/db'
import type { BodyProps, ScoreData, TallyState } from '../types'
import { PlayersBar } from './common'

export const newTally = (): TallyState => ({ games: [] })

export function tallyWins(d: ScoreData): number[] {
  const games = d.tally?.games ?? []
  return d.players.map((p) => games.filter((g) => g.winnerId === p.id).length)
}

/** Simple win tally (e.g. pool with Dad): tap who won after each game. */
export function TallyScore({ data, onChange }: BodyProps<ScoreData>) {
  const { confirm } = useDialogs()
  const tally = data.tally ?? newTally()
  const wins = tallyWins(data)
  const best = Math.max(0, ...wins)
  const leaders = best > 0 ? data.players.filter((_, i) => wins[i] === best).map((p) => p.id) : []
  const setTally = (t: TallyState) => onChange({ ...data, tally: t })
  const nameOf = (id: string) => data.players.find((p) => p.id === id)?.name ?? 'Removed player'

  const addWin = (playerId: string) =>
    setTally({ games: [...tally.games, { id: newId(), winnerId: playerId, date: Date.now() }] })
  const undo = () => setTally({ games: tally.games.slice(0, -1) })
  const reset = async () => {
    if (await confirm({ title: 'Reset the Tally?', message: 'All recorded games will be cleared.', confirmLabel: 'Reset', destructive: true }))
      setTally(newTally())
  }

  return (
    <div className="sc-tally">
      <PlayersBar
        data={data}
        onChange={onChange}
        min={2}
        max={6}
        onRemove={(p, next) => ({ ...next, tally: { games: tally.games.filter((g) => g.winnerId !== p.id) } })}
      />

      <div className="sc-tally-grid" style={{ gridTemplateColumns: `repeat(${data.players.length}, minmax(0, 1fr))` }}>
        {data.players.map((p, i) => (
          <div key={p.id} className={'sc-tally-col' + (leaders.includes(p.id) ? ' lead' : '')}>
            <span className="sc-name">{p.name}</span>
            <span className="sc-big" data-testid={`wins-${p.name}`}>
              {wins[i]}
            </span>
            <span className="sc-sub">{leaders.includes(p.id) ? (leaders.length > 1 ? 'Tied' : 'Leads') : ' '}</span>
            <button type="button" className="sc-win" onClick={() => addWin(p.id)} aria-label={`${p.name} won a game`}>
              + 1 win
            </button>
          </div>
        ))}
      </div>

      <div className="nt-actions">
        <button type="button" onClick={undo} disabled={!tally.games.length}>
          Undo last
        </button>
        <button type="button" onClick={reset} disabled={!tally.games.length}>
          Reset tally
        </button>
      </div>

      {tally.games.length > 0 && (
        <section aria-label="Games">
          <div className="nt-section-head">
            <span className="nt-label">Games ({tally.games.length})</span>
          </div>
          <ul className="nt-rows">
            {[...tally.games].reverse().map((g, i) => (
              <li key={g.id}>
                <div className="nt-row">
                  <span className="nt-entry-date">{format(g.date, 'd MMM', { locale: enAU })}</span>
                  <span className="nt-row-text">
                    <span className="nt-row-title">
                      Game {tally.games.length - i} · {nameOf(g.winnerId)} won
                    </span>
                  </span>
                  <button
                    type="button"
                    className="nt-x"
                    aria-label={`Delete game ${tally.games.length - i}`}
                    onClick={() => setTally({ games: tally.games.filter((x) => x.id !== g.id) })}
                  >
                    <XCircleFillIcon size={15} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
