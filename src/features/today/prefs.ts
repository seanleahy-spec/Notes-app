/** "Show Today when opening" preference (on unless turned off in Settings). */
const KEY = 'today.onOpen'

export function showTodayOnOpen(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

export function setShowTodayOnOpen(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    /* storage unavailable */
  }
}

/** Show it again after you've been away this long. */
export const AWAY_MS = 30 * 60 * 1000
