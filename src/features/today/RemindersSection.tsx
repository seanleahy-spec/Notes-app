import { useState } from 'react'
import type { Reminder } from '../../db/db'
import {
  addReminder,
  EVERY_DAY,
  isDoneOn,
  isDueOn,
  removeReminder,
  scheduleLabel,
  streak,
  toggleReminder,
  updateReminder,
  useReminders,
} from './remindersRepo'

/** Weekday toggles, Monday first. Values are Date.getDay() numbers. */
const DAYS = [
  { day: 1, letter: 'M', name: 'Monday' },
  { day: 2, letter: 'T', name: 'Tuesday' },
  { day: 3, letter: 'W', name: 'Wednesday' },
  { day: 4, letter: 'T', name: 'Thursday' },
  { day: 5, letter: 'F', name: 'Friday' },
  { day: 6, letter: 'S', name: 'Saturday' },
  { day: 0, letter: 'S', name: 'Sunday' },
]

function DayPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  return (
    <div className="rem-days" role="group" aria-label="Repeat on">
      {DAYS.map((d) => {
        const on = value.includes(d.day)
        return (
          <button
            key={d.day}
            type="button"
            className={'rem-day' + (on ? ' on' : '')}
            aria-pressed={on}
            aria-label={d.name}
            onClick={() => onChange(on ? value.filter((x) => x !== d.day) : [...value, d.day])}
          >
            {d.letter}
          </button>
        )
      })}
    </div>
  )
}

/** Repeating reminders: shown on their days, ticked off per day, with a streak. */
export function RemindersSection({ todayKey, readOnly = false }: { todayKey: string; readOnly?: boolean }) {
  const reminders = useReminders()
  const [adding, setAdding] = useState(false)
  const [text, setText] = useState('')
  const [days, setDays] = useState<number[]>(EVERY_DAY)
  const [open, setOpen] = useState<string | null>(null)
  const [showOthers, setShowOthers] = useState(false)

  const due = reminders?.filter((r) => isDueOn(r, todayKey)) ?? []
  const others = reminders?.filter((r) => !isDueOn(r, todayKey)) ?? []
  const left = due.filter((r) => !isDoneOn(r, todayKey)).length

  const add = async () => {
    const value = text
    const weekdays = days
    setText('')
    setDays(EVERY_DAY)
    setAdding(false)
    await addReminder(value, weekdays)
  }

  const row = (r: Reminder, isDue: boolean) => {
    const done = isDue && isDoneOn(r, todayKey)
    const s = streak(r, todayKey)
    const isOpen = open === r.id
    return (
      <li key={r.id} className={(done ? 'done ' : '') + (isDue ? '' : 'not-today ') + (isOpen ? 'open' : '')}>
        <div className="rem-row">
          {isDue ? (
            <button
              type="button"
              role="checkbox"
              aria-checked={done}
              aria-label={`Mark ${r.text} ${done ? 'not done' : 'done'} today`}
              className={'today-check' + (done ? ' on' : '')}
              onClick={() => toggleReminder(r.id, todayKey)}
            />
          ) : (
            <span className="rem-dash" aria-hidden="true" />
          )}
          <button
            type="button"
            className="rem-text"
            aria-expanded={isOpen}
            disabled={readOnly}
            onClick={() => setOpen(isOpen ? null : r.id)}
          >
            <span className="rem-title">{r.text}</span>
            <span className="rem-sub">
              {scheduleLabel(r.weekdays)}
              {s >= 2 && <span className="rem-streak"> · {s} days in a row</span>}
            </span>
          </button>
        </div>
        {isOpen && (
          <div className="rem-edit">
            <input
              className="rem-input"
              aria-label="Reminder"
              defaultValue={r.text}
              onBlur={(e) => {
                const v = e.target.value.trim()
                if (v && v !== r.text) void updateReminder(r.id, { text: v })
                else if (!v) e.target.value = r.text
              }}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            />
            <DayPicker value={r.weekdays} onChange={(weekdays) => weekdays.length && updateReminder(r.id, { weekdays })} />
            <button type="button" className="today-link destructive" onClick={() => removeReminder(r.id)}>
              Delete reminder
            </button>
          </div>
        )}
      </li>
    )
  }

  return (
    <section className="today-section" aria-label="Reminders">
      <div className="today-section-head">
        <h2>Reminders{due.length ? ` (${left} left)` : ''}</h2>
        {!readOnly && (
          <button type="button" className="today-link" onClick={() => setAdding((a) => !a)}>
            {adding ? 'Cancel' : '+ Add'}
          </button>
        )}
      </div>

      {adding && (
        <div className="rem-form">
          <input
            className="rem-input"
            placeholder="e.g. Work out, Drink water"
            aria-label="New reminder"
            value={text}
            autoFocus
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && add()}
          />
          <DayPicker value={days} onChange={setDays} />
          <div className="rem-form-foot">
            <span className="rem-sub">{days.length ? scheduleLabel(days) : 'Pick at least one day'}</span>
            <button type="button" className="today-link strong" disabled={!text.trim() || !days.length} onClick={add}>
              Add reminder
            </button>
          </div>
        </div>
      )}

      {reminders && reminders.length === 0 && !adding && (
        <p className="today-empty">{readOnly ? 'No reminders' : 'No reminders. Add things you do regularly.'}</p>
      )}
      {reminders && reminders.length > 0 && due.length === 0 && <p className="today-empty">No reminders today</p>}
      <ul className="rem-list">{due.map((r) => row(r, true))}</ul>

      {others.length > 0 && !readOnly && (
        <>
          <button type="button" className="rem-others" aria-expanded={showOthers} onClick={() => setShowOthers((v) => !v)}>
            Not today ({others.length})
          </button>
          {showOthers && <ul className="rem-list">{others.map((r) => row(r, false))}</ul>}
        </>
      )}
    </section>
  )
}

