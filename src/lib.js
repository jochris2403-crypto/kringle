import { createClient } from '@supabase/supabase-js'
import { useEffect, useRef } from 'react'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const configured = Boolean(url && key)
export const supabase = configured ? createClient(url, key) : null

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
