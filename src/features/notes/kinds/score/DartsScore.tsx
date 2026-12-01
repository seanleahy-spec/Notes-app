import { format } from 'date-fns'
import { enAU } from 'date-fns/locale'
import { useState } from 'react'
import { useDialogs } from '../../../../components/dialogs'
import { newId } from '../../../../db/db'
import type { BodyProps, DartsState, DartsTurn, ScoreData } from '../types'
import { Choice, PlayersBar } from './common'

/*
 * x01 darts (501 / 301):
 *  - everyone starts on 501 (or 301) and subtracts each visit (3 darts, max 180)
 *  - double-out: the final dart must be a double or the bull
 *  - a visit is a BUST (scores nothing) if it goes below 0, leaves exactly 1
 *    (with double-out), or reaches 0 without a double
 *  - first to the set number of legs wins; the starting thrower alternates each leg
 */
const IMPOSSIBLE = new Set([163, 166, 169, 172, 173, 175, 176, 178, 179])
const QUICK = [26, 41, 45, 60, 81, 85, 100, 140, 180]

export const newDarts = (): DartsState => ({ start: 501, doubleOut: true, legsToWin: 1, legs: [{ starter: 0, turns: [] }], history: [] })

export function dartsState(d: DartsState, players: number) {
  const legWins = Array(players).fill(0)
  let remaining = Array(players).fill(d.start)
  d.legs.forEach((leg, li) => {
    const rem = Array(players).fill(d.start)
    for (const t of leg.turns) if (!t.bust && t.player < players) rem[t.player] -= t.score
    const winner = rem.findIndex((r) => r === 0)
    if (winner >= 0 && li < d.legs.length - 1) legWins[winner]++
    if (li === d.legs.length - 1) {
      remaining = rem
      if (winner >= 0) legWins[winner]++
    }
  })
  const current = d.legs[d.legs.length - 1]
  const legOver = remaining.some((r) => r === 0)
  const matchWinner = legWins.findIndex((w) => w >= d.legsToWin)
  const toThrow = (current.starter + current.turns.length) % players
  // 3-dart average over the whole match (busts count as 0).
  const all = d.legs.flatMap((l) => l.turns)
  const averages = Array.from({ length: players }, (_, p) => {
    const mine = all.filter((t) => t.player === p)
    return mine.length ? mine.reduce((s, t) => s + (t.bust ? 0 : t.score), 0) / mine.length : 0
  })
  return { remaining, legWins, legOver, matchWinner: matchWinner >= 0 ? matchWinner : null, toThrow, averages }
}

