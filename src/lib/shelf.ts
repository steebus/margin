import * as z from 'zod/mini'
import { caught } from './searchSchemas'
import type { Book, Status } from './books'

const DAY = 86_400_000

export const SHELVES: { slug: string; status: Status; label: string }[] = [
  { slug: 'reading', status: 'reading', label: 'Reading' },
  { slug: 'paused', status: 'paused', label: 'Paused' },
  { slug: 'tbr', status: 'tbr', label: 'TBR' },
  { slug: 'read', status: 'read', label: 'Read' },
  { slug: 'stopped', status: 'dnf', label: 'Stopped' },
]

/** The date that matters for a book where it sits: when you finished it, or when it joined your TBR. */
export const dateOf = (b: Pick<Book, 'status' | 'finishedAt' | 'startedAt' | 'addedAt'>) =>
  b.status === 'read' ? b.finishedAt ?? b.startedAt ?? b.addedAt
    : b.status === 'tbr' ? b.addedAt
      : b.startedAt ?? b.addedAt

/** Days from start to finish, counting both ends. Null when the dates are missing or don't make sense. */
export function daysBetween(startedAt: number | null | undefined, finishedAt: number | null | undefined) {
  if (!startedAt || !finishedAt || finishedAt < startedAt) return null
  return Math.floor(finishedAt / DAY) - Math.floor(startedAt / DAY) + 1
}
export const daysToRead = (b: Pick<Book, 'startedAt' | 'finishedAt'>) => daysBetween(b.startedAt, b.finishedAt)

const surname = (name: string) => name.trim().split(/\s+/).at(-1) ?? name

type SortValue = number | string | null
export const SORTS = {
  recent: { label: 'Date finished or added', value: (b: Book): SortValue => dateOf(b), dir: 'desc' },
  title: { label: 'Title', value: (b: Book): SortValue => b.title, dir: 'asc' },
  author: { label: 'Author', value: (b: Book): SortValue => surname(b.author), dir: 'asc' },
  published: { label: 'Date published', value: (b: Book): SortValue => b.published, dir: 'desc' },
  finished: { label: 'Date finished', value: (b: Book): SortValue => b.finishedAt, dir: 'desc' },
  started: { label: 'Date started', value: (b: Book): SortValue => b.startedAt, dir: 'desc' },
  added: { label: 'Date added', value: (b: Book): SortValue => b.addedAt, dir: 'desc' },
  rating: { label: 'Rating', value: (b: Book): SortValue => b.rating, dir: 'desc' },
  pages: { label: 'Pages', value: (b: Book): SortValue => b.pages, dir: 'desc' },
  days: { label: 'Days to read', value: (b: Book): SortValue => daysToRead(b), dir: 'asc' },
} as const
export type SortId = keyof typeof SORTS
export type Dir = 'asc' | 'desc'

/** Sorted either way, with books missing that fact always last. */
export function sortBooks(books: Book[], sort: SortId = 'recent', dir?: Dir) {
  const { value, dir: natural } = SORTS[sort]
  const sign = (dir ?? natural) === 'asc' ? 1 : -1
  return [...books].sort((a, b) => {
    const x = value(a)
    const y = value(b)
    if (x === null || y === null) return x === y ? a.title.localeCompare(b.title) : x === null ? 1 : -1
    const order = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)
    return order * sign || a.title.localeCompare(b.title)
  })
}

/** How far back "finished in the last…" looks, in months. */
export const FINISHED_WITHIN = {
  '1m': { label: 'Last month', months: 1 },
  '3m': { label: 'Last 3 months', months: 3 },
  '6m': { label: 'Last 6 months', months: 6 },
  '12m': { label: 'Last 12 months', months: 12 },
} as const
export type FinishedWithin = keyof typeof FINISHED_WITHIN
const YES_NO = ['yes', 'no', 'unknown'] as const
type YesNo = (typeof YES_NO)[number]
const NOT_RECORDED = 'Not recorded'
const FORMATS: Record<string, string> = { print: 'Print', ebook: 'Ebook', audio: 'Audiobook' }
const GENDERS: Record<string, string> = { woman: 'Women', man: 'Men', 'non-binary': 'Non-binary', unknown: NOT_RECORDED }
const RATINGS: Record<string, string> = { 5: '5 stars', 4: '4 stars and up', 3: '3 stars and up', 2: '2 stars and up', none: 'Not rated' }
const REVIEWS: Record<string, string> = { none: 'Not written', written: 'Written' }
const YES_NO_LABELS: Record<string, string> = { yes: 'Yes', no: 'No', unknown: NOT_RECORDED }

