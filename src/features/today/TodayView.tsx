import { format } from 'date-fns'
import { enAU } from 'date-fns/locale'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { XCircleFillIcon } from '../../components/Icons'
import { eventColorStyle } from '../calendar/colors'
import { todayKey } from '../calendar/dates'
import { timeRangeLabel, useEventsBetween } from '../calendar/eventsRepo'
import { RemindersSection } from './RemindersSection'
import { addTodo, clearDoneTodos, removeTodo, updateTodo, useTodos } from './todosRepo'
import './today.css'

/** Today's calendar + a running to-do list. Used by the launch pop-up and the Today tab. */
export function TodayView({ onLeave, readOnly = false }: { onLeave?: () => void; readOnly?: boolean }) {
  const navigate = useNavigate()
  const key = todayKey()
  const events = useEventsBetween(key, key)
  const todos = useTodos()
  const [draft, setDraft] = useState('')
  const now = new Date()

  const open = todos?.filter((t) => !t.done) ?? []
  const done = todos?.filter((t) => t.done) ?? []

  const add = async () => {
    // Clear the box first so anything typed while saving isn't wiped.
    const text = draft
    setDraft('')
    await addTodo(text)
  }
  const openCalendar = () => {
    onLeave?.()
    navigate(`/calendar?view=day&date=${key}`)
  }

  const todoRow = (t: { id: string; text: string; done: boolean }) => (
    <li key={t.id} className={t.done ? 'done' : ''}>
      <button
        type="button"
        role="checkbox"
        aria-checked={t.done}
        aria-label={`Mark ${t.text} ${t.done ? 'not done' : 'done'}`}
        className={'today-check' + (t.done ? ' on' : '')}
        onClick={() => updateTodo(t.id, { done: !t.done })}
      />
      {readOnly ? (
        <span className="today-todo-text">{t.text}</span>
      ) : (
      <input
        className="today-todo-text"
        aria-label="To-do"
        defaultValue={t.text}
        onBlur={(e) => {
          const v = e.target.value.trim()
          if (v && v !== t.text) void updateTodo(t.id, { text: v })
          else if (!v) e.target.value = t.text
        }}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      )}
      {!readOnly && (
        <button type="button" className="today-x" aria-label={`Remove ${t.text}`} onClick={() => removeTodo(t.id)}>
          <XCircleFillIcon size={16} />
        </button>
      )}
    </li>
  )

  return (
    <div className="today">
      <header className="today-head">
        <p className="today-weekday">{format(now, 'EEEE', { locale: enAU })}</p>
        <h1 className="today-date">{format(now, 'd MMMM', { locale: enAU })}</h1>
      </header>

      <section className="today-section" aria-label="On the calendar">
        <div className="today-section-head">
          <h2>On the calendar</h2>
          <button type="button" className="today-link" onClick={openCalendar}>
            Open
          </button>
        </div>
        {events && events.length === 0 && <p className="today-empty">Nothing on today</p>}
        <ul className="today-events">
          {events?.map((e) => (
            <li key={e.key}>
              <button type="button" className="today-event" style={eventColorStyle(e.color)} onClick={openCalendar}>
                <span className="today-event-dot" />
                <span className="today-event-title">{e.title}</span>
                <span className="today-event-time">{timeRangeLabel(e)}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="today-section" aria-label="To do">
        <div className="today-section-head">
          <h2>To do{open.length ? ` (${open.length})` : ''}</h2>
          {done.length > 0 && !readOnly && (
            <button type="button" className="today-link" onClick={() => clearDoneTodos()}>
              Clear done
            </button>
          )}
        </div>
        {!readOnly && (
        <div className="today-add">
          <input
            placeholder="Message someone back, buy something…"
            aria-label="Add a to-do"
            value={draft}
            enterKeyHint="done"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && add()}
          />
          <button type="button" className="today-link" disabled={!draft.trim()} onClick={add}>
            Add
          </button>
        </div>
        )}
        {todos && todos.length === 0 && (
          <p className="today-empty">{readOnly ? 'Nothing to do' : 'Nothing to do. Add something above.'}</p>
        )}
        <ul className="today-todos">
          {open.map(todoRow)}
          {done.map(todoRow)}
        </ul>
      </section>

      <RemindersSection todayKey={key} readOnly={readOnly} />
    </div>
  )
}
