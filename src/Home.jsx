import React, { useCallback, useEffect, useState } from 'react'
import { supabase, errText, useLive } from './lib.js'
import { Icon, Sheet } from './ui.jsx'

function JoinForm({ onJoined }) {
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  async function submit(e) {
    e.preventDefault()
    const { data, error } = await supabase.rpc('join_room', { p_code: code })
    if (error) return setErr(errText(error))
    onJoined(data)
  }
  return (
    <form className="stack" onSubmit={submit}>
      <label className="muted strong">Room code from a friend
        <input value={code} placeholder="ABC-1234" autoComplete="off" onChange={(e) => { setCode(e.target.value); setErr('') }} style={{ textTransform: 'uppercase', marginTop: 8 }} />
      </label>
      {err && <div className="err">{err}</div>}
      <button className="btn pine" type="submit" disabled={!code.trim()}>Join room</button>
    </form>
  )
}

function CreateForm({ onCreated }) {
  const [name, setName] = useState('')
  const [link, setLink] = useState('')
  const [err, setErr] = useState('')
  async function submit(e) {
    e.preventDefault()
    const { data, error } = await supabase.rpc('create_room', { p_name: name, p_drive: link })
    if (error) return setErr(errText(error))
    onCreated(data)
  }
  return (
    <form className="stack" onSubmit={submit}>
      <label className="muted strong">Room name
        <input value={name} maxLength={28} placeholder="Design team elves" autoComplete="off" onChange={(e) => { setName(e.target.value); setErr('') }} style={{ marginTop: 8 }} />
      </label>
      <label className="muted strong">Google Drive link for task videos
        <input value={link} placeholder="https://drive.google.com/…" autoComplete="off" onChange={(e) => { setLink(e.target.value); setErr('') }} style={{ marginTop: 8 }} />
      </label>
      <div className="note"><Icon name="lock" size={16} stroke={2} /><span>Only you set this link. It is locked once the room is created, and members only see an upload button.</span></div>
      {err && <div className="err">{err}</div>}
      <button className="btn berry" type="submit">Create room</button>
    </form>
  )
}

export default function Home({ me, onOpen, flash }) {
  const [rooms, setRooms] = useState(null)
  const [sheet, setSheet] = useState('')

  const load = useCallback(async () => {
    const { data } = await supabase.from('rooms').select('id, name, code, owner_id, room_members(count)').order('created_at', { ascending: false })
    setRooms(data || [])
  }, [])
  useEffect(() => { load() }, [load])
  useLive('rooms-' + me.id, [{ table: 'room_members' }], load)

  const joined = (id) => { setSheet(''); flash('You joined the room.'); onOpen(id) }
  const created = (id) => { setSheet(''); flash('Room created. Share its code with your friends.'); onOpen(id) }

  return (
    <main className="page">
      <div>
        <h1 className="serif big">Your rooms</h1>
        <p className="muted">Join or create a room, then open it to give and receive tasks.</p>
      </div>
      {rooms && rooms.length === 0 && <div className="empty">You are not in any room yet. Join one with a code, or create your own.</div>}
      <div className="room-grid">
        {(rooms || []).map((r) => (
          <button key={r.id} className="card room-card" onClick={() => onOpen(r.id)}>
            <div className="row between top">
              <span className="serif room-name">{r.name}</span>
              {r.owner_id === me.id && <span className="chip gold">Owner</span>}
            </div>
            <div className="row between muted small">
              <span>{r.room_members[0]?.count ?? 0} members</span>
              <span className="code">{r.code}</span>
            </div>
          </button>
        ))}
      </div>

      <div className="forms only-desktop">
        <div className="card stack"><h2 className="serif">Join a room</h2><JoinForm onJoined={joined} /></div>
        <div className="card stack"><h2 className="serif">Create a room</h2><CreateForm onCreated={created} /></div>
      </div>

      <div className="home-actions only-mobile">
        <button className="btn outline" onClick={() => setSheet('join')}>Join room</button>
        <button className="btn berry" onClick={() => setSheet('create')}>Create room</button>
      </div>
      {sheet === 'join' && <Sheet title="Join a room" onClose={() => setSheet('')}><JoinForm onJoined={joined} /></Sheet>}
      {sheet === 'create' && <Sheet title="Create a room" onClose={() => setSheet('')}><CreateForm onCreated={created} /></Sheet>}
    </main>
  )
}
