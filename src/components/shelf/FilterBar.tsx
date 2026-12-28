import { ArrowLeft, BookOpen, CalendarCheck, Check, ChevronRight, Globe, PenLine, Plus, Rainbow, Search, Star, Tag, UserRound, UsersRound, X, type LucideIcon } from 'lucide-react'
import { useRef, useState, type KeyboardEvent } from 'react'
import type { Book } from '../../lib/books'
import {
  activeFilters, describeFilter, FILTER_GROUPS, FILTER_KEYS, filterOptions, FILTERS, formatPick, NO_FILTERS, parsePick,
  type FilterKey, type ShelfSearch,
} from '../../lib/shelf'
import { useSheet } from '../../lib/sheet'

const ICONS: Record<FilterKey, LucideIcon> = {
  finished: CalendarCheck, review: PenLine, rating: Star, genre: Tag, format: BookOpen,
  gender: UserRound, bipoc: UsersRound, lgbtq: Rainbow, country: Globe,
}
/** Past this many answers, there's a box to find one by typing. */
const FINDABLE = 10

type Props = { search: ShelfSearch; onChange: (patch: Partial<ShelfSearch>) => void; books: Book[] }

/**
 * The filters in force, each a chip that says what it does: tap it to change it, its cross to take it off. Add filter
 * asks what to filter by, then which. The panel for both is a sheet on a phone and hangs off its button on a wide
 * screen (styles/app.css, `.filter-sheet`).
 */
export function FilterBar({ search, onChange, books }: Props) {
  // The filter being changed, or 'add' for the list of them all.
  const [open, setOpen] = useState<FilterKey | 'add' | null>(null)
  const add = useRef<HTMLButtonElement>(null)
  const active = activeFilters(search)
  // Filters there when the page opened stay still; one put on now swings in like a tag on its string.
  const first = useRef(new Set(active))
  // A chip holds its place while it's being changed, even with nothing chosen, so the panel has something to hang from.
  const chips = FILTER_KEYS.filter(k => active.includes(k) || k === open)
  const remove = (key: FilterKey) => { first.current.delete(key); onChange({ [key]: undefined }) }

  return (
    <div className="filters" role="group" aria-label="Filters">
      <button ref={add} type="button" className="filter-add" data-anchor={open === 'add' || undefined} aria-haspopup="dialog" onClick={() => setOpen('add')}>
        <Plus aria-hidden="true" strokeWidth={2.5} />{active.length ? 'Filter' : 'Add a filter'}
      </button>
      {chips.map(key => (
        <span key={key} className="filter-chip" data-anchor={open === key || undefined} data-landed={!first.current.has(key) || undefined}>
          <button type="button" className="filter-chip-edit" aria-haspopup="dialog" onClick={() => setOpen(key)}>
            <span className="filter-chip-name">{FILTERS[key].label}</span> <span>{search[key] ? describeFilter(key, search[key]) : 'any'}</span>
          </button>
          <button type="button" className="filter-chip-off" aria-label={`Remove the ${FILTERS[key].label} filter`} onClick={() => { remove(key); add.current?.focus() }}>
            <X aria-hidden="true" strokeWidth={2.5} />
          </button>
        </span>
      ))}
      {active.length > 1 && (
        <button type="button" className="text-link filter-clear" onClick={() => { first.current.clear(); onChange(NO_FILTERS); add.current?.focus() }}>Clear all</button>
      )}
      {open && (
        <FilterSheet
          start={open === 'add' ? null : open}
          search={search}
          onChange={onChange}
          books={books}
          onClosed={() => {
            // The browser gives focus back to what opened it, unless that chip is about to go with its filter.
            if (open !== 'add' && !search[open]) add.current?.focus()
            setOpen(null)
          }}
        />
      )}
    </div>
  )
}

/** Focus without the scroll that comes with it: the page would jump to meet a panel that's already in view. */
const focusStill = (el: HTMLElement | null) => el?.focus({ preventScroll: true })

/** Up and Down walk the list, as they would in a menu. Tab still works. */
function walk(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
  const rows = [...e.currentTarget.querySelectorAll<HTMLElement>('.filter-row')]
  if (!rows.length) return
  e.preventDefault()
  const at = rows.indexOf(document.activeElement as HTMLElement)
  const next = e.key === 'ArrowDown' ? at + 1 : at < 0 ? rows.length - 1 : at - 1
  rows[(next + rows.length) % rows.length].focus()
}

