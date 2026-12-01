import { addDays, format } from 'date-fns'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, newId, type Reminder } from '../../db/db'
import { fromKey } from '../calendar/dates'

export const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]
const KEEP_DAYS = 400 // how much tick history to keep (for streaks)

export function useReminders(): Reminder[] | undefined {
  return useLiveQuery(() => db.reminders.orderBy('createdAt').toArray(), [])
}

export async function addReminder(text: string, weekdays: number[]) {
  const clean = text.trim()
  if (!clean || !weekdays.length) return
  const last = await db.reminders.orderBy('createdAt').last()
  const createdAt = Math.max(Date.now(), (last?.createdAt ?? 0) + 1)
  await db.reminders.add({ id: newId(), text: clean, weekdays: [...weekdays].sort(), doneDates: [], createdAt })
}

export const updateReminder = (id: string, patch: Partial<Pick<Reminder, 'text' | 'weekdays'>>) =>
  db.reminders.update(id, patch)

export const removeReminder = (id: string) => db.reminders.delete(id)

/** Ticks / unticks a reminder for the given day. */
export async function toggleReminder(id: string, dateKey: string) {
  await db.transaction('rw', db.reminders, async () => {
    const r = await db.reminders.get(id)
    if (!r) return
    const has = r.doneDates.includes(dateKey)
    const cutoff = format(addDays(fromKey(dateKey), -KEEP_DAYS), 'yyyy-MM-dd')
    const doneDates = has
      ? r.doneDates.filter((d) => d !== dateKey)
      : [...r.doneDates.filter((d) => d >= cutoff), dateKey]
    await db.reminders.update(id, { doneDates })
  })
}

export const isDueOn = (r: Reminder, dateKey: string) => r.weekdays.includes(fromKey(dateKey).getDay())
export const isDoneOn = (r: Reminder, dateKey: string) => r.doneDates.includes(dateKey)

/**
 * Consecutive scheduled days ticked off, counting back from today
 * (today only counts once ticked; days it isn't scheduled are skipped).
 */
export function streak(r: Reminder, todayKey: string): number {
  const done = new Set(r.doneDates)
  let count = 0
  let day = fromKey(todayKey)
  for (let i = 0; i < KEEP_DAYS; i++) {
    const key = format(day, 'yyyy-MM-dd')
    if (r.weekdays.includes(day.getDay())) {
      if (done.has(key)) count++
      else if (i > 0) break // a missed scheduled day ends the streak (today may still be pending)
    }
    day = addDays(day, -1)
  }
  return count
}

const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export function scheduleLabel(weekdays: number[]): string {
  if (weekdays.length === 7) return 'Every day'
  const sorted = [...weekdays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
  if (sorted.length === 5 && sorted.every((d) => d >= 1 && d <= 5)) return 'Weekdays'
  if (sorted.length === 2 && sorted.includes(0) && sorted.includes(6)) return 'Weekends'
  return sorted.map((d) => SHORT[d]).join(', ')
}
