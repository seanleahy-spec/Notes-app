import { Link } from 'react-router-dom'
import { useDialogs } from '../../components/dialogs'
import { ChevronRightIcon, FolderIcon } from '../../components/Icons'
import { createFolder, useFolders } from './foldersRepo'
import './folders.css'

/** "Folders" section shown at the top of the Notes and Whiteboards lists. */
export function FolderRows({ base }: { base: '/notes' | '/whiteboards' }) {
  const folders = useFolders()
  const { prompt } = useDialogs()

  const add = async () => {
    const name = await prompt({ title: 'New Folder', placeholder: 'Name', confirmLabel: 'Create' })
    if (name?.trim()) await createFolder(name)
  }

  return (
    <section className="folders" aria-label="Folders">
      <div className="folders-head">
        <h2>Folders</h2>
        <button type="button" className="folders-add" onClick={add}>
          + New
        </button>
      </div>
      {folders && folders.length > 0 && (
        <ul className="folders-list">
          {folders.map((f) => (
            <li key={f.id}>
              <Link to={`${base}/folder/${f.id}`} className="folder-row">
                <FolderIcon size={20} />
                <span className="folder-name">{f.name}</span>
                <span className="folder-count">{f.count}</span>
                <ChevronRightIcon size={14} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
