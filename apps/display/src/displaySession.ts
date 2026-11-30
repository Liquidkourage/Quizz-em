const DISPLAY_VENUE_STORAGE_KEY = 'qhe-display-venue'
const DISPLAY_SCREEN_STORAGE_KEY = 'qhe-display-screen'
const SCREEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function normalizeDisplayVenue(value: string | null | undefined): string | null {
  const trimmed = value?.trim().toUpperCase() ?? ''
  if (!trimmed || trimmed === 'PAIRING') return null
  return trimmed
}

/** A room in the address wins. Otherwise a saved pairing resumes. Otherwise the TV waits for a code. */
export function displayVenueOnBoot(
  urlRoom: string | null | undefined,
  savedVenue: string | null | undefined,
): string | null {
  return normalizeDisplayVenue(urlRoom) ?? normalizeDisplayVenue(savedVenue)
}

export function mintDisplayScreenCode(randomByte: () => number = () => Math.floor(Math.random() * 32)): string {
  let code = ''
  for (let i = 0; i < 4; i++) {
    code += SCREEN_ALPHABET[Math.abs(randomByte()) % SCREEN_ALPHABET.length]!
  }
  return code
}

export function readSavedDisplayVenue(): string | null {
  if (typeof localStorage === 'undefined') return null
  try {
    return normalizeDisplayVenue(localStorage.getItem(DISPLAY_VENUE_STORAGE_KEY))
  } catch {
    return null
  }
}

export function persistDisplayVenue(venue: string): void {
  const next = normalizeDisplayVenue(venue)
  if (!next || typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(DISPLAY_VENUE_STORAGE_KEY, next)
  } catch {
    /* private mode */
  }
}

/**
 * The monitor's address bar is the top window. The picture itself is a frame, so a room
 * written from inside that frame has to land on the top window or a refresh loses it.
 */
export function displayAddressOwner<T>(self: T, top: T | null): T {
  if (top && top !== self) return top
  return self
}

function monitorWindow(): Window {
  const self: Window = window
  try {
    return displayAddressOwner(self, self.top)
  } catch {
    return self
  }
}

/** The public address keeps the room the host just set, including after a refresh. */
export function displayAddressWithRoom(href: string, venue: string): string {
  const code = normalizeDisplayVenue(venue)
  const url = new URL(href)
  if (code) url.searchParams.set('room', code)
  return url.toString()
}

export function publishDisplayVenue(venue: string): void {
  persistDisplayVenue(venue)
  if (typeof window === 'undefined') return
  const owner = monitorWindow()
  const next = displayAddressWithRoom(owner.location.href, venue)
  owner.history.replaceState(owner.history.state, '', next)
}

export function clearSavedDisplayVenue(): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.removeItem(DISPLAY_VENUE_STORAGE_KEY)
  } catch {
    /* private mode */
  }
}

/** Stable per browser so the host can tell two TVs apart after a refresh. */
export function readOrCreateDisplayScreenCode(): string {
  if (typeof localStorage === 'undefined') return mintDisplayScreenCode()
  try {
    const existing = localStorage.getItem(DISPLAY_SCREEN_STORAGE_KEY)?.trim().toUpperCase() ?? ''
    if (/^[A-Z2-9]{4}$/.test(existing)) return existing
    const next = mintDisplayScreenCode()
    localStorage.setItem(DISPLAY_SCREEN_STORAGE_KEY, next)
    return next
  } catch {
    return mintDisplayScreenCode()
  }
}

export function displayScreenLabel(): string {
  return `Quizz'em TV ${readOrCreateDisplayScreenCode()}`
}

/** Drop a bookmarked room so a released TV stays on the pairing screen after refresh. */
export function stripDisplayVenueFromAddress(): void {
  if (typeof window === 'undefined') return
  const owner = monitorWindow()
  const url = new URL(owner.location.href)
  url.searchParams.delete('room')
  url.searchParams.delete('table')
  const next = `${url.pathname}${url.search}${url.hash}`
  owner.history.replaceState(owner.history.state, '', next)
}
