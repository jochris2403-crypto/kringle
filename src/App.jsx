import React, { useCallback, useEffect, useRef, useState } from 'react'
import { supabase, configured, useLive, captureInvite, getInvite, clearInvite } from './lib.js'
import { Logo, Icon, Sheet } from './ui.jsx'
import SignIn from './SignIn.jsx'
import Home from './Home.jsx'
import Room from './Room.jsx'
import Alerts from './Alerts.jsx'
import NameGate from './NameGate.jsx'

captureInvite()

export default function App() {
  const [boot, setBoot] = useState(true)
  const [me, setMe] = useState(null)
  const [view, setView] = useState({ name: 'home' }) // home | room | alerts
  const [notifs, setNotifs] = useState([])
  const [toast, setToast] = useState('')
  const timer = useRef()
  const [invite, setInvite] = useState(getInvite())
  const joining = useRef(false)
  const [confirmOut, setConfirmOut] = useState(false)

  const flash = useCallback((m) => {
    setToast(m); clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(''), 3800)
  }, [])

  const loadMe = useCallback(async () => {
    const { data: s } = await supabase.auth.getSession()
    if (!s.session) { setMe(null); setBoot(false); return }
    const { data } = await supabase.from('profiles').select('id, username, display_name').eq('id', s.session.user.id).maybeSingle()
    setMe(data || null)
    setBoot(false)
  }, [])

  useEffect(() => { if (configured) loadMe(); else setBoot(false) }, [loadMe])

  const loadNotifs = useCallback(async () => {
    if (!me) return
    const { data } = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50)
    setNotifs(data || [])
  }, [me])

  useEffect(() => { loadNotifs() }, [loadNotifs])
  useLive('notifs-' + (me ? me.id : 'none'), me ? [{ table: 'notifications', filter: `user_id=eq.${me.id}` }] : [], loadNotifs)

  // After signing in (or if already signed in), an invite link joins the room straight away.
  useEffect(() => {
    if (!invite || !me || !me.display_name || joining.current) return
    joining.current = true
    ;(async () => {
      const { data, error } = await supabase.rpc('join_room', { p_code: invite })
      let id = data
      if (error && /already in this room/i.test(error.message)) {
        const r = await supabase.from('rooms').select('id').eq('code', invite).maybeSingle()
        id = r.data && r.data.id
        if (id) flash('Welcome back to the room.')
      } else if (error) {
        flash(error.message)
      } else {
        flash('You joined the room.')
      }
      clearInvite(); setInvite(null); joining.current = false
      if (id) setView({ name: 'room', roomId: id, tab: 'tasks' })
    })()
  }, [invite, me, flash])

  async function openNotif(n) {
    if (!n.read) { await supabase.from('notifications').update({ read: true }).eq('id', n.id); loadNotifs() }
    if (n.room_id) setView({ name: 'room', roomId: n.room_id, tab: 'tasks', focusTask: n.task_id || null })
  }

  async function signOut() {
    await supabase.auth.signOut()
    setConfirmOut(false)
    setMe(null); setNotifs([]); setView({ name: 'home' })
  }

  if (!configured) {
    return (
      <main className="center-page"><div className="card signin">
        <Logo size={48} />
        <h1 className="serif big">Almost there</h1>
        <p className="muted">Secret Elf needs its Supabase keys. Copy <code>.env.example</code> to <code>.env</code>, fill in the two values, and restart. The README has the steps.</p>
      </div></main>
    )
  }
  if (boot) return <div className="center-page muted">Loading…</div>

  const unread = notifs.filter((n) => !n.read).length
  const inRoom = view.name === 'room'
  const goBell = () => (inRoom ? setView({ ...view, tab: 'alerts' }) : setView({ name: 'alerts' }))

  return (
    <>
      <div className="garland" />
      {!me ? <SignIn onDone={loadMe} invited={!!invite} /> : !me.display_name ? <NameGate username={me.username} onDone={loadMe} /> : (
        <>
          <header className="topbar">
            <button className="brand" onClick={() => setView({ name: 'home' })} aria-label="Go to my rooms">
              <Logo /><span className="serif">Secret Elf</span>
            </button>
            <div className="grow" />
            <button className="bell" onClick={goBell} aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>
              <Icon name="bell" />
              {unread > 0 && <span className="badge">{unread}</span>}
            </button>
            <div className="userchip">
              <span>{me.display_name}</span>
              <button onClick={() => setConfirmOut(true)} aria-label="Log out"><Icon name="leave" size={16} /></button>
            </div>
          </header>

          {view.name === 'home' && <Home me={me} onOpen={(id) => setView({ name: 'room', roomId: id, tab: 'tasks' })} flash={flash} />}
          {view.name === 'alerts' && (
            <main className="page"><button className="back-link" onClick={() => setView({ name: 'home' })}><Icon name="back" size={18} /> Back</button>
              <Alerts notifs={notifs} reload={loadNotifs} onOpen={openNotif} /></main>
          )}
          {inRoom && (
            <Room key={view.roomId} me={me} roomId={view.roomId} tab={view.tab} setTab={(tab) => setView({ ...view, tab })}
              onLeave={() => setView({ name: 'home' })} flash={flash} notifs={notifs} unread={unread} reloadNotifs={loadNotifs}
              onOpenNotif={openNotif} focusTask={view.focusTask} onFocused={() => setView((v) => ({ ...v, focusTask: null }))} />
          )}
        </>
      )}
      {confirmOut && (
        <Sheet title="Log out?" onClose={() => setConfirmOut(false)}>
          <p className="muted">You will need your username and password to sign back in.</p>
          <div className="row" style={{ gap: 10 }}>
            <button className="btn outline" style={{ flex: 1 }} onClick={() => setConfirmOut(false)}>Stay signed in</button>
            <button className="btn berry" style={{ flex: 1 }} onClick={signOut}>Log out</button>
          </div>
        </Sheet>
      )}
      <div className="toast-wrap" role="status" aria-live="polite">{toast && <div className="toast">{toast}</div>}</div>
    </>
  )
}
