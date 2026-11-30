import { useLiveQuery } from 'dexie-react-hooks'
import { db, newId, type Todo } from '../../db/db'

/** To-dos, oldest first (so new ones go to the bottom of the list). */
export function useTodos(): Todo[] | undefined {
  return useLiveQuery(() => db.todos.orderBy('createdAt').toArray(), [])
}

export async function addTodo(text: string) {
  const clean = text.trim()
  if (!clean) return
  // Always later than the newest existing to-do, so the order is stable even
  // if two are added within the same millisecond (or the clock goes backwards).
  const last = await db.todos.orderBy('createdAt').last()
  const createdAt = Math.max(Date.now(), (last?.createdAt ?? 0) + 1)
  await db.todos.add({ id: newId(), text: clean, done: false, createdAt })
}

export const updateTodo = (id: string, patch: Partial<Pick<Todo, 'text' | 'done'>>) => db.todos.update(id, patch)
export const removeTodo = (id: string) => db.todos.delete(id)

export async function clearDoneTodos() {
  const done = await db.todos.filter((t) => t.done).primaryKeys()
  await db.todos.bulkDelete(done)
}
