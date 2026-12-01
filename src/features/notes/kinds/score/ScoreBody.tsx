import type { BodyProps, ScoreData, ScoreMode } from '../types'
import { DartsScore, newDarts } from './DartsScore'
import { GeneralScore } from './GeneralScore'
import { MiniGolfScore, newMiniGolf } from './MiniGolfScore'
import { newPingPong, PingPongScore } from './PingPongScore'
import { newTally, TallyScore } from './TallyScore'
import { ensurePlayers } from './common'

export const SCORE_MODES: { mode: ScoreMode; label: string; description: string }[] = [
  { mode: 'tally', label: 'Tally', description: 'Who won each game, e.g. pool. Tap the winner after every game.' },
  { mode: 'pingpong', label: 'Ping pong', description: 'Games to 11, win by 2, serve tracking, best of 1/3/5/7.' },
  { mode: 'darts', label: 'Darts', description: '501 or 301, double-out, busts, legs and averages.' },
  { mode: 'minigolf', label: 'Mini golf', description: 'Strokes per hole, 9 or 18 holes, optional stroke limit.' },
  { mode: 'general', label: 'General', description: 'Any game: points per round with running totals.' },
]

/** Scoreboard note: pick a type first, then the matching board. */
export function ScoreBody(props: BodyProps<ScoreData>) {
  const { data, onChange } = props
  const mode = data.mode === undefined ? 'general' : data.mode

  if (mode === null) {
    const pick = (m: ScoreMode) => {
      if (m === 'general') return onChange({ ...data, mode: m })
      if (m === 'tally') return onChange({ ...ensurePlayers(data, 2), mode: m, tally: newTally() })
      if (m === 'pingpong') return onChange({ ...ensurePlayers(data, 2), players: ensurePlayers(data, 2).players.slice(0, 2), mode: m, pingpong: newPingPong() })
      if (m === 'darts') return onChange({ ...ensurePlayers(data, 2), mode: m, darts: newDarts() })
      onChange({ ...ensurePlayers(data, 2), mode: m, minigolf: newMiniGolf(18) })
    }
    return (
      <div className="sc-chooser">
        <p className="nt-label">What are you keeping score of?</p>
        <ul className="kind-picker">
          {SCORE_MODES.map((m) => (
            <li key={m.mode}>
              <button type="button" className="kind-option" onClick={() => pick(m.mode)}>
                <span className="kind-text">
                  <span className="kind-label">{m.label}</span>
                  <span className="kind-desc">{m.description}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    )
  }
  if (mode === 'tally') return <TallyScore {...props} />
  if (mode === 'pingpong') return <PingPongScore {...props} />
  if (mode === 'darts') return <DartsScore {...props} />
  if (mode === 'minigolf') return <MiniGolfScore {...props} />
  return <GeneralScore {...props} />
}
