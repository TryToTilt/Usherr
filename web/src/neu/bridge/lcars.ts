// Usherr Bridge: the console's numbers. Pure functions, no React and no DOM, so
// they can be tested: the stardate, the rows of the data cascade, and the short
// codes printed on the blocks. Everything here is Usherr's own; the ideas
// (a stardate that counts up through the year, columns of numbers that light
// up row by row) are the show's, as fans have long drawn them.

/** A random source: Math.random by default, a fixed sequence in tests. */
export type Rand = () => number

/**
 * The stardate for a moment, in the fans' TNG convention: the first season
 * (1987) was the 41000s, so each year since adds 1000, and the year's progress
 * is the next three digits. The figure after the point is the tenth of the day.
 * 3 December 2026 gives 80921.x.
 */
export function stardate(now: Date): string {
  const year = now.getFullYear()
  const start = new Date(year, 0, 1).getTime()
  const end = new Date(year + 1, 0, 1).getTime()
  const whole = Math.floor((year - 1987 + 41) * 1000 + ((now.getTime() - start) / (end - start)) * 1000)
  const seconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()
  return `${whole}.${Math.floor(seconds / 8640)}`
}

/** A number of `digits` digits (leading zeros allowed: it is a code, not a count). */
export function digits(n: number, rand: Rand = Math.random): string {
  let s = ''
  for (let i = 0; i < n; i++) s += Math.floor(rand() * 10)
  return s
}

/** The code on a block: "02-4872". The first part counts the blocks, the second is fixed per block. */
export function blockCode(index: number, seed: number): string {
  // a small, steady hash so a block keeps its code between visits
  let h = (seed * 2654435761 + index * 40503) >>> 0
  h ^= h >>> 15
  const tail = String(h % 1000000).padStart(6, '0').slice(0, 2 + (index % 4))
  return `${String(index + 1).padStart(2, '0')}-${tail}`
}

/** One cell of the cascade: its text, its width in characters and whether it stays dark. */
export interface CascadeCell {
  text: string
  width: number
  dark: boolean
  /** a real reading from the server, shown in the bright colour */
  live?: boolean
}

// The widths of the columns, as on the show's screens: mostly short groups, a
// few long ones. Shuffled for each new screenful.
const WIDTHS = [6, 4, 3, 7, 2, 5, 4, 2, 4, 6, 5, 2, 3, 6, 5, 3, 4, 2, 5, 3]

function shuffled<T>(list: T[], rand: Rand): T[] {
  const a = list.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * A screenful of the cascade: `rows` rows of `columns` cells. Each column has
 * one width; a cell stays dark now and then (2 in 100) so the grid breathes.
 * The real readings (`live`) take the place of random cells, at most one per
 * row, so the numbers that matter are in among the noise.
 */
export function cascade(rows: number, columns: number, live: string[] = [], rand: Rand = Math.random): CascadeCell[][] {
  const widths = shuffled(WIDTHS, rand).slice(0, columns)
  while (widths.length < columns) widths.push(WIDTHS[widths.length % WIDTHS.length])
  const out: CascadeCell[][] = []
  for (let r = 0; r < rows; r++) {
    const row: CascadeCell[] = widths.map((w) => ({ text: digits(w, rand), width: w, dark: rand() < 0.02 }))
    out.push(row)
  }
  // place the live readings, each in its own row and a column wide enough for it
  const freeRows = shuffled(
    Array.from({ length: rows }, (_, i) => i),
    rand,
  )
  live.slice(0, rows).forEach((text, i) => {
    const r = freeRows[i]
    const c = widths.findIndex((w) => w >= text.length)
    const col = c >= 0 ? c : 0
    out[r][col] = { text, width: Math.max(widths[col], text.length), dark: false, live: true }
  })
  return out
}

/** The delays (ms) at which each row lights up: each after the last, 25 to 200 ms apart. */
export function revealDelays(rows: number, rand: Rand = Math.random): number[] {
  const out: number[] = []
  let at = 0
  for (let i = 0; i < rows; i++) {
    at += 25 + Math.floor(rand() * 176)
    out.push(at)
  }
  return out
}

/** A byte count the way the console prints it: "2.1 TB", "640 GB". */
export function shortBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 GB'
  const tb = bytes / 1024 ** 4
  if (tb >= 1) return `${tb >= 10 ? Math.round(tb) : tb.toFixed(1)} TB`
  return `${Math.round(bytes / 1024 ** 3)} GB`
}

/** A count padded like a readout: 7 → "007", 1204 → "1204". */
export function readout(n: number, width = 3): string {
  return String(Math.max(0, Math.floor(n))).padStart(width, '0')
}

/**
 * The big number on a poster's readout: how far along it is, else its rating
 * out of 100, else its year (from a meta line such as "2018" or "2018 · 2h").
 * Empty when there is none; the console then shows the card's place instead.
 */
export function posterReadout(progressPct?: number, rating?: number, meta?: unknown): string {
  if (progressPct !== undefined && Number.isFinite(progressPct)) return String(Math.max(0, Math.min(100, Math.round(progressPct))))
  if (rating && Number.isFinite(rating) && rating > 0) return String(Math.round(rating * 10))
  if (typeof meta === 'string') {
    const year = /\b(1[89]|20)\d{2}\b/.exec(meta)
    if (year) return year[0]
  }
  return ''
}
