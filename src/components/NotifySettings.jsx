import { useEffect, useRef, useState } from 'react'
import { getReminder, saveReminder, sendTestReminder, formatTime } from '../reminders'

// Notifications on this device: when your spouse adds something, and once a week on check-in day.
// Uses the same push service as the other Elora Radiance apps (reminders.js, app id "at").
const EXPLAIN = {
  denied: "Notifications are turned off for this app. Turn them on in your device's Settings under Notifications, then try again.",
  'ios-home-screen': 'On iPhone and iPad, notifications work once this app is on your Home Screen. Tap Share, then Add to Home Screen, and open it from there.',
  unsupported: "This browser can't show notifications. Open the app from your Home Screen or try another browser.",
  'signed-out': 'Please sign in again, then try once more.',
  'test-failed': "The test didn't go through. Turn notifications off and on, then try again.",
}
const BLOCKING = new Set(['ios-home-screen', 'unsupported'])
const DEFAULT_TIME = '19:00'

export default function NotifySettings({ supabase, dayName }) {
  const [state, setState] = useState({ loading: true, enabled: false, time: DEFAULT_TIME, reason: null })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const saveTimer = useRef(null)

  useEffect(() => {
    let live = true
    getReminder(supabase, 'at')
      .then((r) => live && setState({ loading: false, enabled: !!r.enabled, time: r.enabled ? (r.time || DEFAULT_TIME) : DEFAULT_TIME, reason: r.support && !r.support.ok ? r.support.reason : null }))
      .catch(() => live && setState((s) => ({ ...s, loading: false })))
    return () => { live = false; clearTimeout(saveTimer.current) }
  }, [supabase])

  const fail = (e) => {
    const key = e && e.message
    setMessage(EXPLAIN[key] || 'Something went wrong. Please try again.')
    if (EXPLAIN[key]) setState((s) => ({ ...s, reason: key }))
  }

  // Runs straight from the tap so the phone allows the permission prompt.
  const toggle = () => {
    if (busy || state.loading) return
    setBusy(true); setMessage('')
    saveReminder(supabase, 'at', { enabled: !state.enabled, time: state.time })
      .then((r) => { setState((s) => ({ ...s, enabled: r.enabled, reason: null })); setMessage(r.enabled ? 'Notifications are on for this device.' : 'Notifications turned off for this device.') })
      .catch(fail).finally(() => setBusy(false))
  }
  const changeTime = (value) => {
    if (!value) return
    setState((s) => ({ ...s, time: value }))
    if (!state.enabled) return
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      saveReminder(supabase, 'at', { enabled: true, time: value }).then(() => setMessage(`Check-in reminder moved to ${formatTime(value)}.`)).catch(fail)
    }, 700)
  }
  const test = () => {
    if (busy) return
    setBusy(true); setMessage('')
    sendTestReminder(supabase, 'at').then(() => setMessage('Test sent. It should arrive in a few seconds.')).catch(fail).finally(() => setBusy(false))
  }

  const blocked = BLOCKING.has(state.reason)
  const note = message || (state.reason ? EXPLAIN[state.reason] : '')
  return (
    <div data-notify>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 17 }}>Notify me on this device</div>
          <div style={{ fontSize: 15, color: 'var(--muted)' }}>When your spouse adds something, and on check-in day. Never what they wrote.</div>
        </div>
        <button type="button" role="switch" aria-checked={state.enabled} aria-label="Notifications on this device" onClick={toggle} disabled={busy || state.loading || blocked}
          style={{ width: 52, height: 30, borderRadius: 15, padding: 0, flexShrink: 0, position: 'relative', background: state.enabled ? 'var(--navy)' : '#C9C3B6', border: 'none', opacity: blocked ? 0.45 : 1, transition: 'background .2s' }}>
          <span style={{ position: 'absolute', top: 3, left: state.enabled ? 25 : 3, width: 24, height: 24, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.3)', transition: 'left .2s' }} />
        </button>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
        <label style={{ fontSize: 16, color: 'var(--muted)' }}>
          {dayName ? `${dayName} reminder at` : 'Check-in reminder at'}{' '}
          <input type="time" value={state.time} disabled={blocked} onChange={(e) => changeTime(e.target.value)}
            style={{ marginLeft: 6, background: '#fff', border: '1px solid var(--line)', borderRadius: 8, padding: '6px 10px' }} />
        </label>
        {state.enabled && <button type="button" onClick={test} disabled={busy} style={{ background: 'none', border: '1px solid #D6CCB8', color: 'var(--ink)', padding: '7px 14px', borderRadius: 9, fontSize: 14, fontWeight: 500, fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif" }}>Send a test</button>}
      </div>
      {note && <div role="status" style={{ marginTop: 12, fontSize: 15, lineHeight: 1.5, color: 'var(--muted)', fontStyle: 'italic' }}>{note}</div>}
    </div>
  )
}
