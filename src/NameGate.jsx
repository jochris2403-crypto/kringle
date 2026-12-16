import React, { useState } from 'react'
import { supabase, errText } from './lib.js'
import { Logo } from './ui.jsx'

// Shown once to accounts created before display names existed.
export default function NameGate({ username, onDone }) {
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    const { error } = await supabase.rpc('set_display_name', { p_display: name })
    setBusy(false)
    if (error) return setErr(errText(error))
    onDone()
  }
  return (
    <main className="center-page">
      <form className="card signin" onSubmit={submit}>
        <Logo size={56} />
        <div>
          <h1 className="serif big">Choose your display name</h1>
          <p className="muted">Welcome back, @{username}. Pick the name others will see in rooms, chat and tasks. You will still sign in with your username.</p>
        </div>
        <div className="stack tight">
          <label htmlFor="dn" className="strong">Display name</label>
          <input id="dn" value={name} maxLength={30} autoFocus placeholder="The name others will see" autoComplete="nickname"
            onChange={(e) => { setName(e.target.value); setErr('') }} />
        </div>
        {err && <div className="err" role="alert">{err}</div>}
        <button className="btn pine" type="submit" disabled={!name.trim() || busy}>{busy ? 'Saving…' : 'Continue'}</button>
      </form>
    </main>
  )
}
