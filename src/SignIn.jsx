import React, { useEffect, useState } from 'react'
import { supabase, errText } from './lib.js'
import { Logo, Icon } from './ui.jsx'

// Usernames are turned into a private placeholder email so Supabase password auth can be used.
const emailFor = (n) => `${n.trim().toLowerCase()}@kringle.app`
function PasswordInput({ id, value, onChange, placeholder, autoComplete }) {
  const [show, setShow] = useState(false)
  return (
    <div className="pw-wrap">
      <input id={id} type={show ? 'text' : 'password'} value={value} placeholder={placeholder}
        autoComplete={autoComplete} autoCapitalize="off" spellCheck="false" onChange={onChange} />
      <button type="button" className="eye" onClick={() => setShow(!show)} aria-pressed={show}
        aria-label={show ? 'Hide password' : 'Show password'}><Icon name={show ? 'eyeoff' : 'eye'} /></button>
    </div>
  )
}

const HINT = '3 to 16 letters, numbers or underscores.'

export default function SignIn({ onDone, invited }) {
  const [mode, setMode] = useState('signup') // signup | signin
  const [name, setName] = useState('')
  const [display, setDisplay] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [status, setStatus] = useState('idle') // idle | checking | ok | bad
  const [msg, setMsg] = useState(HINT)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const signup = mode === 'signup'

  useEffect(() => {
    setErr('')
    const n = name.trim()
    if (!signup) { setStatus('idle'); setMsg(''); return }
    if (!n) { setStatus('idle'); setMsg(HINT); return }
    if (!/^[A-Za-z0-9_]+$/.test(n)) { setStatus('bad'); setMsg('Use only letters, numbers and underscores.'); return }
    if (n.length < 3) { setStatus('bad'); setMsg('At least 3 characters.'); return }
    setStatus('checking'); setMsg('Checking…')
    let stale = false
    const t = setTimeout(async () => {
      const { data, error } = await supabase.rpc('username_available', { p: n })
      if (stale) return
      if (error) { setStatus('bad'); setMsg(errText(error)); return }
      setStatus(data ? 'ok' : 'bad')
      setMsg(data ? `@${n} is available.` : `@${n} is taken. Try another name.`)
    }, 350)
    return () => { stale = true; clearTimeout(t) }
  }, [name, mode])

  const pwShort = signup && pw.length > 0 && pw.length < 6
  const pwMismatch = signup && pw2.length > 0 && pw !== pw2
  const ready = signup
    ? status === 'ok' && display.trim().length > 0 && pw.length >= 6 && pw === pw2
    : name.trim().length >= 3 && pw.length > 0

  async function submit(e) {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true); setErr('')
    const n = name.trim()
    try {
      if (signup) {
        const { data, error } = await supabase.auth.signUp({ email: emailFor(n), password: pw })
        if (error) throw new Error(/registered/i.test(error.message) ? `@${n} is taken. Try another name.` : error.message)
        if (!data.session) throw new Error('Sign-ups need "Confirm email" switched off in Supabase (see README).')
        const { error: e2 } = await supabase.rpc('claim_username', { p: n, p_display: display.trim() })
        if (e2) { await supabase.auth.signOut(); throw e2 }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: emailFor(n), password: pw })
        if (error) throw new Error('That username and password do not match.')
      }
      onDone()
    } catch (e2) { setErr(errText(e2)) } finally { setBusy(false) }
  }

  const color = status === 'ok' ? 'var(--pine)' : status === 'bad' ? 'var(--berry-dk)' : 'var(--muted)'
  return (
    <main className="center-page">
      <form className="card signin" onSubmit={submit}>
        <Logo size={56} />
        <div>
          <h1 className="serif big">Tasks, given quietly.</h1>
          <p className="muted">Everyone sees who a task is for. Only you see who gave it.</p>
          {invited && <div className="invite-note"><Icon name="gift" size={18} stroke={2} /><span>You have been invited to a room. Sign in or create an account and you will join it automatically.</span></div>}
        </div>

        <div className="seg" role="group" aria-label="Sign in or create account">
          <button type="button" aria-pressed={signup} onClick={() => setMode('signup')}>Create account</button>
          <button type="button" aria-pressed={!signup} onClick={() => setMode('signin')}>Sign in</button>
        </div>

        <div className="stack tight">
          <label htmlFor="username" className="strong">Username</label>
          <div className="prefix-wrap">
            <span aria-hidden="true">@</span>
            <input id="username" value={name} maxLength={16} placeholder="your_name" autoComplete="username"
              autoCapitalize="off" spellCheck="false" onChange={(e) => setName(e.target.value)}
              style={{ paddingLeft: 32, borderColor: signup && status === 'ok' ? 'var(--pine)' : signup && status === 'bad' ? 'var(--berry)' : undefined }} />
          </div>
          {signup && (
            <div className="status" style={{ color }} aria-live="polite">
              {status === 'ok' && <Icon name="check" size={16} stroke={2.6} />}
              {status === 'bad' && <Icon name="x" size={16} stroke={2.6} />}
              <span>{msg}</span>
            </div>
          )}
        </div>

        {signup && (
          <div className="stack tight">
            <label htmlFor="display" className="strong">Display name</label>
            <input id="display" value={display} maxLength={30} placeholder="The name others will see" autoComplete="nickname"
              onChange={(e) => setDisplay(e.target.value)} />
            <span className="muted small">Shown in rooms, chat and tasks. Your username is only for signing in.</span>
          </div>
        )}

        <div className="stack tight">
          <label htmlFor="password" className="strong">Password</label>
          <PasswordInput id="password" value={pw} placeholder={signup ? 'At least 6 characters' : 'Your password'}
            autoComplete={signup ? 'new-password' : 'current-password'} onChange={(e) => setPw(e.target.value)} />
          {pwShort && <div className="status" style={{ color: 'var(--berry-dk)' }}><Icon name="x" size={16} stroke={2.6} /><span>At least 6 characters.</span></div>}
        </div>

        {signup && (
          <div className="stack tight">
            <label htmlFor="password2" className="strong">Confirm password</label>
            <PasswordInput id="password2" value={pw2} placeholder="Type it again" autoComplete="new-password"
              onChange={(e) => setPw2(e.target.value)} />
            {pwMismatch && <div className="status" style={{ color: 'var(--berry-dk)' }}><Icon name="x" size={16} stroke={2.6} /><span>Passwords do not match.</span></div>}
          </div>
        )}

        {err && <div className="status" style={{ color: 'var(--berry-dk)' }} role="alert"><Icon name="x" size={16} stroke={2.6} /><span>{err}</span></div>}
        <button className="btn pine" type="submit" disabled={!ready || busy}>
          {busy ? 'One moment…' : signup ? 'Create account' : 'Sign in'}
        </button>
      </form>
    </main>
  )
}
