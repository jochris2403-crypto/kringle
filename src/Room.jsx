import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase, errText, useLive, inviteLink } from './lib.js'
import { Icon, Sheet } from './ui.jsx'
import Alerts from './Alerts.jsx'

const FILTERS = [['all', 'All tasks'], ['forme', 'For me'], ['byme', 'By me'], ['others', 'Others']]
const EMPTY = {
  all: 'No tasks yet. Give the first one above.',
  forme: 'Nothing for you right now.',
  byme: 'You have not given any tasks yet.',
  others: 'No tasks between other people yet.',
}

function TaskForm({ roomId, others, flash, onDone }) {
  const [to, setTo] = useState('')
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const ok = to && text.trim() && !busy
  async function submit(e) {
    e.preventDefault()
    if (!ok) return
    setBusy(true)
    const { error } = await supabase.rpc('create_task', { p_room: roomId, p_receiver: to, p_title: text })
    setBusy(false)
    if (error) return setErr(errText(error))
    const name = others.find((m) => m.id === to)?.name
    flash(`Task sent to ${name}. They have been notified.`)
    setTo(''); setText(''); setErr(''); onDone && onDone()
  }
  return (
    <form className="stack" onSubmit={submit}>
      <div className="task-fields">
        <label className="muted strong small field-to">To
          <select value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="">Choose a person</option>
            {others.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        <label className="muted strong small field-text">Task
          <input value={text} maxLength={120} placeholder="Write your own task…" autoComplete="off" onChange={(e) => setText(e.target.value)} />
        </label>
      </div>
      {err && <div className="err">{err}</div>}
      <div className="row between wrap">
        <span className="muted small grow">You choose the person and the task. Your name stays hidden from everyone else.</span>
        <button className="btn berry" type="submit" disabled={!ok}>Post task</button>
      </div>
    </form>
  )
}

function Tasks({ me, roomId, members, flash, focusTask, onFocused }) {
  const [tasks, setTasks] = useState(null)
  const [given, setGiven] = useState(new Set())
  const [filter, setFilter] = useState('all')
  const [sheet, setSheet] = useState(false)
  const [hl, setHl] = useState(null)

  const load = useCallback(async () => {
    const [t, g] = await Promise.all([
      supabase.from('tasks').select('id, receiver_id, title, done, created_at').eq('room_id', roomId).order('created_at', { ascending: false }),
      supabase.from('task_givers').select('task_id'),
    ])
    setTasks(t.data || [])
    setGiven(new Set((g.data || []).map((x) => x.task_id)))
  }, [roomId])
  useEffect(() => { load() }, [load])
  useLive('tasks-' + roomId, [{ table: 'tasks', filter: `room_id=eq.${roomId}` }], load)

  // Opened from a notification: show every task, scroll to that one and highlight it briefly.
  useEffect(() => {
    if (!focusTask || !tasks) return
    setFilter('all'); setHl(focusTask)
    setTimeout(() => { const el = document.getElementById('task-' + focusTask); if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }) }, 120)
    setTimeout(() => setHl(null), 3200)
    onFocused && onFocused()
  }, [focusTask, tasks])

  const nameOf = (id) => members.find((m) => m.id === id)?.name || 'someone'
  const others = members.filter((m) => m.id !== me.id)
  const match = {
    all: () => true,
    forme: (t) => t.receiver_id === me.id,
    byme: (t) => given.has(t.id),
    others: (t) => t.receiver_id !== me.id && !given.has(t.id),
  }
  const list = (tasks || []).filter(match[filter])

  async function complete(id) {
    const { error } = await supabase.rpc('complete_task', { p_task: id })
    if (error) return flash(errText(error))
    flash('Marked complete. The giver has been notified and stays anonymous.')
    load()
  }

  return (
    <>
      <div className="card stack only-desktop">
        <h2 className="serif">Give a task</h2>
        <TaskForm roomId={roomId} others={others} flash={flash} />
      </div>

      <div className="filters" role="group" aria-label="Filter tasks">
        {FILTERS.map(([k, label]) => (
          <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {label} <span className="count">{(tasks || []).filter(match[k]).length}</span>
          </button>
        ))}
      </div>

      {tasks && list.length === 0 && <div className="empty">{EMPTY[filter]}</div>}
      {list.map((t) => {
        const mineTo = t.receiver_id === me.id
        const mineBy = given.has(t.id)
        const stripe = t.done ? 'var(--pine)' : mineTo ? 'var(--berry)' : 'var(--gold)'
        return (
          <article key={t.id} id={'task-' + t.id} className={'card task' + (hl === t.id ? ' hl' : '')} style={{ boxShadow: `inset 4px 0 0 ${stripe}` }}>
            <div className="row between wrap">
              <span className={'chip ' + (t.done ? 'green' : 'gold')}>{t.done ? 'Completed' : 'Open'}</span>
              {mineTo ? <span className="tag">For you</span> : mineBy ? <span className="tag">Given by you</span> : null}
            </div>
            <div className="serif task-title">{t.title}</div>
            <div className="row wrap small muted meta">
              <span>To <strong>{mineTo ? 'You' : nameOf(t.receiver_id)}</strong></span>
              <span className="row">From {!mineBy && <Icon name="eyeoff" size={15} stroke={2} />} <strong>{mineBy ? 'You' : 'Anonymous'}</strong></span>
            </div>
            {mineTo && !t.done && <button className="btn pine start" onClick={() => complete(t.id)}><Icon name="check" size={18} stroke={2.6} /> Mark as complete</button>}
            {t.done && mineTo && <div className="small done-note">Done. The giver was notified.</div>}
          </article>
        )
      })}

      <button className="fab only-mobile" onClick={() => setSheet(true)}><Icon name="plus" stroke={2.4} /> Give a task</button>
      {sheet && <Sheet title="Give a task" onClose={() => setSheet(false)}><TaskForm roomId={roomId} others={others} flash={flash} onDone={() => setSheet(false)} /></Sheet>}
    </>
  )
}

