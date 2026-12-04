// Usherr Bridge: the deck above the top bar. Only loaded in the Bridge look
// (AppShell fetches it on demand), so no other look pays for it.
//
// It keeps the console alive: the time with a blinking colon and the stardate,
// a data cascade (rows of numbers that light up one by one, a highlight that
// runs down them, then a new screenful) with the server's own readings in it,
// readouts that flash when they change, a scanner while something downloads,
// an access log that scrolls by, and an alert when Usherr has a problem.
// Motion follows the show: hard steps, not smooth fades.
//
// It also looks after the console's manners across the app: a chirp on a
// press (when sound is on), a stepped reveal when the page changes, and the
// marks on <html> the stylesheet reads (data-bridge-deck, data-bridge-still).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { api, type DashboardData } from '../../api'
import { t } from '../../i18n'
import { useLive } from '../../useLive'
import { cascade, readout, revealDelays, shortBytes, stardate, type CascadeCell } from './lcars'
import { audioOn, chirp, setAudio } from './sound'

const MOTION_KEY = 'usherr-bridge-motion'
const MIN_KEY = 'usherr-bridge-deck'

function saved(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function keep(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // not kept: it still applies until the page is reloaded
  }
}

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}

/** Whether the console moves: the switch on the deck, and the system's reduced-motion setting. */
function useStill(): [boolean, (still: boolean) => void] {
  const [still, setStill] = useState(() => saved(MOTION_KEY) === 'off' || reducedMotion())
  useEffect(() => {
    const root = document.documentElement
    if (still) root.dataset.bridgeStill = '1'
    else delete root.dataset.bridgeStill
  }, [still])
  const set = useCallback((s: boolean) => {
    keep(MOTION_KEY, s ? 'off' : null)
    setStill(s || reducedMotion())
  }, [])
  return [still, set]
}

/** True while the page can be seen; timers rest while the tablet's screen is off. */
function useVisible(): boolean {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState === 'visible')
  useEffect(() => {
    const on = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  return visible
}

function useNow(running: boolean): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [running])
  return now
}

// ---- The data cascade ---------------------------------------------------------

const ROWS = 7
const COLUMNS = 20

function Cascade({ live, still, visible }: { live: string[]; still: boolean; visible: boolean }) {
  const liveKey = live.join('|')
  const [grid, setGrid] = useState<CascadeCell[][]>(() => cascade(ROWS, COLUMNS, live))
  const [shown, setShown] = useState(0)
  const [lit, setLit] = useState(-1)

  useEffect(() => {
    if (still || !visible) return // shown whole and unlit (below)
    const timers: ReturnType<typeof setTimeout>[] = []
    const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms))
    const cycle = () => {
      setGrid(cascade(ROWS, COLUMNS, liveKey ? liveKey.split('|') : []))
      setShown(0)
      setLit(-1)
      // the rows come on one by one
      const reveal = revealDelays(ROWS)
      reveal.forEach((at, i) => later(() => setShown(i + 1), at))
      // then a highlight runs down them, two rows deep
      let at = reveal[ROWS - 1] + 100 + Math.floor(Math.random() * 400)
      for (let i = 0; i < ROWS + 2; i++) {
        at += 60 + Math.floor(Math.random() * 160)
        later(() => setLit(i), at)
      }
      // and after a pause, a new screenful
      later(cycle, at + 2500 + Math.floor(Math.random() * 3500))
    }
    later(cycle, 0)
    return () => timers.forEach(clearTimeout)
  }, [still, visible, liveKey])

  // standing still (or out of sight): every row on, none lit
  const rowsOn = still || !visible ? ROWS : shown
  const litRow = still || !visible ? -1 : lit
  return (
    <div className="bd-cascade" aria-hidden="true">
      {grid.map((row, r) => (
        <div key={r} className={`bd-row${r < rowsOn ? '' : ' off'}${r === litRow || r === litRow - 1 ? ' lit' : ''}`}>
          {row.map((c, i) => (
            <span key={i} className={`bd-cell${c.dark ? ' dark' : ''}${c.live ? ' live' : ''}`} style={{ minWidth: `${c.width * 0.62 + 0.4}em` }}>
              {c.text}
            </span>
          ))}
        </div>
      ))}
    </div>
  )
}

