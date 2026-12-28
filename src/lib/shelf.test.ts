import { expect, test } from 'vitest'
import type { Book } from './books'
import { countFilters, dateOf, daysToRead, filterBooks, groupBooks, isNarrowed, mergeSearch, parseSaved, savedFilter, sortBooks } from './shelf'

const day = (text: string) => Date.parse(text)
const book = (over: Partial<Book>) => ({
  title: 'A', author: 'Ann Lee', status: 'read', format: 'print', rating: null, pages: null, published: null, subjects: [], genres: [],
  addedAt: null, startedAt: null, finishedAt: null, readings: [], reviewed: false,
  authorGender: null, authorCountry: null, authorBipoc: null, authorLgbtq: null, ...over,
}) as Book

test('a shelf sorts by date finished or added, and keeps books with no date last', () => {
  const books = [
    book({ title: 'None' }),
    book({ title: 'Old', finishedAt: day('2020-01-01') }),
    book({ title: 'New', finishedAt: day('2024-01-01') }),
  ]
  expect(sortBooks(books).map(b => b.title)).toEqual(['New', 'Old', 'None'])
  expect(sortBooks(books, 'recent', 'asc').map(b => b.title)).toEqual(['Old', 'New', 'None'])
  expect(dateOf(book({ status: 'tbr', addedAt: 5, finishedAt: 9 }))).toBe(5)
})

test('authors sort by surname', () => {
  const books = [book({ author: 'Zed Adams' }), book({ author: 'Ann Young' })]
  expect(sortBooks(books, 'author').map(b => b.author)).toEqual(['Zed Adams', 'Ann Young'])
})

test('a same-day read is one day, and dates the wrong way round are no answer', () => {
  expect(daysToRead({ startedAt: day('2024-03-01'), finishedAt: day('2024-03-01') })).toBe(1)
  expect(daysToRead({ startedAt: day('2024-03-01'), finishedAt: day('2024-03-08') })).toBe(8)
  expect(daysToRead({ startedAt: day('2024-03-08'), finishedAt: day('2024-03-01') })).toBeNull()
  expect(daysToRead({ startedAt: null, finishedAt: day('2024-03-01') })).toBeNull()
})

test('search matches every word across title, author and genre, and filters narrow it', () => {
  const books = [
    book({ title: 'Dune', author: 'Frank Herbert', genres: ['Science Fiction'], rating: 5, format: 'audio' }),
    book({ title: 'Emma', author: 'Jane Austen', genres: ['Classics'], rating: 3 }),
    book({ title: 'Unrated' }),
  ]
  expect(filterBooks(books, { q: 'herbert dune' }).map(b => b.title)).toEqual(['Dune'])
  expect(filterBooks(books, { q: 'science' }).map(b => b.title)).toEqual(['Dune'])
  expect(filterBooks(books, { rating: '4' }).map(b => b.title)).toEqual(['Dune'])
  expect(filterBooks(books, { rating: 'none' }).map(b => b.title)).toEqual(['Unrated'])
  expect(filterBooks(books, { format: 'audio' }).map(b => b.title)).toEqual(['Dune'])
  expect(filterBooks(books, { genre: 'Classics' }).map(b => b.title)).toEqual(['Emma'])
})

test('finished in the last 12 months with no review', () => {
  const now = day('2026-12-28T15:00:00Z')
  const done = (title: string, at: string, reviewed = false) => book({ title, reviewed, readings: [{ finishedAt: day(at) }] })
  const books = [
    done('Edge', '2025-12-28'), done('Too old', '2025-12-27'), done('Reviewed', '2026-06-01', true), done('Recent', '2026-06-01'),
    book({ title: 'Reading again', status: 'reading', readings: [{ finishedAt: day('2026-02-01') }, { startedAt: day('2026-12-01') }] }),
    book({ title: 'No date' }),
  ]
  const titles = (f: Parameters<typeof filterBooks>[1], at = now) => filterBooks(books, f, at).map(b => b.title)
  expect(titles({ finished: '12m', review: 'none' })).toEqual(['Edge', 'Recent', 'Reading again'])
  expect(titles({ review: 'written' })).toEqual(['Reviewed'])
  // Six months before 31 August is the end of February, not 3 March.
  expect(filterBooks([done('Feb', '2026-02-28')], { finished: '6m' }, day('2026-08-31')).length).toBe(1)
})

