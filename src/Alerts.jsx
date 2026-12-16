import React from 'react'
import { supabase } from './lib.js'
import { Icon } from './ui.jsx'

export default function Alerts({ notifs, reload, onOpen }) {
  async function markRead() {
    await supabase.from('notifications').update({ read: true }).eq('read', false)
    reload()
  }
  return (
    <section aria-label="Notifications" className="stack">
      <div className="row between">
        <h1 className="serif big">Notifications</h1>
        <button className="link-btn" onClick={markRead}>Mark all read</button>
      </div>
      {notifs.length === 0 && <div className="empty">Nothing yet. New tasks and completions show up here.</div>}
      {notifs.map((n) => (
        <button key={n.id} className="card notif notif-btn" onClick={() => onOpen(n)} aria-label={(n.kind === 'task_done' ? 'Task completed: ' : 'New task for you: ') + n.body + ' Open task.'}>
          <div className={'dot-icon ' + (n.kind === 'task_done' ? 'ok' : 'new')}>
            <Icon name={n.kind === 'task_done' ? 'check' : 'gift'} size={16} stroke={2.2} />
          </div>
          <div className="grow">
            <div className="strong">{n.kind === 'task_done' ? 'Task completed' : 'A new task for you'}</div>
            <div className="muted small">{n.body}</div>
            <div className="open-hint small">View task →</div>
          </div>
          {!n.read && <span className="unread-dot" aria-hidden="true" />}
        </button>
      ))}
    </section>
  )
}
