import { format } from 'date-fns'
import { enAU } from 'date-fns/locale'
import { useDialogs } from '../../../../components/dialogs'
import { newId } from '../../../../db/db'
import type { BodyProps, PingPongState, ScoreData } from '../types'
import { Choice, PlayersBar } from './common'

/*
 * Table tennis scoring (ITTF):
 *  - a game is won by the first to 11 points with a 2-point lead (12-10, 15-13 …)
 *  - service changes every 2 points; from 10-10 it changes every point
 *  - the player who served first in a game receives first in the next
 *  - a match is best of an odd number of games
 */
const TARGET = 11

export const newPingPong = (): PingPongState => ({ bestOf: 3, firstServer: 0, games: [[]], history: [] })

const score = (points: (0 | 1)[]): [number, number] => [points.filter((p) => p === 0).length, points.filter((p) => p === 1).length]

export function gameWinner([a, b]: [number, number]): 0 | 1 | null {
  if ((a >= TARGET || b >= TARGET) && Math.abs(a - b) >= 2) return a > b ? 0 : 1
  return null
}

export function matchState(pp: PingPongState) {
  const scores = pp.games.map(score)
  const gamesWon: [number, number] = [0, 0]
  for (const s of scores) {
    const w = gameWinner(s)
    if (w !== null) gamesWon[w]++
  }
  const need = Math.ceil(pp.bestOf / 2)
  const matchWinner: 0 | 1 | null = gamesWon[0] >= need ? 0 : gamesWon[1] >= need ? 1 : null
  return { scores, gamesWon, matchWinner, need }
}

/** Who serves the next point of game `gameIndex`, given the points played so far in it. */
export function server(firstServer: 0 | 1, gameIndex: number, pointsPlayed: number): 0 | 1 {
  const start = ((firstServer + gameIndex) % 2) as 0 | 1
  const deuceAt = (TARGET - 1) * 2 // 20 points played = 10-10
  if (pointsPlayed >= deuceAt) return (start ^ ((pointsPlayed - deuceAt) % 2)) as 0 | 1
  return (start ^ (Math.floor(pointsPlayed / 2) % 2)) as 0 | 1
}

export function PingPongScore({ data, onChange }: BodyProps<ScoreData>) {
  const { confirm } = useDialogs()
  const pp = data.pingpong ?? newPingPong()
  const set = (next: PingPongState) => onChange({ ...data, pingpong: next })
  const [p0, p1] = data.players
  const names = [p0?.name ?? 'Player 1', p1?.name ?? 'Player 2']
  const { scores, gamesWon, matchWinner, need } = matchState(pp)
  const gi = pp.games.length - 1
  const current = pp.games[gi]
  const [a, b] = scores[gi]
  const started = pp.games.some((g) => g.length > 0)
  const serving = server(pp.firstServer, gi, current.length)
  const deuce = a >= TARGET - 1 && b >= TARGET - 1

  const point = (who: 0 | 1) => {
    if (matchWinner !== null) return
    const games = pp.games.map((g, i) => (i === gi ? [...g, who] : g))
    const finished = gameWinner(score(games[gi])) !== null
    const next = { ...pp, games }
    if (finished && matchState(next).matchWinner === null) next.games = [...games, []]
    set(next)
  }
  const undo = () => {
    const games = pp.games.map((g) => [...g])
    if (games[games.length - 1].length === 0 && games.length > 1) games.pop()
    games[games.length - 1].pop()
    set({ ...pp, games })
  }
  const newMatch = async () => {
    if (matchWinner === null && started && !(await confirm({ title: 'Start a New Match?', message: 'The current match will be cleared.', confirmLabel: 'New Match' })))
      return
    const history =
      matchWinner !== null
        ? [{ id: newId(), date: Date.now(), winner: names[matchWinner], scores: scores.filter((s) => gameWinner(s) !== null) }, ...pp.history]
        : pp.history
    set({ ...pp, games: [[]], history, firstServer: (1 - pp.firstServer) as 0 | 1 })
  }

  let status = ''
  if (matchWinner !== null) status = `${names[matchWinner]} wins ${gamesWon[matchWinner]}–${gamesWon[1 - matchWinner]}`
  else if (deuce && a === b) status = 'Deuce'
  else if (deuce) status = `Advantage ${names[a > b ? 0 : 1]}`

  return (
    <div className="sc-pp">
      <PlayersBar data={data} onChange={onChange} min={2} max={2} locked />

      <div className="sc-pp-meta">
        <span className="nt-label">
          Game {Math.min(gi + 1, pp.bestOf)} · Best of {pp.bestOf}
        </span>
        <span className="nt-label" data-testid="pp-games">
          Games {gamesWon[0]}–{gamesWon[1]}
        </span>
      </div>

      <div className="sc-pp-court">
        {([0, 1] as const).map((who) => (
          <button
            key={who}
            type="button"
            className={'sc-pp-side' + (matchWinner === who ? ' won' : '')}
            disabled={matchWinner !== null}
            aria-label={`Point to ${names[who]}`}
            onClick={() => point(who)}
          >
            <span className="sc-name">{names[who]}</span>
            <span className="sc-pp-points" data-testid={`pp-points-${who}`}>
              {who === 0 ? a : b}
            </span>
            <span className={'sc-serve' + (matchWinner === null && serving === who ? ' on' : '')} data-testid={`pp-serve-${who}`}>
              {matchWinner === null && serving === who ? '● Serving' : ' '}
            </span>
          </button>
        ))}
      </div>

      <p className="sc-status" data-testid="pp-status">
        {status || ' '}
      </p>

      {scores.length > 1 || (scores.length === 1 && gameWinner(scores[0]) !== null) ? (
        <p className="sc-pp-games" aria-label="Game scores">
          {scores
            .filter((s) => gameWinner(s) !== null)
            .map((s, i) => (
              <span key={i}>
                {s[0]}–{s[1]}
              </span>
            ))}
        </p>
      ) : null}

      <div className="nt-actions">
        <button type="button" onClick={undo} disabled={!started}>
          Undo point
        </button>
        <button type="button" onClick={newMatch}>
          New match
        </button>
      </div>

      {!started && (
        <div className="sc-settings">
          <Choice
            label="Match"
            value={pp.bestOf}
            options={[1, 3, 5, 7].map((n) => ({ value: n as 1 | 3 | 5 | 7, label: n === 1 ? '1 game' : `Best of ${n}` }))}
            onChange={(bestOf) => set({ ...pp, bestOf })}
          />
          <Choice
            label="First serve"
            value={pp.firstServer}
            options={[
              { value: 0 as const, label: names[0] },
              { value: 1 as const, label: names[1] },
            ]}
            onChange={(firstServer) => set({ ...pp, firstServer })}
          />
          <p className="sc-rules">First to 11, win by 2. Serve swaps every 2 points, and every point from 10–10. First to {need} game{need > 1 ? 's' : ''} wins.</p>
        </div>
      )}

      {pp.history.length > 0 && (
        <section aria-label="Past matches">
          <div className="nt-section-head">
            <span className="nt-label">Past matches</span>
          </div>
          <ul className="nt-rows">
            {pp.history.map((h) => (
              <li key={h.id}>
                <div className="nt-row">
                  <span className="nt-entry-date">{format(h.date, 'd MMM', { locale: enAU })}</span>
                  <span className="nt-row-text">
                    <span className="nt-row-title">{h.winner} won</span>
                    <span className="nt-row-sub">{h.scores.map((s) => `${s[0]}–${s[1]}`).join(' · ')}</span>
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