function FilterSheet({ start, search, onChange, books, onClosed }: Props & { start: FilterKey | null; onClosed: () => void }) {
  const { ref, close } = useSheet(onClosed)
  const [key, setKey] = useState(start)
  return (
    <dialog ref={ref} className="sheet filter-sheet" aria-labelledby="filter-title" onKeyDown={walk}>
      {key
        ? <Answers key={key} filter={key} search={search} onChange={onChange} books={books} onBack={start ? undefined : () => setKey(null)} close={close} />
        : (
          <div className="sheet-body">
            <header className="filter-head">
              <h2 id="filter-title" className="filter-title">Filter by</h2>
              <button type="button" className="filter-close" aria-label="Close" onClick={close}><X aria-hidden="true" strokeWidth={2.25} /></button>
            </header>
            {FILTER_GROUPS.map(group => (
              <section key={group} aria-labelledby={`filter-${group}`}>
                <h3 id={`filter-${group}`} className="filter-group">{group}</h3>
                <ul>
                  {FILTER_KEYS.filter(k => FILTERS[k].group === group).map(k => {
                    const Icon = ICONS[k]
                    return (
                      <li key={k}>
                        <button type="button" className="filter-row" onClick={() => setKey(k)}>
                          <Icon aria-hidden="true" strokeWidth={2} />
                          <span>{FILTERS[k].label}</span>
                          <span className="filter-note">{search[k] ? describeFilter(k, search[k]) : ''}</span>
                          <ChevronRight aria-hidden="true" strokeWidth={2} />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
    </dialog>
  )
}

/** One filter's answers. A filter with one answer closes on choosing it; one that takes several stays for more. */
function Answers({ filter, search, onChange, books, onBack, close }: Props & { filter: FilterKey; onBack?: () => void; close: () => void }) {
  const { label, many, group } = FILTERS[filter]
  const raw = search[filter] || undefined
  const pick = many ? parsePick(raw) : { not: false, values: raw ? [raw] : [] }
  // "Is not" can be chosen before there's anything to say it of.
  const [not, setNot] = useState(pick.not)
  const [words, setWords] = useState('')
  const options = filterOptions(books, search, filter)
  const found = options.filter(o => o.label.toLowerCase().includes(words.trim().toLowerCase()))
  const findable = options.length > FINDABLE

  const choose = (value: string) => {
    const on = pick.values.includes(value)
    if (!many) {
      onChange({ [filter]: on ? undefined : value })
      return close()
    }
    onChange({ [filter]: formatPick({ not, values: on ? pick.values.filter(v => v !== value) : [...pick.values, value] }) })
  }
  const say = (next: boolean) => {
    setNot(next)
    if (pick.values.length) onChange({ [filter]: formatPick({ not: next, values: pick.values }) })
  }

  return (
    <div className="sheet-body" data-findable={findable || undefined}>
      <header className="filter-head">
        {onBack && <button type="button" className="filter-close" ref={focusStill} aria-label="Back to all filters" onClick={onBack}><ArrowLeft aria-hidden="true" strokeWidth={2.25} /></button>}
        <h2 id="filter-title" className="filter-title">{label}</h2>
        <button type="button" className="filter-close" aria-label="Close" onClick={close}><X aria-hidden="true" strokeWidth={2.25} /></button>
      </header>
      {many && (
        <div className="segments" role="group" aria-label="Condition">
          <button type="button" aria-pressed={!not} onClick={() => say(false)}>Is any of</button>
          <button type="button" aria-pressed={not} onClick={() => say(true)}>Is not</button>
        </div>
      )}
      {findable && (
        <label className="tools-search">
          <Search aria-hidden="true" strokeWidth={2.25} />
          <span className="sr-only">Find in {label}</span>
          <input type="search" value={words} placeholder="Find" autoComplete="off" onChange={e => setWords(e.target.value)} />
        </label>
      )}
      <ul className="filter-answers" aria-labelledby="filter-title">
        {found.map(o => {
          const on = pick.values.includes(o.value)
          return (
            <li key={o.value}>
              <button type="button" className="filter-row" aria-pressed={on} onClick={() => choose(o.value)}>
                <span className="filter-tick" data-many={many || undefined}>{on && <Check aria-hidden="true" strokeWidth={3} />}</span>
                <span>{o.label}</span>
                <span className="filter-note">{o.count}<span className="sr-only"> {o.count === 1 ? 'book' : 'books'}</span></span>
              </button>
            </li>
          )
        })}
      </ul>
      {found.length === 0 && <p>Nothing called that on this shelf.</p>}
      {group === 'Author' && <p className="filter-small">The first author of each book, as Hardcover records them.</p>}
      {many && <button type="button" className="btn btn-solid filter-done" onClick={close}>Done</button>}
    </div>
  )
}
