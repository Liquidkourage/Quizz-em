import { useEffect, useRef, useState } from 'react'
import {
  accountsBaseUrl,
  fetchAccount,
  changeAccountPassword,
  updateDisplayName,
  loginAccount,
  logoutAccount,
  registerAccount,
  requestPasswordReset,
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
  const [mode, setMode] = useState<'closed' | 'login' | 'signup' | 'forgot' | 'password'>('closed')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [notice, setNotice] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [accountName, setAccountName] = useState('')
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
    if (user) setAccountName(user.displayName)
    if (!user || applied.current || !canPrefill) return
    applied.current = true
    applyRef.current(user.displayName)
  }, [user, canPrefill])

  async function submit() {
    setError('')
    setNotice('')
    if (mode === 'forgot') {
      if (!email.trim()) {
        setError('Enter your email')
        return
      }
      setBusy(true)
      try {
        setNotice(await requestPasswordReset(email.trim()))
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not send the reset email')
      } finally {
        setBusy(false)
      }
      return
    }
    if (mode === 'password') {
      if (!currentPassword || newPassword.length < 8) {
        setError('Enter your current password and a new password of at least 8 characters')
        return
      }
      setBusy(true)
      try {
        setNotice(await changeAccountPassword(currentPassword, newPassword))
        setCurrentPassword('')
        setNewPassword('')
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not change the password')
      } finally {
        setBusy(false)
      }
      return
    }
    if (!email.trim() || !password || (mode === 'signup' && !name.trim())) {
      setError(mode === 'signup' ? 'Enter your email, password, and name' : 'Enter your email and password')
      return
    }
    setBusy(true)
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

  async function saveName() {
    const next = accountName.trim()
    if (!next) {
      setError('Enter a name')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const saved = await updateDisplayName(next)
      if (saved) {
        setUser(saved)
        setAccountName(saved.displayName)
        setNotice('Name saved for every game.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the name')
    } finally {
      setBusy(false)
    }
  }

  if (user && mode !== 'password') {
    return (
      <div className="lk-account-bar">
        <label className="player-join-label" htmlFor="lk-account-name">
          Your name
          <input
            id="lk-account-name"
            className="player-join-input"
            type="text"
            maxLength={80}
            autoComplete="nickname"
            value={accountName}
            onChange={(event) => setAccountName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              event.preventDefault()
              event.stopPropagation()
              void saveName()
            }}
          />
        </label>
        <p className="lk-account-note">This fills an empty join box. It does not change a name already in the game.</p>
        {notice ? <p className="lk-account-note">{notice}</p> : null}
        {error ? <p className="player-join-error">{error}</p> : null}
        <div className="lk-account-actions">
          <button type="button" className="lk-account-btn" disabled={busy} onClick={() => void saveName()}>
            Save name
          </button>
          <button type="button" className="lk-account-btn" onClick={() => onApplyName(user.displayName)}>
            Use this name
          </button>
          <button type="button" className="lk-account-btn" onClick={() => { setError(''); setNotice(''); setMode('password') }}>
            Change password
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
      {mode !== 'password' ? (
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
      ) : null}
      {mode === 'password' ? (
        <>
          <label className="player-join-label" htmlFor="lk-current-password">
            Current password
            <input
              id="lk-current-password"
              className="player-join-input"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
          </label>
          <label className="player-join-label" htmlFor="lk-new-password">
            New password
            <input
              id="lk-new-password"
              className="player-join-input"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
          </label>
        </>
      ) : null}
      {mode === 'login' || mode === 'signup' ? (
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
      ) : null}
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
      {notice ? <p className="lk-account-note">{notice}</p> : null}
      <div className="lk-account-actions">
        <button type="button" className="lk-account-btn" disabled={busy} onClick={() => void submit()}>
          {mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Email reset link' : mode === 'password' ? 'Update password' : 'Sign in'}
        </button>
        {mode === 'login' ? (
          <button type="button" className="lk-account-btn" onClick={() => { setError(''); setNotice(''); setMode('forgot') }}>
            Forgot password?
          </button>
        ) : null}
        {mode === 'login' || mode === 'signup' ? (
          <button
            type="button"
            className="lk-account-btn"
            onClick={() => {
              setError('')
              setNotice('')
              setMode(mode === 'signup' ? 'login' : 'signup')
            }}
          >
            {mode === 'signup' ? 'Have an account?' : 'Create account'}
          </button>
        ) : null}
        <button type="button" className="lk-account-btn" onClick={() => { setError(''); setNotice(''); setMode(user ? 'closed' : 'login') }}>
          Cancel
        </button>
      </div>
    </div>
  )
}
