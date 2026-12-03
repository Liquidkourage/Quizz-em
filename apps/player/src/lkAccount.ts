export type LkUser = {
  id: string
  email: string
  displayName: string
  avatar?: string
}

export function accountsBaseUrl(): string {
  const raw = import.meta.env.VITE_LK_ACCOUNTS_URL
  return typeof raw === 'string' ? raw.trim().replace(/\/$/, '') : ''
}

/** A name already chosen for this room, including one from the invite link, stays put. */
export function shouldPrefillJoinName(prefs: {
  firstName: string
  lastInitial: string
  nameFromUrl: boolean
}): boolean {
  if (prefs.nameFromUrl) return false
  return prefs.firstName.trim() === '' && prefs.lastInitial.trim() === ''
}

async function request(path: string, init?: RequestInit): Promise<LkUser | null> {
  const url = accountsBaseUrl()
  if (!url) return null
  const response = await fetch(`${url}${path}`, {
    credentials: 'include',
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  })
  const body = (await response.json().catch(() => ({}))) as { user?: LkUser | null; message?: string }
  if (!response.ok) throw new Error(body.message || 'Could not sign in')
  return body.user ?? null
}

export async function fetchAccount(): Promise<LkUser | null> {
  if (!accountsBaseUrl()) return null
  try {
    return await request('/v1/me')
  } catch {
    return null
  }
}

export function loginAccount(email: string, password: string): Promise<LkUser | null> {
  return request('/v1/login', { method: 'POST', body: JSON.stringify({ email, password }) })
}

export function registerAccount(email: string, password: string, displayName: string): Promise<LkUser | null> {
  return request('/v1/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, displayName }),
  })
}

export async function logoutAccount(): Promise<void> {
  if (!accountsBaseUrl()) return
  try {
    await request('/v1/logout', { method: 'POST' })
  } catch {
    /* the join form still works */
  }
}
