import { addYears, format } from 'date-fns'
import { enAU } from 'date-fns/locale'
import { useState } from 'react'
import { useDialogs } from '../../../components/dialogs'
import { XCircleFillIcon } from '../../../components/Icons'
import { newId } from '../../../db/db'
import { formatMoney, goalProgress, goalSaved } from './money'
import type { MoneyData, SavingsGoal } from './types'

const today = () => format(new Date(), 'yyyy-MM-dd')
const niceDate = (d: string) => format(new Date(d + 'T00:00:00'), 'd MMM yyyy', { locale: enAU })
const parseAmount = (s: string) => {
  const n = parseFloat(s.replace(/[^0-9.]/g, ''))
  return isNaN(n) ? null : n
}

function timeLeft(days: number): string {
  if (days <= 0) return 'Due today'
  if (days < 31) return `${days} day${days === 1 ? '' : 's'} left`
  const months = Math.round(days / 30.44)
  return `${months} month${months === 1 ? '' : 's'} left`
}

/** Savings goals: progress, what to put away each month/week, and whether you're on pace. */
export function MoneyGoals({ data, onChange }: { data: MoneyData; onChange: (d: MoneyData) => void }) {
  const { confirm } = useDialogs()
  const goals = data.goals ?? []
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const fmt = (n: number) => formatMoney(n, data.currency)
  const fmt0 = (n: number) =>
    new Intl.NumberFormat('en-AU', { style: 'currency', currency: data.currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(
      Math.ceil(n),
    )

  const setGoals = (next: SavingsGoal[]) => onChange({ ...data, goals: next })

  const save = (g: SavingsGoal) => {
    setGoals(goals.some((x) => x.id === g.id) ? goals.map((x) => (x.id === g.id ? g : x)) : [...goals, g])
    setEditing(null)
  }

  return (
    <section aria-label="Savings goals">
      <div className="nt-section-head">
        <span className="nt-label">Savings goals</span>
        <button type="button" className="nt-link" onClick={() => setEditing(editing === 'new' ? null : 'new')}>
          {editing === 'new' ? 'Cancel' : '+ Add'}
        </button>
      </div>
      {editing === 'new' && <GoalForm data={data} onSave={save} />}
      {goals.length === 0 && editing !== 'new' && <p className="nt-empty">No goals yet: e.g. save $10,000 by next year.</p>}

      {goals.map((g) => {
        const p = goalProgress(g, data)
        const counts = g.accountIds.length
          ? data.accounts.filter((a) => g.accountIds.includes(a.id)).map((a) => a.name).join(' + ') || 'No accounts'
          : 'Amounts you add here'
        let status: { text: string; tone: '' | 'good' | 'bad' }
        if (p.reached) status = { text: 'Goal reached', tone: 'good' }
        else if (p.overdue) status = { text: 'Past the date', tone: 'bad' }
        else if (p.versusPace >= -1) status = { text: p.versusPace > 1 ? `Ahead by ${fmt0(p.versusPace)}` : 'On track', tone: 'good' }
        else status = { text: `Behind by ${fmt0(-p.versusPace)}`, tone: 'bad' }

        return (
          <div key={g.id} className="nt-goal" data-testid="goal">
            <div className="nt-goal-head">
              <span className="nt-goal-name">{g.name}</span>
              <span className={`nt-goal-status ${status.tone}`} data-testid="goal-status">
                {status.text}
              </span>
            </div>
            <div className="nt-goal-amounts">
              <span className="nt-goal-saved" data-testid="goal-saved">
                {fmt(p.saved)}
              </span>
              <span className="nt-goal-target">of {fmt(g.target)}</span>
            </div>
            <div className="nt-goal-bar" aria-label={`${Math.round(p.percent)}% saved`}>
              <i style={{ width: `${p.percent}%` }} />
              {!p.reached && p.expected > 0 && (
                <b style={{ left: `${Math.min(100, (p.expected / g.target) * 100)}%` }} title="Where a steady pace would have you today" />
              )}
            </div>
            <div className="nt-goal-meta">
              <span>{Math.round(p.percent)}%</span>
              <span>
                By {niceDate(g.deadline)} · {timeLeft(p.daysLeft)}
              </span>
            </div>
            {!p.reached && !p.overdue && (
              <p className="nt-goal-plan" data-testid="goal-plan">
                Put away <strong>{fmt0(p.perMonth)} a month</strong> ({fmt0(p.perWeek)} a week) to get there.
              </p>
            )}
            <p className="nt-goal-counts">Counting: {counts}</p>

            {g.accountIds.length === 0 && (
              <ContributionForm
                currency={data.currency}
                onAdd={(amount, desc) =>
                  save({ ...g, contributions: [{ id: newId(), date: today(), desc, amount }, ...g.contributions] })
                }
              />
            )}
            {g.accountIds.length === 0 && g.contributions.length > 0 && (
              <ul className="nt-entries">
                {g.contributions.slice(0, 5).map((c) => (
                  <li key={c.id}>
                    <span className="nt-entry-date">{format(new Date(c.date + 'T00:00:00'), 'd MMM', { locale: enAU })}</span>
                    <span className="nt-entry-desc">{c.desc || (c.amount >= 0 ? 'Added' : 'Taken out')}</span>
                    <span className={'nt-entry-amt' + (c.amount < 0 ? ' neg' : '')}>
                      {c.amount >= 0 ? '+' : '−'}
                      {fmt(Math.abs(c.amount))}
                    </span>
                    <button
                      type="button"
                      className="nt-x"
                      aria-label="Delete contribution"
                      onClick={() => save({ ...g, contributions: g.contributions.filter((x) => x.id !== c.id) })}
                    >
                      <XCircleFillIcon size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="nt-goal-actions">
              <button type="button" className="nt-link" onClick={() => setEditing(editing === g.id ? null : g.id)}>
                {editing === g.id ? 'Cancel' : 'Edit'}
              </button>
              <button
                type="button"
                className="nt-link destructive"
                onClick={async () => {
                  if (await confirm({ title: `Delete “${g.name}”?`, confirmLabel: 'Delete', destructive: true }))
                    setGoals(goals.filter((x) => x.id !== g.id))
                }}
              >
                Delete
              </button>
            </div>
            {editing === g.id && <GoalForm data={data} goal={g} onSave={save} />}
          </div>
        )
      })}
    </section>
  )
}

function ContributionForm({ currency, onAdd }: { currency: string; onAdd: (amount: number, desc: string) => void }) {
  const [amount, setAmount] = useState('')
  const [dir, setDir] = useState<'in' | 'out'>('in')
  const value = parseAmount(amount)
  const add = () => {
    if (!value) return
    onAdd(dir === 'in' ? value : -value, '')
    setAmount('')
  }
  return (
    <div className="nt-entry-form">
      <div className="nt-toggle small" role="group" aria-label="Add or take out">
        <button type="button" aria-pressed={dir === 'in'} className={dir === 'in' ? 'on' : ''} onClick={() => setDir('in')}>
          Add
        </button>
        <button type="button" aria-pressed={dir === 'out'} className={dir === 'out' ? 'on' : ''} onClick={() => setDir('out')}>
          Take out
        </button>
      </div>
      <input
        className="nt-input amount"
        inputMode="decimal"
        placeholder="0.00"
        aria-label={`Amount (${currency})`}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && add()}
      />
      <button type="button" className="nt-link" disabled={!value} onClick={add}>
        Save
      </button>
    </div>
  )
}

function GoalForm({ data, goal, onSave }: { data: MoneyData; goal?: SavingsGoal; onSave: (g: SavingsGoal) => void }) {
  const [name, setName] = useState(goal?.name ?? '')
  const [target, setTarget] = useState(goal ? String(goal.target) : '')
  const [deadline, setDeadline] = useState(goal?.deadline ?? format(addYears(new Date(), 1), 'yyyy-MM-dd'))
  const [accountIds, setAccountIds] = useState<string[]>(goal?.accountIds ?? [])
  const value = parseAmount(target)

  const submit = () => {
    if (!value || !deadline) return
    const base: SavingsGoal = goal ?? {
      id: newId(),
      name: '',
      target: 0,
      deadline,
      startDate: today(),
      startAmount: 0,
      accountIds: [],
      contributions: [],
    }
    const next = { ...base, name: name.trim() || `Save ${formatMoney(value, data.currency)}`, target: value, deadline, accountIds }
    // A new goal's pace starts from what's already saved today.
    if (!goal) next.startAmount = goalSaved(next, data)
    onSave(next)
  }

  return (
    <div className="nt-goal-form">
      <input className="nt-input wide" placeholder="Name (e.g. House deposit)" aria-label="Goal name" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="nt-goal-form-row">
        <label className="nt-field">
          <span>Target</span>
          <input inputMode="decimal" placeholder="10000" aria-label="Target amount" value={target} onChange={(e) => setTarget(e.target.value)} />
        </label>
        <label className="nt-field">
          <span>By</span>
          <input type="date" aria-label="Target date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </label>
      </div>
      <div className="nt-label">What counts towards it</div>
      <div className="nt-chips">
        {data.accounts.map((a) => {
          const on = accountIds.includes(a.id)
          return (
            <button
              key={a.id}
              type="button"
              className={'nt-chip' + (on ? ' on' : '')}
              aria-pressed={on}
              onClick={() => setAccountIds(on ? accountIds.filter((x) => x !== a.id) : [...accountIds, a.id])}
            >
              {a.name}
            </button>
          )
        })}
        <button
          type="button"
          className={'nt-chip' + (accountIds.length === 0 ? ' on' : '')}
          aria-pressed={accountIds.length === 0}
          onClick={() => setAccountIds([])}
        >
          Amounts I add
        </button>
      </div>
      <button type="button" className="nt-link strong" disabled={!value || !deadline} onClick={submit}>
        {goal ? 'Save goal' : 'Add goal'}
      </button>
    </div>
  )
}