// ---- Readouts ----------------------------------------------------------------

function Readout({ label, value, to, tone }: { label: string; value: string; to?: string; tone: string }) {
  const body = (
    <>
      <span className="bd-ro-label">{label}</span>
      {/* a new value gets a new element, so it flashes once (bridge.css) */}
      <span key={value} className="bd-ro-value">
        {value}
      </span>
    </>
  )
  return to ? (
    <Link to={to} className={`bd-ro ${tone}`} aria-label={`${label}: ${value}`}>
      {body}
    </Link>
  ) : (
    <div className={`bd-ro ${tone}`} aria-label={`${label}: ${value}`}>
      {body}
    </div>
  )
}

// ---- The access log ------------------------------------------------------------

function logLines(dash: DashboardData | null): string[] {
  if (!dash) return []
  const lines: string[] = []
  for (const r of dash.recentlyAdded.slice(0, 8)) lines.push(`${t('Added')} · ${r.title}${r.year ? ` (${r.year})` : ''}`)
  const today = new Date().toISOString().slice(0, 10)
  for (const u of dash.upcoming.filter((u) => u.releaseDate >= today).slice(0, 6)) {
    const when = new Date(u.releaseDate + 'T12:00:00').toLocaleDateString(undefined, { day: '2-digit', month: 'short' })
    lines.push(`${t('Incoming')} ${when} · ${u.title}${u.subtitle ? ` ${u.subtitle}` : ''}`)
  }
  return lines
}

// ---- The deck ------------------------------------------------------------------

