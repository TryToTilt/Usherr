import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blockCode, cascade, posterReadout, readout, revealDelays, shortBytes, stardate } from './lcars.ts'

// a repeatable random source
function seq(seed = 1) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

test('the stardate counts 1000 a year from 41000 in 1987, with the tenth of the day after the point', () => {
  assert.equal(stardate(new Date(1987, 0, 1, 0, 0, 0)), '41000.0')
  assert.equal(stardate(new Date(2026, 0, 1, 12, 0, 0)), '80001.5')
  const dec3 = stardate(new Date(2026, 11, 3, 13, 51, 0))
  assert.match(dec3, /^8092\d\.5$/)
  assert.equal(stardate(new Date(2026, 11, 31, 23, 59, 59)), '80999.9')
})

test('a block keeps its code; codes count up and differ', () => {
  assert.equal(blockCode(0, 7), blockCode(0, 7))
  assert.match(blockCode(0, 7), /^01-\d{2}$/)
  assert.match(blockCode(11, 7), /^12-\d{5}$/)
  assert.notEqual(blockCode(1, 7), blockCode(1, 8))
})

test('the cascade is a full grid, each column one width, with the live readings in it once each', () => {
  const grid = cascade(7, 12, ['0003', '1204'], seq(3))
  assert.equal(grid.length, 7)
  for (const row of grid) assert.equal(row.length, 12)
  const live = grid.flat().filter((c) => c.live).map((c) => c.text)
  assert.deepEqual(live.sort(), ['0003', '1204'])
  // every live reading sits in its own row
  assert.equal(grid.filter((row) => row.some((c) => c.live)).length, 2)
  for (const row of grid) for (const c of row) if (!c.live) assert.equal(c.text.length, c.width)
})

test('rows light up one after another, 25 to 200 ms apart', () => {
  const d = revealDelays(7, seq(9))
  assert.equal(d.length, 7)
  d.forEach((at, i) => {
    const gap = at - (i ? d[i - 1] : 0)
    assert.ok(gap >= 25 && gap <= 200, `gap ${gap}`)
  })
})

test('readouts and sizes print like the console', () => {
  assert.equal(readout(7), '007')
  assert.equal(readout(1204), '1204')
  assert.equal(readout(-3), '000')
  assert.equal(shortBytes(2.1 * 1024 ** 4), '2.1 TB')
  assert.equal(shortBytes(640 * 1024 ** 3), '640 GB')
  assert.equal(shortBytes(0), '0 GB')
})

test('a poster readout is the progress, else the rating out of 100, else the year', () => {
  assert.equal(posterReadout(42.4, 7.9, '2018'), '42')
  assert.equal(posterReadout(undefined, 7.94, '2018'), '79')
  assert.equal(posterReadout(undefined, undefined, '2018 · 2h 14m'), '2018')
  assert.equal(posterReadout(undefined, 0, 'S02 · 23 min left'), '')
  assert.equal(posterReadout(), '')
})
