import { useEffect, useRef, useState } from 'react'
import {
  accountsBaseUrl,
  fetchAccount,
  loginAccount,
  logoutAccount,
  registerAccount,
  type LkUser,
} from '../lkAccount'

type Props = {
  canPrefill: boolean
  onApplyName: (displayName: string) => void
}

export default function LkAccountBar(props: Props) {
  if (!accountsBaseUrl()) return null
  return <LkAccountBarLive {...props} />
}

function LkAccountBarLive({ canPrefill, onApplyName }: Props) {
  const [user, setUser] = useState<LkUser | null>(null)
  const [mode, setMode] = useState<'closed' | 'login' | 'signup'>('closed')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const applied = useRef(false)
  const applyRef = useRef(onApplyName)
  applyRef.current = onApplyName

  useEffect(() => {
    let cancel = false
    void fetchAccount().then((next) => {
      if (!cancel) setUser(next)
    })
    return () => {
      cancel = true
    }
  }, [])

  useEffect(() => {
    if (!user || applied.current || !canPrefill) return
    applied.current = true
    applyRef.current(user.displayName)
  }, [user, canPrefill])

  async function submit() {
    if (!email.trim() || !password || (mode === 'signup' && !name.trim())) {
      setError(mode === 'signup' ? 'Enter your email, password, and name' : 'Enter your email and password')
      return
    }
    setBusy(true)
    setError('')
    try {
      const next =
        mode === 'signup'
          ? await registerAccount(email, password, name)
          : await loginAccount(email, password)
      setUser(next)
      setMode('closed')
      setPassword('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in')
    } finally {
      setBusy(false)
    }
  }

  if (user) {
    return (
      <div className="lk-account-bar">
        <p className="lk-account-note">Signed in as {user.displayName}</p>
        <div className="lk-account-actions">
          <button type="button" className="lk-account-btn" onClick={() => onApplyName(user.displayName)}>
            Use this name
          </button>
          <button
            type="button"
            className="lk-account-btn"
            onClick={() => {
              void logoutAccount().then(() => setUser(null))
            }}
          >
            Sign out
          </button>
        </div>
      </div>
    )
  }

  if (mode === 'closed') {
    return (
      <div className="lk-account-bar">
        <button type="button" className="lk-account-btn" onClick={() => setMode('login')}>
          Sign in to Liquid Kourage
        </button>
      </div>
    )
  }

  return (
    <div
      className="lk-account-bar"
      onKeyDown={(event) => {
        if (event.key !== 'Enter') return
        event.preventDefault()
        event.stopPropagation()
        void submit()
      }}
    >
      <label className="player-join-label" htmlFor="lk-email">
        Email
        <input
          id="lk-email"
          className="player-join-input"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <label className="player-join-label" htmlFor="lk-password">
        Password
        <input
          id="lk-password"
          className="player-join-input"
          type="password"
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      {mode === 'signup' ? (
        <label className="player-join-label" htmlFor="lk-name">
          Name
          <input
            id="lk-name"
            className="player-join-input"
            type="text"
            autoComplete="nickname"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
      ) : null}
      {error ? <p className="player-join-error">{error}</p> : null}
      <div className="lk-account-actions">
        <button type="button" className="lk-account-btn" disabled={busy} onClick={() => void submit()}>
          {mode === 'signup' ? 'Create account' : 'Sign in'}
        </button>
        <button
          type="button"
          className="lk-account-btn"
          onClick={() => {
            setError('')
            setMode(mode === 'signup' ? 'login' : 'signup')
          }}
        >
          {mode === 'signup' ? 'Have an account?' : 'Create account'}
        </button>
        <button type="button" className="lk-account-btn" onClick={() => setMode('closed')}>
          Cancel
        </button>
      </div>
    </div>
  )
}