function Chat({ me, roomId }) {
  const [msgs, setMsgs] = useState(null)
  const [text, setText] = useState('')
  const end = useRef()
  const load = useCallback(async () => {
    const { data } = await supabase.from('messages').select('id, user_id, body, created_at, profiles(username, display_name)')
      .eq('room_id', roomId).order('created_at', { ascending: false }).limit(200)
    setMsgs((data || []).reverse())
  }, [roomId])
  useEffect(() => { load() }, [load])
  useLive('chat-' + roomId, [{ table: 'messages', filter: `room_id=eq.${roomId}` }], load)
  useEffect(() => { end.current && end.current.scrollIntoView({ block: 'end' }) }, [msgs])

  async function send(e) {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    setText('')
    await supabase.from('messages').insert({ room_id: roomId, user_id: me.id, body })
    load()
  }
  return (
    <section className="card chat" aria-label="Room chat">
      <div className="chat-log">
        {msgs && msgs.length === 0 && <div className="muted center">No messages yet. Say something merry.</div>}
        {(msgs || []).map((m) => {
          const mine = m.user_id === me.id
          return (
            <div key={m.id} className={'msg ' + (mine ? 'mine' : '')}>
              <span className="small muted strong">{mine ? 'You' : (m.profiles?.display_name || m.profiles?.username || '?')}</span>
              <div className="bubble">{m.body}</div>
            </div>
          )
        })}
        <div ref={end} />
      </div>
      <form className="row chat-form" onSubmit={send}>
        <input aria-label="Message" value={text} maxLength={500} placeholder="Write a message…" autoComplete="off" onChange={(e) => setText(e.target.value)} />
        <button className="btn pine send" type="submit" aria-label="Send message"><Icon name="send" /></button>
      </form>
    </section>
  )
}

