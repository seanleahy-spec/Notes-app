import { format } from 'date-fns'
import { enAU } from 'date-fns/locale'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ActionMenu } from '../../components/ActionMenu'
import { useDialogs } from '../../components/dialogs'
import { ChevronLeftIcon, EllipsisCircleIcon, PlusIcon } from '../../components/Icons'
import { primeKeyboard } from '../../components/keyboard'
import { NavBar } from '../../components/NavBar'
import { SwipeRow } from '../../components/SwipeRow'
import { kindOf, NOTE_KINDS } from '../notes/kinds/registry'
import type { NoteType } from '../notes/kinds/types'
import { createNote, notePreview, noteTitle } from '../notes/notesRepo'
import { createBoard } from '../whiteboards/boardsRepo'
import { deleteFolder, moveBoard, moveNote, renameFolder, useFolder, useFolderContents, usePickFolder } from './foldersRepo'
import './folders.css'

/** A folder's notes and whiteboards together. Used by both the Notes and Whiteboards tabs. */
export function FolderView({ base }: { base: '/notes' | '/whiteboards' }) {
  const { folderId } = useParams()
  const folder = useFolder(folderId)
  const contents = useFolderContents(folderId)
  const navigate = useNavigate()
  const { choose, prompt, confirm } = useDialogs()
  const pickFolder = usePickFolder()
  const [openRow, setOpenRow] = useState<string | null>(null)
  const backLabel = base === '/notes' ? 'Notes' : 'Boards'

  if (folder === undefined && contents === undefined) return <div className="page theme-minimal" />
  if (!folder || !folderId) {
    return (
      <div className="page theme-minimal">
        <NavBar left={<BackButton label={backLabel} onClick={() => navigate(base)} />} />
        <div className="notes-empty">
          <p>This folder no longer exists</p>
        </div>
      </div>
    )
  }

  const add = async () => {
    const choice = await choose({
      title: `New in ${folder.name}`,
      options: [...NOTE_KINDS.map((k) => ({ label: k.label, value: k.type })), { label: 'Whiteboard', value: 'board' }],
    })
    if (!choice) return
    if (choice === 'board') {
      const id = await createBoard(folderId)
      navigate(`/whiteboards/${id}`)
    } else {
      primeKeyboard()
      const id = await createNote(choice as NoteType, folderId)
      navigate(`/notes/${id}`, { state: { isNew: true } })
    }
  }
  const rename = async () => {
    const name = await prompt({ title: 'Rename Folder', initialValue: folder.name, confirmLabel: 'Save' })
    if (name?.trim()) await renameFolder(folder.id, name)
  }
  const remove = async () => {
    const ok = await confirm({
      title: `Delete “${folder.name}”?`,
      message: 'Only the folder is deleted. Its notes and whiteboards move back out to your lists.',
      confirmLabel: 'Delete Folder',
      destructive: true,
    })
    if (!ok) return
    await deleteFolder(folder.id)
    navigate(base)
  }
  const move = async (kind: 'note' | 'board', id: string) => {
    const target = await pickFolder(folderId)
    if (target === undefined) return
    if (kind === 'note') await moveNote(id, target)
    else await moveBoard(id, target)
  }

  const empty = contents && contents.notes.length === 0 && contents.boards.length === 0

  return (
    <div className="page theme-minimal folder-page">
      <NavBar
        left={<BackButton label={backLabel} onClick={() => navigate(base)} />}
        right={
          <>
            <button type="button" className="icon-button" aria-label="Add to folder" onClick={add}>
              <PlusIcon size={24} />
            </button>
            <ActionMenu
              label="Folder options"
              trigger={<EllipsisCircleIcon size={22} />}
              items={[
                { label: 'Rename Folder', onSelect: rename },
                { label: 'Delete Folder', destructive: true, onSelect: remove },
              ]}
            />
          </>
        }
      />
      <div className="page-scroll">
        <p className="folder-kicker">Folder</p>
        <h1 className="folder-title">{folder.name}</h1>
        {empty && (
          <div className="notes-empty">
            <p>Empty folder</p>
            <button type="button" className="notes-empty-button" onClick={add}>
              Add something
            </button>
          </div>
        )}
        <ul className="notes-rows">
          {contents?.notes.map((n) => {
            const kind = kindOf(n.type)
            return (
              <li key={n.id}>
                <SwipeRow
                  open={openRow === n.id}
                  onOpenChange={(o) => setOpenRow(o ? n.id : null)}
                  actions={[{ label: 'Move', color: 'var(--swipe-gray)', onSelect: () => move('note', n.id) }]}
                >
                  <Link to={`/notes/${n.id}`} className="note-row">
                    <span className="note-row-top">
                      <span className="note-row-title">{noteTitle(n)}</span>
                      <span className="note-row-date">
                        <span className="note-row-kind">{kind.label} · </span>
                        {format(n.updatedAt, 'd MMM', { locale: enAU })}
                      </span>
                    </span>
                    <span className="note-row-preview">{notePreview(n)}</span>
                  </Link>
                </SwipeRow>
              </li>
            )
          })}
          {contents?.boards.map((b) => (
            <li key={b.id}>
              <SwipeRow
                open={openRow === b.id}
                onOpenChange={(o) => setOpenRow(o ? b.id : null)}
                actions={[{ label: 'Move', color: 'var(--swipe-gray)', onSelect: () => move('board', b.id) }]}
              >
                <Link to={`/whiteboards/${b.id}`} className="note-row">
                  <span className="note-row-top">
                    <span className="note-row-title">{b.name}</span>
                    <span className="note-row-date">
                      <span className="note-row-kind">Whiteboard · </span>
                      {format(b.updatedAt, 'd MMM', { locale: enAU })}
                    </span>
                  </span>
                  <span className="note-row-preview">
                    {b.elements.length} item{b.elements.length === 1 ? '' : 's'}
                  </span>
                </Link>
              </SwipeRow>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function BackButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="back-button" onClick={onClick}>
      <ChevronLeftIcon size={18} />
      <span>{label}</span>
    </button>
  )
}
