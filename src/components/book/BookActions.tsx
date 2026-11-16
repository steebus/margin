import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { useMutation } from 'convex/react'
import { AnimatePresence, motion } from 'motion/react'
import { BookOpen, X } from 'lucide-react'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useSheet } from '../../lib/sheet'
import { errorText, type Book } from '../../lib/books'
import { useLongPress } from '../../lib/longPress'
import { useQuery } from 'convex-helpers/react/cache/hooks'
import { api } from '../../../convex/_generated/api'
import { Thumb } from '../thumb/Thumb'
import { CoverControls } from './CoverControls'
import { GuideControls } from './GuideControls'
import { ProgressForm } from './ProgressForm'
import { QuickActions } from './QuickActions'

const OpenActions = createContext<(book: Book) => void>(() => {})

/** Hold a book anywhere to get what you do with it. */
export const useBookHold = (book: Book) => useLongPress(useContext(OpenActions).bind(null, book))
/** Opens the same sheet from a button, for the book page. */
export const useOpenBookActions = () => useContext(OpenActions)

function Sheet({ book, onClose, onLogged }: { book: Book; onClose: () => void; onLogged: (label: string) => void }) {
  const { ref, close } = useSheet(onClose)
  const [logging, setLogging] = useState(false)
  // The guide and the picture, which the shelf's list of books doesn't carry.
  const found = useQuery(api.library.bookBySlug, { slug: book.slug })
  const onPage = useRouterState({ select: st => st.location.pathname }) === `/books/${book.slug}`

  // Esc, Back and a tap outside close it natively (lib/sheet); it slides away in CSS before it's unmounted.
  return (
    <dialog ref={ref} className="sheet" aria-labelledby="sheet-title">
      <div className="sheet-body">
        <header className="sheet-head">
          <Thumb book={book} marks={false} />
          <div className="sheet-head-text">
            <h2 id="sheet-title" className="selected-title">{book.title}</h2>
            <p className="where">{book.author}</p>
            {(book.status === 'reading' || book.status === 'paused') && <p className="pct">{book.percent}%</p>}
          </div>
          <button type="button" className="theme-toggle" aria-label="Close" onClick={close}><X aria-hidden="true" strokeWidth={2.25} /></button>
        </header>
        <QuickActions book={book} logging={logging} onLog={() => setLogging(!logging)} />
        {logging && book.status !== 'read' && <ProgressForm book={book} onSaved={label => { close(); onLogged(label) }} />}
        {!onPage && <Link to="/books/$bookSlug" params={{ bookSlug: book.slug }} className="btn"><BookOpen aria-hidden="true" strokeWidth={2.25} />Open the book</Link>}
        {found && (
          <>
            <details className="sheet-more">
              <summary>Guide</summary>
              <GuideControls readId={book.readId} guide={found.guide} />
            </details>
            <details className="sheet-more">
              <summary>Picture</summary>
              <CoverControls readId={book.readId} book={book} cover={found.cover} />
            </details>
            <details className="sheet-more">
              <summary>Delete</summary>
              <DeleteBook book={book} notes={found.entries.length} onPage={onPage} onDone={close} />
            </details>
          </>
        )}
      </div>
    </dialog>
  )
}

/** Deletes the book here and on Hardcover. Two taps, because it can't be undone. */
export function DeleteBook({ book, notes, onPage, onDone }: { book: Book; notes: number; onPage: boolean; onDone: () => void }) {
  const deleteBook = useMutation(api.library.deleteBook)
  const navigate = useNavigate()
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const go = async () => {
    setBusy(true)
    setError(null)
    try {
      await deleteBook({ readId: book.readId })
      onDone()
      if (onPage) void navigate({ to: '/shelves' })
    } catch (e) {
      setError(errorText(e, "It wasn't deleted. Check your connection and try again."))
      setBusy(false)
    }
  }
  return (
    <div className="stack">
      <p>Deletes {book.title} from Margin{notes ? `, with its ${notes} ${notes === 1 ? 'note' : 'notes'}` : ''}, and from Hardcover, journal and all. It can't be undone.</p>
      <div className="btn-row">
        {sure
          ? <button type="button" className="btn btn-solid" disabled={busy} onClick={() => void go()}>{busy ? 'Deleting…' : 'Delete it for good'}</button>
          : <button type="button" className="btn" onClick={() => setSure(true)}>Delete this book</button>}
        {sure && <button type="button" className="btn" disabled={busy} onClick={() => setSure(false)}>Keep it</button>}
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

export function BookActionsProvider({ children }: { children: ReactNode }) {
  const [book, setBook] = useState<Book | null>(null)
  const [logged, setLogged] = useState<string | null>(null)
  const path = useRouterState({ select: s => s.location.href })

  // Any action that goes somewhere closes the sheet behind it.
  useEffect(() => setBook(null), [path])

  useEffect(() => {
    if (!logged) return
    const timer = setTimeout(() => setLogged(null), 1800)
    return () => clearTimeout(timer)
  }, [logged])

  return (
    <OpenActions.Provider value={setBook}>
      {children}
      {book && <Sheet key={book.readId} book={book} onClose={() => setBook(null)} onLogged={setLogged} />}
      <AnimatePresence>
        {logged && (
          <motion.p
            className="stamp stamp-float"
            role="status"
            initial={{ scale: 1.9, rotate: -14, opacity: 0 }}
            animate={{ scale: 1, rotate: -5, opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 800, damping: 26 }}
          >
            Logged: {logged}
          </motion.p>
        )}
      </AnimatePresence>
    </OpenActions.Provider>
  )
}