export default function Room({ me, roomId, tab, setTab, onLeave, flash, notifs, unread, reloadNotifs, onOpenNotif, focusTask, onFocused }) {
  const [room, setRoom] = useState(null)
  const [members, setMembers] = useState([])
  const leaveRef = useRef(onLeave)
  leaveRef.current = onLeave

  const load = useCallback(async () => {
    const [r, m] = await Promise.all([
      supabase.from('rooms').select('id, name, code, owner_id').eq('id', roomId).maybeSingle(),
      supabase.from('room_members').select('user_id, profiles(username, display_name)').eq('room_id', roomId),
    ])
    if (!r.data) return leaveRef.current()
    setRoom(r.data)
    setMembers((m.data || []).map((x) => ({ id: x.user_id, name: x.profiles?.display_name || x.profiles?.username || '?' })))
  }, [roomId])
  useEffect(() => { load() }, [load])
  useLive('members-' + roomId, [{ table: 'room_members', filter: `room_id=eq.${roomId}` }], load)

  const ownerName = useMemo(() => (room ? members.find((m) => m.id === room.owner_id)?.name : ''), [room, members])

  async function openDrive() {
    // The link is only fetched at the moment of the click and is never rendered on the page.
    const w = window.open('', '_blank')
    const { data, error } = await supabase.rpc('get_drive_url', { p_room: roomId })
    if (error || !data) { if (w) w.close(); return flash(errText(error)) }
    if (w) w.location.href = data
    else flash('Your browser blocked the new tab. Allow pop-ups and try again.')
  }

  async function share() {
    const url = inviteLink(room.code)
    const text = `Join my room "${room.name}" on Secret Elf`
    try {
      if (navigator.share) { await navigator.share({ title: 'Secret Elf', text, url }); return }
    } catch (e) { if (e && e.name === 'AbortError') return }
    try {
      await navigator.clipboard.writeText(url)
      flash('Invite link copied. Send it to your friends.')
    } catch (e) {
      window.prompt('Copy this invite link:', url)
    }
  }

  if (!room) return <main className="page muted">Loading…</main>
  const isOwner = room.owner_id === me.id

  return (
    <main className="page room-page">
      <div className="room-head">
        <button className="icon-btn ring" onClick={onLeave} aria-label="Back to rooms"><Icon name="back" /></button>
        <div className="grow">
          <h1 className="serif big">{room.name}</h1>
          <div className="muted small">Code <strong className="code">{room.code}</strong> · Owner {isOwner ? 'You' : ownerName}</div>
        </div>
        <button className="btn outline" onClick={share}><Icon name="share" /> Share link</button>
        <button className="btn outline" onClick={openDrive}><Icon name="upload" /> Upload task video</button>
      </div>

      <nav className="tabs" aria-label="Room sections">
        {[['tasks', 'Tasks', 'tasks'], ['chat', 'Chat', 'chat'], ['alerts', 'Alerts', 'bell']].map(([k, label, icon]) => (
          <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>
            <Icon name={icon} size={22} /> <span>{label}</span>
            {k === 'alerts' && unread > 0 && <span className="badge small-badge">{unread}</span>}
          </button>
        ))}
      </nav>

      <div className="room-body">
        <div className="room-main stack">
          {tab === 'tasks' && <Tasks me={me} roomId={roomId} members={members} flash={flash} focusTask={focusTask} onFocused={onFocused} />}
          {tab === 'chat' && <Chat me={me} roomId={roomId} />}
          {tab === 'alerts' && <Alerts notifs={notifs} reload={reloadNotifs} onOpen={onOpenNotif} />}
        </div>
        <aside className="room-side stack">
          <section className="card">
            <h2 className="serif">In this room</h2>
            <div className="row wrap gap">
              {members.map((m) => (
                <span key={m.id} className={'pill ' + (m.id === me.id ? 'me' : '')}>
                  {m.name}{m.id === me.id ? ' (you)' : m.id === room.owner_id ? ' · owner' : ''}
                </span>
              ))}
            </div>
          </section>
          <section className="card how">
            <strong className="serif">How it works</strong>
            <span>Everyone sees who a task is for.</span>
            <span>Only you see who gave a task to you or by you.</span>
            <span>Finish a task and the giver is notified.</span>
            <span className="row"><Icon name="lock" size={15} stroke={2} />The video folder is set by the owner and cannot be changed.</span>
          </section>
        </aside>
      </div>
    </main>
  )
}
