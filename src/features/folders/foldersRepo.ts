import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback } from 'react'
import { useDialogs } from '../../components/dialogs'
import { db, newId, type Folder, type Note, type Whiteboard } from '../../db/db'

/** All folders, A–Z, with how many items each holds. */
export function useFolders(): (Folder & { count: number })[] | undefined {
  return useLiveQuery(async () => {
    const [folders, notes, boards] = await Promise.all([db.folders.toArray(), db.notes.toArray(), db.whiteboards.toArray()])
    const counts = new Map<string, number>()
    for (const x of [...notes, ...boards]) if (x.folderId) counts.set(x.folderId, (counts.get(x.folderId) ?? 0) + 1)
    return folders
      .map((f) => ({ ...f, count: counts.get(f.id) ?? 0 }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
  }, [])
}

export function useFolder(id: string | undefined) {
  return useLiveQuery(() => (id ? db.folders.get(id) : undefined), [id])
}

/** Notes and whiteboards in a folder, most recently edited first. */
export function useFolderContents(folderId: string | undefined): { notes: Note[]; boards: Whiteboard[] } | undefined {
  return useLiveQuery(async () => {
    if (!folderId) return { notes: [], boards: [] }
    const [notes, boards] = await Promise.all([
      db.notes.filter((n) => n.folderId === folderId).toArray(),
      db.whiteboards.filter((b) => b.folderId === folderId).toArray(),
    ])
    return {
      notes: notes.sort((a, b) => b.updatedAt - a.updatedAt),
      boards: boards.sort((a, b) => b.updatedAt - a.updatedAt),
    }
  }, [folderId])
}

/** Ids of folders that exist (items pointing at a deleted folder count as top level). */
export function useFolderIds(): Set<string> | undefined {
  return useLiveQuery(async () => new Set(await db.folders.toCollection().primaryKeys()), [])
}

export async function createFolder(name: string): Promise<string> {
  const id = newId()
  await db.folders.add({ id, name: name.trim() || 'New Folder', createdAt: Date.now() })
  return id
}

export const renameFolder = (id: string, name: string) => db.folders.update(id, { name: name.trim() || 'Folder' })

/** Deletes the folder only; its notes and whiteboards move back to the top level. */
export async function deleteFolder(id: string) {
  await db.transaction('rw', db.folders, db.notes, db.whiteboards, async () => {
    await db.notes.where('id').anyOf(await db.notes.filter((n) => n.folderId === id).primaryKeys()).modify({ folderId: null })
    await db.whiteboards.where('id').anyOf(await db.whiteboards.filter((b) => b.folderId === id).primaryKeys()).modify({ folderId: null })
    await db.folders.delete(id)
  })
}

export const moveNote = (id: string, folderId: string | null) => db.notes.update(id, { folderId })
export const moveBoard = (id: string, folderId: string | null) => db.whiteboards.update(id, { folderId })

/**
 * Asks which folder to move something into.
 * Resolves to a folder id, null for "no folder", or undefined if cancelled.
 */
export function usePickFolder() {
  const { choose, prompt } = useDialogs()
  return useCallback(
    async (current: string | null | undefined): Promise<string | null | undefined> => {
      const folders = (await db.folders.toArray()).sort((a, b) => a.name.localeCompare(b.name))
      const choice = await choose({
        title: 'Move to Folder',
        options: [
          ...folders.filter((f) => f.id !== current).map((f) => ({ label: f.name, value: `f:${f.id}` })),
          ...(current ? [{ label: 'Remove from Folder', value: 'none' }] : []),
          { label: 'New Folder…', value: 'new' },
        ],
      })
      if (!choice) return undefined
      if (choice === 'none') return null
      if (choice === 'new') {
        const name = await prompt({ title: 'New Folder', placeholder: 'Name', confirmLabel: 'Create' })
        if (!name?.trim()) return undefined
        return createFolder(name)
      }
      return choice.slice(2)
    },
    [choose, prompt],
  )
}