// Empty is a filter taken off a saved shelf: in the URL it outranks what was saved, where leaving it out wouldn't.
export type Filters = {
  q?: string; rating?: string
  review?: 'none' | 'written' | ''; finished?: FinishedWithin | ''
  // One or several, in parsePick's grammar.
  format?: string; genre?: string
  // About the first author, as Hardcover records them. 'unknown' is where it has nothing, which is never a no.
  gender?: string; country?: string; bipoc?: YesNo | ''; lgbtq?: YesNo | ''
}
export type FilterKey = Exclude<keyof Filters, 'q'>

export type Picked = { not: boolean; values: string[] }
/** Several answers in one value: "Horror|Fantasy" is either of them, and "!Horror" is anything but. */
export const parsePick = (raw: string | undefined): Picked =>
  ({ not: !!raw?.startsWith('!'), values: raw?.replace(/^!/, '').split('|').filter(Boolean) ?? [] })
export const formatPick = ({ not, values }: Picked) => (values.length ? `${not ? '!' : ''}${values.join('|')}` : undefined)
const picked = (raw: string | undefined, has: string[]) => {
  const { not, values } = parsePick(raw)
  return !values.length || values.some(v => has.includes(v)) !== not
}

type Spec = {
  label: string
  group: 'Reading' | 'Book' | 'Author'
  /** Takes several answers, and "is not". */
  many?: boolean
  /** The answers there are, or for facts that vary with the library, the ones these books hold. */
  options: Record<string, string> | ((book: Book) => string[])
}
/** Every filter there is, in the order the picker lists them. */
export const FILTERS: Record<FilterKey, Spec> = {
  finished: { label: 'Finished', group: 'Reading', options: Object.fromEntries(Object.entries(FINISHED_WITHIN).map(([id, f]) => [id, f.label])) },
  review: { label: 'Review', group: 'Reading', options: REVIEWS },
  rating: { label: 'Rating', group: 'Reading', options: RATINGS },
  genre: { label: 'Genre', group: 'Book', many: true, options: b => b.genres },
  format: { label: 'Format', group: 'Book', many: true, options: FORMATS },
  gender: { label: 'Author’s gender', group: 'Author', many: true, options: GENDERS },
  bipoc: { label: 'BIPOC author', group: 'Author', options: YES_NO_LABELS },
  lgbtq: { label: 'LGBTQ author', group: 'Author', options: YES_NO_LABELS },
  country: { label: 'Author from', group: 'Author', many: true, options: b => [b.authorCountry ?? 'unknown'] },
}
export const FILTER_KEYS = Object.keys(FILTERS) as FilterKey[]
export const FILTER_GROUPS = ['Reading', 'Book', 'Author'] as const

export const activeFilters = (f: Filters) => FILTER_KEYS.filter(k => f[k])
export const isNarrowed = (f: Filters) => !!f.q || activeFilters(f).length > 0
/** Every filter but the search words, all cleared. */
export const NO_FILTERS = Object.fromEntries(FILTER_KEYS.map(k => [k, undefined])) as Record<FilterKey, undefined>

const answerLabel = (key: FilterKey, value: string) => {
  const { options } = FILTERS[key]
  return (typeof options === 'function' ? undefined : options[value]) ?? (value === 'unknown' ? NOT_RECORDED : value)
}

/** A filter in words, for its chip: "Horror or Fantasy", "not Horror", "Horror, Fantasy and 2 more". */
export function describeFilter(key: FilterKey, raw: string) {
  if (!FILTERS[key].many) return answerLabel(key, raw)
  const { not, values } = parsePick(raw)
  const names = values.map(v => answerLabel(key, v))
  const words = names.length > 2 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(' or ')
  return not ? `not ${words}` : words
}

/**
 * The answers one filter offers, each with how many books it would leave given the other filters. Genres and countries
 * come from the books, commonest first, and one that's chosen stays listed even when no book has it.
 */
