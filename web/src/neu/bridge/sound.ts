// Usherr Bridge: console chirps, made in the browser with the Web Audio API
// (no sound files, nothing borrowed). Off until switched on, kept per browser.
// A press gives one short chirp at one of a few pitches, as console panels do;
// changing page gives a rising pair; something that can't be done a low pair.

const KEY = 'usherr-bridge-audio'

export function audioOn(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function setAudio(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch {
    // not kept, but it still applies until the page is reloaded
  }
  if (on) chirp('nav')
}

let ctx: AudioContext | null = null

function context(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

// one tone: a quick attack and a short fall, so it clicks rather than hums
function tone(ac: AudioContext, freq: number, at: number, length: number, volume: number, type: OscillatorType = 'sine') {
  const osc = ac.createOscillator()
  const gain = ac.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, at)
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(volume, at + 0.006)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  osc.connect(gain).connect(ac.destination)
  osc.start(at)
  osc.stop(at + length + 0.02)
}

const PRESS = [1318, 1568, 1760, 2093] // a few pitches, picked at random

export type Chirp = 'press' | 'nav' | 'deny'

/** A chirp, if sound is on. Safe to call anywhere; never throws. */
export function chirp(kind: Chirp = 'press') {
  if (!audioOn()) return
  try {
    const ac = context()
    if (!ac) return
    const now = ac.currentTime
    if (kind === 'press') {
      const f = PRESS[Math.floor(Math.random() * PRESS.length)]
      tone(ac, f, now, 0.07, 0.06)
      tone(ac, f * 1.5, now + 0.03, 0.05, 0.025, 'triangle')
    } else if (kind === 'nav') {
      tone(ac, 1175, now, 0.06, 0.05)
      tone(ac, 1760, now + 0.07, 0.09, 0.05)
    } else {
      tone(ac, 330, now, 0.12, 0.07, 'square')
      tone(ac, 262, now + 0.13, 0.16, 0.07, 'square')
    }
  } catch {
    // no sound: nothing else changes
  }
}
