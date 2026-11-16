import { expect, test } from 'vitest'
import { transitionTypes } from './routeMotion'

const at = (pathname: string, index: number) => ({ pathname, state: { __TSR_index: index } })

test('opening a book slides forward, and Back slides it away', () => {
  expect(transitionTypes({ fromLocation: at('/shelves', 3), toLocation: at('/books/dune', 4), pathChanged: true })).toEqual(['forward'])
  expect(transitionTypes({ fromLocation: at('/books/dune', 4), toLocation: at('/shelves', 3), pathChanged: true })).toEqual(['back'])
})

test('switching tabs, replacing the address and changing a filter crossfade', () => {
  expect(transitionTypes({ fromLocation: at('/', 1), toLocation: at('/notes', 2), pathChanged: true })).toEqual(['swap'])
  expect(transitionTypes({ fromLocation: at('/drawer', 2), toLocation: at('/notes', 2), pathChanged: true })).toEqual(['swap'])
  expect(transitionTypes({ fromLocation: at('/shelves', 2), toLocation: at('/shelves', 2), pathChanged: false })).toEqual(['swap'])
  expect(transitionTypes({ toLocation: at('/', 0), pathChanged: true })).toEqual(['swap'])
})