export function filterOptions(books: Book[], search: Filters, key: FilterKey, now = Date.now()) {
  const { options, many } = FILTERS[key]
  const others = filterBooks(books, { ...search, [key]: undefined }, now)
  const count = (value: string) => filterBooks(others, { [key]: value }, now).length
  if (typeof options !== 'function') return Object.keys(options).map(value => ({ value, label: options[value], count: count(value) }))
  const chosen = many ? parsePick(search[key]).values : []
  return [...new Set([...books.flatMap(options), ...chosen])]
    .map(value => ({ value, label: answerLabel(key, value), count: count(value) }))
    .sort((a, b) => Number(a.value === 'unknown') - Number(b.value === 'unknown') || b.count - a.count || a.label.localeCompare(b.label))
}

/** Midnight UTC this many months ago, as finish dates are kept. The 31st falls back to a shorter month's last day. */
function monthsBefore(now: number, months: number) {
  const d = new Date(now)
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - months + 1, 0)).getUTCDate()
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - months, Math.min(d.getUTCDate(), last))
}

const yesNo = (value: boolean | null): YesNo => (value === null ? 'unknown' : value ? 'yes' : 'no')

export function filterBooks(books: Book[], { q, format, rating, genre, review, finished, gender, bipoc, lgbtq, country }: Filters, now = Date.now()) {
  const since = finished && monthsBefore(now, FINISHED_WITHIN[finished].months)
  const words = q?.trim().toLowerCase().split(/\s+/).filter(Boolean) ?? []
  return books.filter(b => {
    if (!picked(format, [b.format]) || !picked(genre, b.genres)) return false
    if (review && b.reviewed !== (review === 'written')) return false
    // Any time through counts, so a book finished in spring and being read again now is still one finished.
    if (since && !b.readings.some(r => r.finishedAt && r.finishedAt >= since)) return false
    if (!picked(gender, [b.authorGender ?? 'unknown']) || !picked(country, [b.authorCountry ?? 'unknown'])) return false
    if (bipoc && yesNo(b.authorBipoc) !== bipoc) return false
    if (lgbtq && yesNo(b.authorLgbtq) !== lgbtq) return false
    if (rating === 'none' ? b.rating !== null : rating && (b.rating ?? 0) < Number(rating)) return false
    if (!words.length) return true
    const text = `${b.title} ${b.author} ${b.genres.join(' ')}`.toLowerCase()
    return words.every(w => text.includes(w))
  })
}

const bands = (value: number | null, steps: [number, string][], last: string) => {
  if (value === null) return null
  const index = steps.findIndex(([under]) => value < under)
  return index < 0 ? { label: last, order: steps.length } : { label: steps[index][1], order: index }
}
type Bucket = { label: string; order: number | string } | null
const GROUPS = {
  month: {
    label: 'Month',
    newest: true,
    of: (b: Book): Bucket => {
      const at = dateOf(b)
      return at === null ? null : { label: new Date(at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }), order: new Date(at).toISOString().slice(0, 7) }
    },
  },
  year: {
    label: 'Year',
    newest: true,
    of: (b: Book): Bucket => {
      const at = dateOf(b)
      return at === null ? null : { label: String(new Date(at).getUTCFullYear()), order: new Date(at).getUTCFullYear() }
    },
  },
  published: {
    label: 'Date published',
    newest: true,
    of: (b: Book): Bucket => (b.published === null ? null : { label: `${Math.floor(b.published / 10) * 10}s`, order: Math.floor(b.published / 10) * 10 }),
  },
  days: {
    label: 'Days to read',
    newest: false,
    of: (b: Book): Bucket => bands(daysToRead(b), [[7, 'Under a week'], [14, 'One to two weeks'], [29, 'Two to four weeks'], [91, 'One to three months']], 'Longer than three months'),
  },
  rating: {
    label: 'Rating',
    newest: true,
    of: (b: Book): Bucket => (b.rating === null ? null : { label: `${Math.floor(b.rating)} ${Math.floor(b.rating) === 1 ? 'star' : 'stars'}`, order: Math.floor(b.rating) }),
  },
  length: {
    label: 'Length',
    newest: false,
    of: (b: Book): Bucket => bands(b.pages, [[200, 'Under 200 pages'], [350, '200 to 350 pages'], [500, '350 to 500 pages'], [800, '500 to 800 pages']], 'Over 800 pages'),
  },
  author: { label: 'Author', newest: false, of: (b: Book): Bucket => ({ label: b.author, order: surname(b.author) }) },
  genre: { label: 'Genre', newest: false, of: (b: Book): Bucket => (b.genres[0] ? { label: b.genres[0], order: b.genres[0] } : null) },
  format: { label: 'Format', newest: false, of: (b: Book): Bucket => ({ label: FORMATS[b.format], order: FORMATS[b.format] }) },
} as const
export type GroupId = keyof typeof GROUPS
export const GROUP_OPTIONS = (Object.keys(GROUPS) as GroupId[]).map(id => ({ id, label: GROUPS[id].label }))