test('author details filter on what Hardcover records, and unknown is never a no', () => {
  const books = [
    book({ title: 'Yes', authorBipoc: true, authorLgbtq: true, authorGender: 'woman', authorCountry: 'Nigeria' }),
    book({ title: 'No', authorBipoc: false, authorLgbtq: false, authorGender: 'man', authorCountry: 'Japan' }),
    book({ title: 'Unknown' }),
  ]
  const titles = (f: Parameters<typeof filterBooks>[1]) => filterBooks(books, f).map(b => b.title)
  for (const key of ['bipoc', 'lgbtq'] as const) {
    expect(titles({ [key]: 'yes' })).toEqual(['Yes'])
    expect(titles({ [key]: 'no' })).toEqual(['No'])
    expect(titles({ [key]: 'unknown' })).toEqual(['Unknown'])
  }
  expect(titles({ gender: 'woman' })).toEqual(['Yes'])
  expect(titles({ gender: 'unknown' })).toEqual(['Unknown'])
  expect(titles({ country: 'Japan' })).toEqual(['No'])
  expect(titles({ country: 'unknown' })).toEqual(['Unknown'])
})

test('every filter counts towards the badge, and the search words narrow without counting', () => {
  expect(countFilters({ q: 'x', review: 'none', finished: '12m', lgbtq: 'yes' })).toBe(3)
  expect(isNarrowed({ q: 'x' })).toBe(true)
  expect(isNarrowed({})).toBe(false)
})

test('groups read newest first, and books missing the fact go last', () => {
  const books = [
    book({ title: 'A', finishedAt: day('2023-05-02') }),
    book({ title: 'B', finishedAt: day('2024-02-01') }),
    book({ title: 'C', finishedAt: day('2023-05-20') }),
    book({ title: 'D' }),
  ]
  expect(groupBooks(books, 'month').map(g => [g.label, g.books.map(b => b.title).join('')])).toEqual([
    ['February 2024', 'B'], ['May 2023', 'AC'], ['Not known', 'D'],
  ])
  expect(groupBooks(books, 'year').map(g => g.label)).toEqual(['2024', '2023', 'Not known'])
})

test('days to read and published group into bands', () => {
  const quick = book({ startedAt: day('2024-01-01'), finishedAt: day('2024-01-03') })
  const slow = book({ startedAt: day('2024-01-01'), finishedAt: day('2024-09-03') })
  expect(groupBooks([slow, quick], 'days').map(g => g.label)).toEqual(['Under a week', 'Longer than three months'])
  expect(groupBooks([book({ published: 1965 }), book({ published: 2001 })], 'published').map(g => g.label)).toEqual(['2000s', '1960s'])
})

test('a smart shelf keeps its filter and status, and the URL can still override it', () => {
  const saved = parseSaved(savedFilter({ genre: 'Horror', sort: 'rating' }, 'read'))
  expect(saved).toMatchObject({ genre: 'Horror', sort: 'rating', status: 'read' })
  expect(mergeSearch(saved, { sort: 'title', q: undefined })).toMatchObject({ genre: 'Horror', sort: 'title' })
  expect(parseSaved(savedFilter({ review: 'none', finished: '12m', bipoc: 'yes' }, 'read'))).toMatchObject({ review: 'none', finished: '12m', bipoc: 'yes', status: 'read' })
  expect(parseSaved('not json')).toEqual({})
  expect(parseSaved('{"sort":"nonsense","status":"nonsense"}')).toEqual({ sort: undefined, status: undefined })
})