export default function BridgeDeck() {
  const [still, setStill] = useStill()
  const visible = useVisible()
  const now = useNow(visible)
  const [min, setMin] = useState(() => saved(MIN_KEY) === 'min' || (typeof window !== 'undefined' && (window.innerHeight < 640 || window.innerWidth < 600)))
  const [sound, setSound] = useState(audioOn)
  const [dash, setDash] = useState<DashboardData | null>(null)
  const [active, setActive] = useState(0)

  // the readings: the dashboard now and then, the downloads more often
  const loadDash = useCallback(() => {
    api
      .dashboard()
      .then(setDash)
      .catch(() => undefined)
  }, [])
  const loadQueue = useCallback(() => {
    api
      .queueCount()
      .then((q) => setActive(q.active))
      .catch(() => undefined)
  }, [])
  useEffect(loadDash, [loadDash])
  useEffect(loadQueue, [loadQueue])
  useLive(loadDash, 60000)
  useLive(loadQueue, 10000)

  // <html> marks for the stylesheet: the deck's size moves the menu's elbow
  useEffect(() => {
    const root = document.documentElement
    root.dataset.bridgeDeck = min ? 'min' : 'full'
    return () => {
      delete root.dataset.bridgeDeck
      delete root.dataset.bridgeStill
    }
  }, [min])

  // a chirp on every press (only when sound is on)
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const el = e.target instanceof Element ? e.target.closest('button, a, [role="button"], [role="tab"], select, summary') : null
      if (el) chirp(el.matches(':disabled, [aria-disabled="true"]') ? 'deny' : 'press')
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [])

  // a new page: the content comes on in steps, the title flashes, a rising chirp
  const { pathname } = useLocation()
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    chirp('nav')
    const root = document.documentElement
    root.dataset.bridgeSweep = '1'
    const id = setTimeout(() => delete root.dataset.bridgeSweep, 600)
    return () => {
      clearTimeout(id)
      delete root.dataset.bridgeSweep
    }
  }, [pathname])

  const lib = dash?.library
  const titles = (lib?.movies.total ?? 0) + (lib?.series.total ?? 0)
  const wanted = (lib?.wanted.movies ?? 0) + (lib?.wanted.episodes ?? 0)
  const free = useMemo(() => {
    const f = (dash?.folders ?? []).filter((x) => x.exists && x.totalBytes > 0)
    return f.length ? Math.min(...f.map((x) => x.freeBytes)) : 0
  }, [dash])
  const errors = (dash?.health ?? []).filter((h) => h.level === 'error').length
  const live = dash ? [readout(active, 4), readout(titles, 4), readout(wanted, 4)] : []
  const log = useMemo(() => logLines(dash), [dash])

  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  const day = now.toLocaleDateString(undefined, { weekday: 'long' })
  const date = now.toLocaleDateString(undefined, { day: '2-digit', month: 'long', year: 'numeric' })

  return (
    <section className="bdeck" data-min={min ? '1' : undefined} data-alert={errors > 0 ? '1' : undefined} data-busy={active > 0 ? '1' : undefined} aria-label={t('Console')}>
      <div className="bd-clock">
        <div className="bd-time" aria-label={`${hh}:${mm}`}>
          {hh}
          <span className="bd-colon" aria-hidden="true">
            :
          </span>
          {mm}
        </div>
        <div className="bd-when">
          <span className="bd-day">{day}</span>
          <span className="bd-date">{date}</span>
          <span className="bd-sd">
            {t('Stardate')} {stardate(now)}
          </span>
        </div>
      </div>

      {!min && <Cascade live={live} still={still} visible={visible} />}

      <div className="bd-readouts">
        <Readout label={t('Active')} value={readout(active, 2)} to="/queue" tone="t-a" />
        {!min && <Readout label={t('Library')} value={readout(titles, 3)} to="/library" tone="t-b" />}
        {!min && <Readout label={t('Wanted')} value={readout(wanted, 3)} to="/wanted" tone="t-c" />}
        {!min && <Readout label={t('Free')} value={shortBytes(free)} tone="t-d" />}
        <div className="bd-scan" aria-hidden="true">
          {Array.from({ length: 8 }, (_, i) => (
            <i key={i} style={{ ['--i' as string]: i }} />
          ))}
        </div>
      </div>

      <div className="bd-controls">
        {errors > 0 && (
          <Link to="/server" className="bd-alert">
            {t('Alert')} {readout(errors, 2)}
          </Link>
        )}
        <button
          type="button"
          className={`bd-toggle${sound ? ' on' : ''}`}
          aria-pressed={sound}
          onClick={() => {
            setAudio(!sound)
            setSound(!sound)
          }}
        >
          {t('Audio')}
        </button>
        <button type="button" className={`bd-toggle${still ? '' : ' on'}`} aria-pressed={!still} onClick={() => setStill(!still)}>
          {t('Motion')}
        </button>
        <button
          type="button"
          className="bd-toggle"
          aria-pressed={min}
          onClick={() => {
            keep(MIN_KEY, min ? 'full' : 'min')
            setMin(!min)
          }}
        >
          {min ? t('Expand') : t('Compact')}
        </button>
      </div>

      <div className="bd-log" aria-label={t('Access log')}>
        <span className="bd-log-head">{t('Access log')}</span>
        <div className="bd-log-window">
          <div className="bd-log-track" style={{ ['--n' as string]: Math.max(log.length, 1) }}>
            {(log.length ? [...log, ...log] : [t('All systems normal'), t('All systems normal')]).map((line, i) => (
              <span key={i} className="bd-log-line" aria-hidden={i >= Math.max(log.length, 1) ? 'true' : undefined}>
                {line}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="bd-arm" aria-hidden="true">
        <i className="seg-1" />
        <i className="seg-2" />
        <i className="seg-3" />
        <i className="seg-4" />
      </div>
    </section>
  )
}
