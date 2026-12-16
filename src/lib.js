import { createClient } from '@supabase/supabase-js'
import { useEffect, useRef } from 'react'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const configured = Boolean(url && key)
export const supabase = configured ? createClient(url, key) : null

// Invite links look like  .../#join=ABC-1234 . The code is remembered so it survives signing in or creating an account.
const INVITE_KEY = 'secretelf.invite'
export function captureInvite() {
  try {
    const m = window.location.hash.match(/join=([A-Za-z0-9-]{3,20})/)
    if (m) {
      localStorage.setItem(INVITE_KEY, m[1].toUpperCase())
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }
  } catch (e) { /* storage unavailable */ }
}
export const getInvite = () => { try { return localStorage.getItem(INVITE_KEY) } catch (e) { return null } }
export const clearInvite = () => { try { localStorage.removeItem(INVITE_KEY) } catch (e) { /* ignore */ } }
export const inviteLink = (code) => `${window.location.origin}${window.location.pathname}#join=${code}`

export const NAME_RE = /^[A-Za-z0-9_]{3,16}$/

// Runs `reload` when any of the given tables change (live), and every 20 s as a safety net.
export function useLive(channel, specs, reload) {
  const fn = useRef(reload)
  fn.current = reload
  useEffect(() => {
    if (!supabase) return
    const ch = supabase.channel(channel)
    specs.forEach((s) => ch.on('postgres_changes', { event: '*', schema: 'public', ...s }, () => fn.current()))
    ch.subscribe()
    const timer = setInterval(() => { if (!document.hidden) fn.current() }, 20000)
    return () => { clearInterval(timer); supabase.removeChannel(ch) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel])
}

export function errText(e) {
  return (e && e.message) || 'Something went wrong. Please try again.'
}