/** Books under headings, keeping the order they came in. Books missing that fact go last, under "Not known". */
export function groupBooks(books: Book[], group: GroupId) {
  const { of, newest } = GROUPS[group]
  const found = new Map<string, { label: string; order: number | string; books: Book[] }>()
  const unknown: Book[] = []
  for (const book of books) {
    const bucket = of(book)
    if (!bucket) { unknown.push(book); continue }
    const row = found.get(bucket.label)
    if (row) row.books.push(book)
    else found.set(bucket.label, { ...bucket, books: [book] })
  }
  const sign = newest ? -1 : 1
  const rows = [...found.values()].sort((a, b) => sign * (typeof a.order === 'string' ? a.order.localeCompare(b.order as string) : a.order - (b.order as number)))
  return unknown.length ? [...rows, { label: 'Not known', order: '', books: unknown }] : rows
}

const sortIds = Object.keys(SORTS) as [SortId, ...SortId[]]
const groupIds = Object.keys(GROUPS) as [GroupId, ...GroupId[]]

/** Search, sort and filter live in the URL, so any view can be bookmarked and reached with Back (SPEC 4). */
export const shelfSearch = z.object({
  q: caught(z.string()),
  sort: caught(z.enum(sortIds)),
  dir: caught(z.enum(['asc', 'desc'])),
  format: caught(z.string()),
  rating: caught(z.string()),
  genre: caught(z.string()),
  review: caught(z.enum(['none', 'written', ''])),
  finished: caught(z.enum([...Object.keys(FINISHED_WITHIN) as FinishedWithin[], ''])),
  gender: caught(z.string()),
  bipoc: caught(z.enum([...YES_NO, ''])),
  lgbtq: caught(z.enum([...YES_NO, ''])),
  country: caught(z.string()),
  view: caught(z.enum(['catalog', 'table'])),
  group: caught(z.enum([...groupIds, 'none'])),
})
export type ShelfSearch = z.infer<typeof shelfSearch>

type Saved = ShelfSearch & { status?: Status }

/** What a smart shelf keeps: the filter, in the same words as the URL, and the status shelf it came from. */
export const savedFilter = (search: ShelfSearch, status?: Status) => JSON.stringify({ ...search, status })

/** A smart shelf's filter. One that can't be read shows everything, which is plainly wrong, rather than crashing. */
export function parseSaved(filter: string): Saved {
  try {
    const raw = JSON.parse(filter) as Saved
    return { ...shelfSearch.parse(raw), status: SHELVES.find(s => s.status === raw.status)?.status }
  } catch {
    return {}
  }
}

/** What's in the URL overrides what was saved, so a smart shelf can still be re-sorted or searched. */
export const mergeSearch = (saved: ShelfSearch, search: ShelfSearch): ShelfSearch =>
  ({ ...saved, ...Object.fromEntries(Object.entries(search).filter(([, v]) => v !== undefined)) })

/**
 * A change to a saved shelf's search, as its URL must say it. Taking off something that was saved leaves an empty value
 * behind, because a missing one would fall back to what was saved.
 */
export function overSaved(saved: ShelfSearch, patch: Partial<ShelfSearch>): Partial<ShelfSearch> {
  const next: Partial<ShelfSearch> = { ...patch }
  for (const key of ['q', ...FILTER_KEYS] as const) if (key in patch && !patch[key] && saved[key]) next[key] = ''
  if (patch.sort && !patch.dir && saved.dir) next.dir = SORTS[patch.sort].dir
  return next
}

/** A search without its empty values, for carrying to a shelf where nothing was saved to outrank. */
export const withoutEmpty = (search: ShelfSearch): ShelfSearch => Object.fromEntries(Object.entries(search).filter(([, v]) => v !== ''))
