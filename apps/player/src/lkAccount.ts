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

export async function requestPasswordReset(email: string): Promise<string> {
  const url = accountsBaseUrl()
  if (!url) throw new Error('Password reset email is not available right now.')
  const response = await fetch(`${url}/v1/password/forgot`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  })
  const body = (await response.json().catch(() => ({}))) as { message?: string }
  if (!response.ok) throw new Error(body.message || 'Could not send the reset email.')
  return body.message || 'If that email has an account, we sent a reset link.'
}

export async function changeAccountPassword(currentPassword: string, newPassword: string): Promise<string> {
  const url = accountsBaseUrl()
  if (!url) throw new Error('Sign in required')
  const response = await fetch(`${url}/v1/password/change`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword, newPassword }),
  })
  const body = (await response.json().catch(() => ({}))) as { message?: string }
  if (!response.ok) throw new Error(body.message || 'Could not change the password.')
  return body.message || 'Password updated.'
}

export function updateDisplayName(displayName: string): Promise<LkUser | null> {
  return request('/v1/me', { method: 'PATCH', body: JSON.stringify({ displayName }) })
}

export async function logoutAccount(): Promise<void> {
  if (!accountsBaseUrl()) return
  try {
    await request('/v1/logout', { method: 'POST' })
  } catch {
    /* the join form still works */
  }
}