export function DartsScore({ data, onChange }: BodyProps<ScoreData>) {
  const { confirm, alert } = useDialogs()
  const d = data.darts ?? newDarts()
  const n = data.players.length
  const set = (next: DartsState) => onChange({ ...data, darts: next })
  const [entry, setEntry] = useState('')
  const s = dartsState(d, n)
  const started = d.legs.some((l) => l.turns.length > 0)
  const leg = d.legs[d.legs.length - 1]
  const thrower = data.players[s.toThrow]

  const submit = async (raw: string) => {
    if (s.matchWinner !== null) return
    const value = Number(raw)
    if (raw.trim() === '' || !Number.isInteger(value) || value < 0 || value > 180 || IMPOSSIBLE.has(value)) {
      await alert({ title: 'Not a possible score', message: 'Enter the total of the 3 darts (0–180). Some totals like 179 can’t be scored.' })
      return
    }
    setEntry('')
    const before = s.remaining[s.toThrow]
    const after = before - value
    let bust = after < 0 || (d.doubleOut && after === 1)
    if (!bust && after === 0 && d.doubleOut) {
      bust = !(await confirm({
        title: 'Checkout?',
        message: `Did ${thrower.name} finish on a double (or the bull)?`,
        confirmLabel: 'Yes, a double',
        cancelLabel: 'No, bust',
      }))
    }
    const turn: DartsTurn = { player: s.toThrow, score: value, bust }
    const legs = d.legs.map((l, i) => (i === d.legs.length - 1 ? { ...l, turns: [...l.turns, turn] } : l))
    const next = { ...d, legs }
    const ns = dartsState(next, n)
    // Leg finished and match still going: start the next leg with the other thrower.
    if (ns.legOver && ns.matchWinner === null) next.legs = [...legs, { starter: (leg.starter + 1) % n, turns: [] }]
    set(next)
  }

  const undo = () => {
    const legs = d.legs.map((l) => ({ ...l, turns: [...l.turns] }))
    if (legs[legs.length - 1].turns.length === 0 && legs.length > 1) legs.pop()
    legs[legs.length - 1].turns.pop()
    set({ ...d, legs })
  }

  const newMatch = async () => {
    if (s.matchWinner === null && started && !(await confirm({ title: 'Start a New Match?', message: 'The current scores will be cleared.', confirmLabel: 'New Match' })))
      return
    const history =
      s.matchWinner !== null
        ? [{ id: newId(), date: Date.now(), winner: data.players[s.matchWinner].name, legs: s.legWins }, ...d.history]
        : d.history
    set({ ...d, legs: [{ starter: 0, turns: [] }], history })
  }

  const legTurns = [...leg.turns].reverse()

  return (
    <div className="sc-darts">
      <PlayersBar data={data} onChange={onChange} min={2} max={4} locked={started} />

      <div className="sc-darts-meta">
        <span className="nt-label">
          {d.start} · {d.doubleOut ? 'Double out' : 'Straight out'}
        </span>
        <span className="nt-label">
          Leg {d.legs.length} · First to {d.legsToWin}
        </span>
      </div>

      <ul className="sc-darts-players">
        {data.players.map((p, i) => (
          <li key={p.id} className={(s.matchWinner === null && i === s.toThrow ? 'throwing ' : '') + (s.matchWinner === i ? 'won' : '')}>
            <span className="sc-darts-name">
              <span className="sc-name">{p.name}</span>
              <span className="sc-sub">
                {s.matchWinner === i ? 'Winner' : s.matchWinner === null && i === s.toThrow ? 'To throw' : ' '}
              </span>
            </span>
            <span className="sc-darts-stat">
              <i>Legs</i>
              {s.legWins[i]}
            </span>
            <span className="sc-darts-stat">
              <i>Avg</i>
              {s.averages[i].toFixed(1)}
            </span>
            <span className="sc-darts-left" data-testid={`darts-left-${p.name}`}>
              {s.remaining[i]}
            </span>
          </li>
        ))}
      </ul>

      {s.matchWinner === null ? (
        <>
          <div className="sc-darts-entry">
            <input
              inputMode="numeric"
              placeholder={`${thrower?.name ?? ''}'s 3 darts`}
              aria-label="Score for this turn"
              value={entry}
              onChange={(e) => setEntry(e.target.value.replace(/\D/g, '').slice(0, 3))}
              onKeyDown={(e) => e.key === 'Enter' && submit(entry)}
            />
            <button type="button" className="nt-link strong" onClick={() => submit(entry)} disabled={entry === ''}>
              Enter
            </button>
          </div>
          <div className="sc-quick" aria-label="Quick scores">
            {QUICK.map((q) => (
              <button key={q} type="button" onClick={() => submit(String(q))}>
                {q}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p className="sc-status" data-testid="darts-status">
          {data.players[s.matchWinner].name} wins {s.legWins[s.matchWinner]}–{Math.max(...s.legWins.filter((_, i) => i !== s.matchWinner))}
        </p>
      )}

      <div className="nt-actions">
        <button type="button" onClick={undo} disabled={!started}>
          Undo turn
        </button>
        <button type="button" onClick={newMatch}>
          New match
        </button>
      </div>

      {!started && (
        <div className="sc-settings">
          <Choice label="Start" value={d.start} options={[{ value: 501 as const, label: '501' }, { value: 301 as const, label: '301' }]} onChange={(start) => set({ ...d, start })} />
          <Choice
            label="Finish"
            value={d.doubleOut}
            options={[
              { value: true, label: 'Double out' },
              { value: false, label: 'Straight out' },
            ]}
            onChange={(doubleOut) => set({ ...d, doubleOut })}
          />
          <Choice label="Legs to win" value={d.legsToWin} options={[1, 2, 3, 5].map((v) => ({ value: v, label: String(v) }))} onChange={(legsToWin) => set({ ...d, legsToWin })} />
          <p className="sc-rules">
            Enter each turn’s 3-dart total. A turn that goes below 0{d.doubleOut ? ', leaves 1, or finishes without a double' : ''} is a bust and scores nothing.
          </p>
        </div>
      )}

      {legTurns.length > 0 && (
        <section aria-label="This leg">
          <div className="nt-section-head">
            <span className="nt-label">This leg</span>
          </div>
          <ul className="sc-turns">
            {legTurns.map((t, i) => (
              <li key={legTurns.length - i} className={t.bust ? 'bust' : ''}>
                <span>{data.players[t.player]?.name}</span>
                <span>{t.bust ? `${t.score} · Bust` : t.score}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {d.history.length > 0 && (
        <section aria-label="Past matches">
          <div className="nt-section-head">
            <span className="nt-label">Past matches</span>
          </div>
          <ul className="nt-rows">
            {d.history.map((h) => (
              <li key={h.id}>
                <div className="nt-row">
                  <span className="nt-entry-date">{format(h.date, 'd MMM', { locale: enAU })}</span>
                  <span className="nt-row-text">
                    <span className="nt-row-title">{h.winner} won</span>
                    <span className="nt-row-sub">Legs {h.legs.join('–')}</span>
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
