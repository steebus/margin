import { expect, test } from 'vitest'
import { isOutside } from './sheet'

const sheet = { left: 0, right: 400, top: 300, bottom: 800 }

test('a tap on the sheet stays in, a tap on the dimmed page above it is outside', () => {
  expect(isOutside(sheet, 200, 500)).toBe(false)
  expect(isOutside(sheet, 0, 300)).toBe(false)
  expect(isOutside(sheet, 200, 120)).toBe(true)
  expect(isOutside(sheet, 420, 500)).toBe(true)
})
