// Anchored Together: the signed-in app.
// `state` is the whole couple as this person may see it (see supabase/anchored_together.sql, at_state_for).
// Every change calls one database function and replaces `state` with what it returns.
import { useState, useEffect, useRef, useCallback } from 'react'
import { supabase } from './supabaseClient'
import { call, friendly } from './api'
import { WEEKS, RHYTHM, SEASONS } from './weeks'
import { VERSES } from './verses.generated'
import { REFLECTIONS } from './reflections'
import { WEEK_PROMPTS, SEASON_PROMPTS } from './prompts'
import { APP_URL } from './entryBrand'
import NotifySettings from './components/NotifySettings'
import AccountPrivacy from './components/AccountPrivacy'
import ScriptureCredits from './components/ScriptureCredits'

// Type: Cormorant Garamond for titles and Scripture, EB Garamond for reading and writing, the device's own
// sans for buttons, tabs and small labels. Colour: midnight navy and gold foil for the cover and the frame,
// vellum for the pages you read and write on, wine for the few things that need attention.
const DISPLAY = "'Cormorant Garamond','EB Garamond',Georgia,serif"
const UI = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif"
const FOIL = '#D3B67C', IVORY = '#F3EDE0'
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const SIX_DAYS = 6 * 24 * 60 * 60 * 1000
const weekOf = (n) => WEEKS.find((w) => w.n === n) || WEEKS[0]
const seasonOf = (n) => SEASONS.find((s) => n >= s.from && n <= s.to) || SEASONS[0]
const dateText = (iso) => { try { return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) } catch { return '' } }
const has = (v) => typeof v === 'string' && v.trim().length > 0

// Questions for the Just Us section: a way to start the conversation, written to be warm and plain.
const JUST_US_QUESTIONS = [
  'What makes you feel most wanted by me?', 'When did you last feel really close to me, and what led up to it?', 'What is something I do that you wish I did more often?',
  'What helps you relax enough to want to be close?', 'Is there anything making intimacy harder for you right now that I could help with?', 'What is a favorite memory of us that still makes you smile?',
  'How do you most like to be pursued?', 'What does a perfect evening alone with me look like?', 'What is one thing you have been shy to ask me for?', 'When do you feel most attractive?',
  'What kind of touch means the most to you on an ordinary day?', 'Morning, afternoon or night? And why?', 'What would make this week feel more romantic?',
  'Is there something you would like us to try, or to stop?', 'What did I do early on that won you over?', 'How can I make it easier for you to tell me what you want?',
]

const DATE_IDEAS = [
  'Cook a meal neither of you has made before.', 'Take a walk with no phones and no destination.', 'Coffee and one question each: what are you hoping for this year?',
  'Go back to where you had your first date.', 'Watch the sunrise or the sunset with something warm to drink.', 'Pick a book of the Bible and read a chapter out loud to each other.',
  'Dessert only. Dress up anyway.', 'Look through your wedding photos and tell the stories.', 'Serve somewhere together for an afternoon.', 'Drive with the windows down and each pick three songs.',
  'Plan a trip you may never take, down to the restaurants.', 'Picnic on the living room floor after the house is quiet.', 'Teach each other something you are good at.', 'Write each other a letter and trade them over dinner.',
  'Visit a town within an hour that neither of you has walked through.', 'Play a board game or cards. Loser does the dishes.',
]

// ── small pieces ───────────────────────────────────────────────────────────────────────────────
const card = { background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 14, padding: '18px 18px', boxShadow: '0 1px 0 rgba(22,32,46,0.03), 0 8px 24px -18px rgba(22,32,46,0.35)' }
const eyebrow = { fontStyle: 'italic', fontSize: 16, color: 'var(--gold)' }
const h2 = { fontFamily: DISPLAY, fontSize: 25, fontWeight: 600, lineHeight: 1.15, color: 'var(--ink)' }
const primary = { display: 'block', width: '100%', background: 'var(--navy)', color: IVORY, border: '1px solid var(--navy)', borderRadius: 12, padding: '15px 20px', fontSize: 16, fontFamily: UI, fontWeight: 600, letterSpacing: '0.01em', textAlign: 'center', boxShadow: 'inset 0 0 0 1px rgba(211,182,124,0.35)' }
const secondary = { ...primary, background: 'transparent', color: 'var(--navy)', border: '1px solid rgba(22,32,46,0.3)', boxShadow: 'none' }
const quiet = { background: 'none', border: 'none', color: 'var(--wine)', textDecoration: 'underline', textUnderlineOffset: 3, fontSize: 16, padding: '8px 4px' }
const field = { width: '100%', background: '#fff', border: '1px solid #D6CCB8', borderRadius: 10, padding: '12px 14px', lineHeight: 1.5 }
// The answer box: ivory paper set into the card, a fine double edge, and a gold edge while writing.
const answerBox = { width: '100%', background: 'linear-gradient(#FFFFFF, #FCFAF5)', border: '1px solid #D8CDB6', borderRadius: 12, padding: '14px 16px', fontSize: 18.5, lineHeight: 1.6, minHeight: 124, resize: 'vertical', color: 'var(--ink)', boxShadow: 'inset 0 2px 5px rgba(22,32,46,0.07), 0 0 0 4px rgba(216,205,182,0.22)' }

// The navy band across the top of every screen: the cover of the book. It runs edge to edge (and under the
// status bar), while what is inside it lines up with the page below.
function Band({ children, tall = false }) {
  return (
    <div data-band style={{ background: 'var(--linen-dark) 0 0 / 200px 200px, radial-gradient(120% 150% at 50% 0%, #24344A 0%, #141D29 72%)', color: IVORY, marginLeft: 'calc(50% - 50vw)', marginRight: 'calc(50% - 50vw)',
      padding: `calc(var(--safe-top) + ${tall ? 18 : 14}px) max(18px, calc(50vw - 292px)) ${tall ? 26 : 18}px`, borderBottom: '1px solid rgba(211,182,124,0.45)' }}>
      {children}
    </div>
  )
}
const bandTitle = { fontFamily: DISPLAY, fontWeight: 600, fontSize: 34, lineHeight: 1.1, color: IVORY }
const bandNote = { fontStyle: 'italic', fontSize: 16.5, color: FOIL }
// Two linked rings, the app's mark.
function Rings({ size = 40, color = FOIL }) {
  return <svg width={size} height={size * 0.62} viewBox="0 0 50 31" fill="none" stroke={color} strokeWidth="2.4" aria-hidden="true"><circle cx="17.5" cy="15.5" r="13" /><circle cx="32.5" cy="15.5" r="13" /></svg>
}

function Notice({ tone = 'ok', children }) {
  const c = tone === 'error' ? { bg: 'rgba(124,45,58,0.07)', b: 'rgba(124,45,58,0.4)', t: '#6A2431' } : { bg: 'rgba(63,107,82,0.08)', b: 'rgba(63,107,82,0.35)', t: '#2F5740' }
  return <div role={tone === 'error' ? 'alert' : 'status'} style={{ background: c.bg, border: `1px solid ${c.b}`, color: c.t, borderRadius: 10, padding: '12px 14px', fontSize: 16.5, lineHeight: 1.5 }}>{children}</div>
}

function Verse({ week }) {
  return (
    <figure style={{ margin: '18px 0 0', paddingTop: 16, borderTop: '1px solid rgba(211,182,124,0.4)' }}>
      <blockquote style={{ fontFamily: DISPLAY, fontSize: 23, lineHeight: 1.42, fontStyle: 'italic', fontWeight: 500, color: IVORY }}>“{VERSES[week.ref]}”</blockquote>
      <figcaption style={{ ...bandNote, fontSize: 15.5, marginTop: 10 }}>{week.ref.replace(/[ab]$/, '')}, Berean Standard Bible</figcaption>
    </figure>
  )
}
// How far through the year: a gold line.
function YearLine({ n }) {
  return <div role="img" aria-label={`Week ${n} of 52`} style={{ height: 2, background: 'rgba(243,237,224,0.16)', borderRadius: 2, marginTop: 18 }}><div style={{ width: `${Math.round((n / 52) * 100)}%`, height: 2, background: FOIL, borderRadius: 2 }} /></div>
}

// The week's thought (one short paragraph, in bold type) and the longer reflection under it.
function Reflection({ week }) {
  const more = REFLECTIONS[week.n] || []
  return (
    <section data-reflection style={{ display: 'grid', gap: 12 }}>
      <p style={{ fontFamily: DISPLAY, fontSize: 24, lineHeight: 1.36, fontWeight: 500, marginTop: 6 }}>{week.thought}</p>
      {more.map((p, i) => <p key={i} style={{ fontSize: 18.5, lineHeight: 1.68, color: '#2F3B48' }}>{p}</p>)}
    </section>
  )
}

// ── setup: start a couple or join one ──────────────────────────────────────────────────────────
function Setup({ act, busy, error, inviteCode, email, onSignOut }) {
  const [mode, setMode] = useState(inviteCode ? 'join' : 'start')
  const [name, setName] = useState('')
  const [role, setRole] = useState('')
  const [code, setCode] = useState(inviteCode || '')
  const tab = (id, label) => (
    <button type="button" role="tab" aria-selected={mode === id} onClick={() => setMode(id)}
      style={{ flex: 1, padding: '11px 8px', borderRadius: 10, border: 'none', fontSize: 16, background: mode === id ? 'var(--ink)' : 'transparent', color: mode === id ? '#fff' : 'var(--muted)' }}>{label}</button>
  )
  const submit = (e) => {
    e.preventDefault()
    if (mode === 'start') act('at_create_couple', { p_name: name, p_role: role })
    else act('at_join', { p_code: code, p_name: name }).then((ok) => { if (ok) { try { localStorage.removeItem('at_invite') } catch { /* private mode */ } } })
  }
  const ready = has(name) && (mode === 'start' ? !!role : code.replace(/[^A-Za-z0-9]/g, '').length === 6)
  return (
    <main style={{ maxWidth: 620, margin: '0 auto', padding: '0 18px 40px' }} data-setup>
      <Band tall>
        <div style={{ textAlign: 'center', padding: '14px 0 6px' }}>
          <Rings size={54} />
          <div style={{ ...bandNote, marginTop: 12 }}>Anchored Together</div>
          <h1 style={{ ...bandTitle, marginTop: 4 }}>First, the two of you</h1>
          <p style={{ color: 'rgba(243,237,224,0.78)', marginTop: 10 }}>Each of you has your own account. One starts, the other joins with a code.</p>
        </div>
      </Band>
      <div style={{ height: 20 }} />
      <div role="tablist" style={{ display: 'flex', gap: 4, background: 'var(--wash)', borderRadius: 12, padding: 4, marginBottom: 16 }}>
        {tab('start', 'Start our couple')}{tab('join', 'I have a code')}
      </div>
      <form onSubmit={submit} style={{ ...card, display: 'grid', gap: 14 }}>
        {mode === 'join' && (
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 16 }}>Code from your spouse</span>
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="6 letters and numbers" autoCapitalize="characters" autoCorrect="off" spellCheck={false} maxLength={8}
              style={{ ...field, letterSpacing: '0.3em', fontFamily: UI, fontWeight: 600, fontSize: 20, textAlign: 'center' }} />
          </label>
        )}
        <label style={{ display: 'grid', gap: 6 }}>
          <span style={{ fontSize: 16 }}>Your first name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="What your spouse calls you" maxLength={40} autoComplete="given-name" style={field} />
        </label>
        {mode === 'start' && (
          <fieldset style={{ border: 'none' }}>
            <legend style={{ fontSize: 16, marginBottom: 6 }}>I am the</legend>
            <div style={{ display: 'flex', gap: 10 }}>
              {['husband', 'wife'].map((r) => (
                <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole(r)}
                  style={{ flex: 1, padding: '13px 10px', borderRadius: 12, fontSize: 17, textTransform: 'capitalize', border: `1px solid ${role === r ? 'var(--ink)' : '#D6CCB8'}`, background: role === r ? 'var(--ink)' : '#fff', color: role === r ? '#fff' : 'var(--ink)' }}>{r}</button>
              ))}
            </div>
          </fieldset>
        )}
        {error && <Notice tone="error">{error}</Notice>}
        <button type="submit" disabled={!ready || busy} style={{ ...primary, opacity: !ready || busy ? 0.55 : 1 }}>{busy ? 'One moment…' : mode === 'start' ? 'Start' : 'Join my spouse'}</button>
        {mode === 'start' && <p style={{ fontSize: 15, color: 'var(--muted)', textAlign: 'center' }}>You will get a code to send your spouse. You can begin Week 1 while you wait.</p>}
      </form>
      <p style={{ textAlign: 'center', marginTop: 18, fontSize: 15, color: 'var(--muted)' }}>Signed in as {email} · <button type="button" onClick={onSignOut} style={{ ...quiet, fontSize: 15, padding: 2 }}>Sign out</button></p>
    </main>
  )
}

// ── invite card (while the couple has one member) ──────────────────────────────────────────────
function Invite({ code }) {
  const [copied, setCopied] = useState(false)
  const link = `${APP_URL}/?join=${code}`
  const text = `Join me on Anchored Together, a weekly check-in for the two of us. Open ${link} and create your own account. Our code is ${code}.`
  const share = async () => {
    try { if (navigator.share) { await navigator.share({ title: 'Anchored Together', text }); return } } catch { return }
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2500) } catch { /* shown below */ }
  }
  return (
    <section style={{ ...card, borderColor: '#D8C7A6', textAlign: 'center' }} data-invite>
      <div style={eyebrow}>Invite your spouse</div>
      <div style={{ fontFamily: UI, fontWeight: 600, fontSize: 30, letterSpacing: '0.32em', margin: '10px 0 6px', paddingLeft: '0.32em' }} aria-label={`Your code is ${code.split('').join(' ')}`}>{code}</div>
      <p style={{ color: 'var(--muted)', fontSize: 16, marginBottom: 14 }}>They create their own account, then enter this code. The link fills it in for them.</p>
      <button type="button" onClick={share} style={primary}>{copied ? 'Copied' : 'Send the invitation'}</button>
    </section>
  )
}

// ── a week's check-in ──────────────────────────────────────────────────────────────────────────
// The six prompts for a week: its own question, then the five touchpoints worded for that week (src/prompts.js).
// The keys never change, so answers always line up with their touchpoint.
const promptsFor = (week) => {
  const mine = WEEK_PROMPTS[week.n] || {}
  const season = SEASON_PROMPTS[Math.max(0, SEASONS.findIndex((s) => week.n >= s.from && week.n <= s.to))] || {}
  return [{ key: 'week', label: 'This week', prompt: week.question, hint: '' },
    ...RHYTHM.map((r) => ({ ...r, prompt: mine[r.key] || season[r.key] || r.prompt }))]
}

function CheckinForm({ ck, week, spouseName, spouseDone, onSave }) {
  const draftKey = 'at_draft_' + ck.id
  const [answers, setAnswers] = useState(() => {
    let local = null
    try { local = JSON.parse(localStorage.getItem(draftKey) || 'null') } catch { /* no draft */ }
    return { ...(ck.mine?.answers || {}), ...(local || {}) }
  })
  const [status, setStatus] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const timer = useRef(null)
  const latest = useRef(answers)
  latest.current = answers

  // Typing is kept on this device at once and sent a moment after you stop, so nothing is lost if the app closes.
  const change = (key, value) => {
    const next = { ...latest.current, [key]: value }
    setAnswers(next)
    try { localStorage.setItem(draftKey, JSON.stringify(next)) } catch { /* private mode */ }
    setStatus('Saving…')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      onSave(next, false).then((ok) => setStatus(ok ? 'Draft saved' : 'Saved on this device'))
    }, 900)
  }
  useEffect(() => () => clearTimeout(timer.current), [])

  const prompts = promptsFor(week)
  const filled = prompts.filter((p) => has(answers[p.key])).length
  const finish = async () => {
    clearTimeout(timer.current); setBusy(true); setError('')
    const ok = await onSave(latest.current, true)
    setBusy(false)
    if (ok) { try { localStorage.removeItem(draftKey) } catch { /* private mode */ } }
    else { setError('That did not go through. Your answers are still here; try again.'); setConfirming(false) }
  }

  return (
    <div style={{ display: 'grid', gap: 14 }} data-checkin-form>
      {spouseDone && <Notice>{spouseName} has finished. Finish yours to open both.</Notice>}
      <p style={{ color: 'var(--muted)', fontSize: 16 }}>Answer on your own. {spouseName} can't see any of this until you have both finished.</p>
      {prompts.map((p, i) => (
        <label key={p.key} style={{ ...card, display: 'grid', gap: 6, padding: '18px 18px 20px' }}>
          <span style={eyebrow}>{i === 0 ? 'This week’s question' : p.label}</span>
          <span style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 23, lineHeight: 1.25 }}>{p.prompt}</span>
          {p.hint && <span style={{ fontSize: 15.5, color: 'var(--muted)', fontStyle: 'italic' }}>{p.hint}</span>}
          <textarea value={answers[p.key] || ''} onChange={(e) => change(p.key, e.target.value)} rows={3} maxLength={3000} aria-label={p.prompt} className="answer" placeholder="Write here…" style={{ ...answerBox, marginTop: 8 }} />
        </label>
      ))}
      <div role="status" style={{ fontSize: 15, color: 'var(--muted)', textAlign: 'center', minHeight: 22 }}>{status}</div>
      {error && <Notice tone="error">{error}</Notice>}
      {!confirming ? (
        <button type="button" disabled={filled === 0} onClick={() => setConfirming(true)} style={{ ...primary, opacity: filled === 0 ? 0.55 : 1 }}>Finish my check-in</button>
      ) : (
        <div style={{ ...card, borderColor: '#D8C7A6', display: 'grid', gap: 12 }} data-confirm>
          <div style={{ fontSize: 18 }}>{filled < prompts.length ? `You answered ${filled} of ${prompts.length}. ` : ''}Once you finish, your answers are sealed and can't be changed.</div>
          <button type="button" disabled={busy} onClick={finish} style={primary}>{busy ? 'Sealing…' : 'Seal my answers'}</button>
          <button type="button" disabled={busy} onClick={() => setConfirming(false)} style={secondary}>Keep writing</button>
        </div>
      )}
    </div>
  )
}

function Answers({ ck, week, myName, spouseName, both }) {
  const mine = ck.mine?.answers || {}
  const theirs = both ? (ck.spouse?.answers || {}) : null
  const line = (who, text, tint) => (
    <div style={{ borderLeft: `3px solid ${tint}`, paddingLeft: 12 }}>
      <div style={{ fontFamily: UI, fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>{who}</div>
      <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', color: has(text) ? 'var(--ink)' : 'var(--muted)', fontStyle: has(text) ? 'normal' : 'italic' }}>{has(text) ? text : 'Left blank'}</div>
    </div>
  )
  return (
    <div style={{ display: 'grid', gap: 12 }} data-answers={both ? 'both' : 'mine'}>
      {promptsFor(week).map((p, i) => (
        <section key={p.key} style={{ ...card, display: 'grid', gap: 12 }}>
          <div>
            <div style={eyebrow}>{i === 0 ? 'This week’s question' : p.label}</div>
            <div style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 22, lineHeight: 1.25, marginTop: 2 }}>{p.prompt}</div>
          </div>
          {line(theirs ? myName : 'You', mine[p.key], 'var(--gold)')}
          {theirs && line(spouseName, theirs[p.key], 'var(--wine)')}
        </section>
      ))}
    </div>
  )
}

function WeekView({ ck, state, act, busy, error, onUnlock, isCurrent, bar, extras, onBack }) {
  const week = weekOf(ck.week), season = seasonOf(ck.week)
  const me = state.couple.members.find((m) => m.me), spouse = state.couple.members.find((m) => !m.me)
  const spouseName = spouse?.name || 'Your spouse'
  const mineDone = !!ck.mine?.submitted_at, spouseDone = !!ck.spouse?.submitted, both = mineDone && spouseDone
  const old = Date.now() - new Date(ck.started_at).getTime() >= SIX_DAYS
  const canNext = isCurrent && ck.week < 52 && (both || old)
  const next = () => { if (!state.paid) onUnlock(); else act('at_start_week') }
  const save = useCallback((answers, submit) => act('at_save_answers', { p_checkin: ck.id, p_answers: answers, p_submit: submit }, { quiet: !submit }), [act, ck.id])
  return (
    <div style={{ display: 'grid', gap: 18 }} data-week={ck.week}>
      <Band tall>
        {bar}
        {onBack && <button type="button" onClick={onBack} style={{ ...quiet, color: FOIL, padding: '10px 0 0' }}>← Back to this week</button>}
        <header style={{ marginTop: 22 }}>
          <div style={bandNote}>Week {ck.week} of 52, {season.name}</div>
          <h1 style={{ ...bandTitle, fontSize: 40, marginTop: 2 }}>{week.theme}</h1>
        </header>
        <Verse week={week} />
        <YearLine n={ck.week} />
      </Band>
      {extras}
      <Reflection week={week} />

      {!mineDone && <CheckinForm key={ck.id} ck={ck} week={week} spouseName={spouseName} spouseDone={spouseDone} onSave={save} />}

      {mineDone && !both && (
        <>
          <section role="status" style={{ ...card, textAlign: 'center', display: 'grid', gap: 8, justifyItems: 'center', padding: '26px 20px' }} data-sealed>
            <span style={{ width: 64, height: 64, borderRadius: '50%', background: 'radial-gradient(circle at 35% 30%, #2A3B52, #141D29)', display: 'grid', placeItems: 'center', boxShadow: '0 0 0 1px rgba(211,182,124,0.7), 0 0 0 5px rgba(211,182,124,0.14)' }}><Rings size={34} /></span>
            <div style={{ ...h2, fontSize: 27 }}>Sealed</div>
            <p style={{ color: 'var(--muted)', maxWidth: 340 }}>{spouse ? `Sealed. Your answers open when ${spouseName} finishes.` : 'Sealed. Your answers open when your spouse joins and finishes theirs.'}</p>
          </section>
          <details>
            <summary style={{ ...quiet, display: 'inline-block' }}>Read what I wrote</summary>
            <div style={{ marginTop: 12 }}><Answers ck={ck} week={week} myName={me.name} spouseName={spouseName} both={false} /></div>
          </details>
        </>
      )}

      {both && (
        <>
          <Notice>Both of you have finished. Sit down together and read these out loud.</Notice>
          <Answers ck={ck} week={week} myName={me.name} spouseName={spouseName} both />
          {WEEK_PROMPTS[week.n]?.deeper && (
            <section style={{ ...card, borderColor: '#D8C7A6' }} data-deeper>
              <div style={eyebrow}>Go deeper · talk, don’t type</div>
              <p style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 24, lineHeight: 1.28, marginTop: 6 }}>{WEEK_PROMPTS[week.n].deeper}</p>
              <p style={{ fontSize: 16, color: 'var(--muted)', marginTop: 10 }}>Ask each other out loud. Take turns, and let the answer be as long as it needs to be.</p>
            </section>
          )}
          <section style={{ ...card, background: 'var(--wash)', borderColor: '#E0D6C2', boxShadow: 'none' }}>
            <div style={eyebrow}>This week, together</div>
            <p style={{ fontSize: 19, marginTop: 6 }}>{week.step}</p>
            <p style={{ fontSize: 16, color: 'var(--muted)', marginTop: 10 }}>Then pray for what each of you asked. Out loud, even if it is short.</p>
          </section>
        </>
      )}

      {error && <Notice tone="error">{error}</Notice>}
      {canNext && (
        <div style={{ display: 'grid', gap: 8 }}>
          <button type="button" disabled={busy} onClick={next} style={both ? primary : secondary} data-next-week>
            {state.paid ? `Open Week ${ck.week + 1}: ${weekOf(ck.week + 1).theme}` : `Unlock Week ${ck.week + 1} and the rest of the year`}
          </button>
          {!both && <p style={{ fontSize: 15, color: 'var(--muted)', textAlign: 'center' }}>This week has been open six days. You can move on and come back to it.</p>}
          {!state.paid && <p style={{ fontSize: 15, color: 'var(--muted)', textAlign: 'center' }}>$49.99 once. One purchase unlocks both of you.</p>}
        </div>
      )}
      {isCurrent && ck.week === 52 && both && <Notice>You finished the year. Read back through your weeks, and thank God for what He has done.</Notice>}
    </div>
  )
}

// Contents: all 52 weeks by season, with where the two of you are. A week you have started opens from here.
function Contents({ state, onOpen, onClose, onUnlock }) {
  const byWeek = new Map(state.checkins.map((c) => [c.week, c]))
  const last = state.checkins[state.checkins.length - 1]
  const nextWeek = last ? last.week + 1 : 1
  const opened = state.checkins.filter((c) => c.mine?.submitted_at && c.spouse?.submitted).length
  const statusOf = (n) => {
    const c = byWeek.get(n)
    if (c) {
      if (c.mine?.submitted_at && c.spouse?.submitted) return { text: 'Opened together', color: 'var(--sage)' }
      if (c.mine?.submitted_at) return { text: 'Waiting on your spouse', color: 'var(--gold)' }
      return { text: 'Yours to finish', color: 'var(--wine)' }
    }
    if (n > 1 && !state.paid) return { text: 'Locked', color: 'var(--muted)' }
    if (n === nextWeek) return { text: 'Next', color: 'var(--muted)' }
    return null
  }
  return (
    <div style={{ display: 'grid', gap: 18 }} data-contents>
      <Band>
        <button type="button" onClick={onClose} style={{ ...quiet, color: FOIL, padding: '0 0 10px' }}>← Back to this week</button>
        <h1 style={bandTitle}>Contents</h1>
        <p style={{ color: 'rgba(243,237,224,0.78)', marginTop: 6 }}>52 weeks in four seasons. {opened === 0 ? 'Your first week is waiting.' : `${opened} of 52 opened together.`}</p>
      </Band>
      {SEASONS.map((season) => (
        <section key={season.name} data-season={season.name}>
          <div style={{ margin: '0 2px 8px' }}>
            <div style={eyebrow}>{season.name} · Weeks {season.from}–{season.to}</div>
            <div style={{ color: 'var(--muted)', fontSize: 16 }}>{season.line}</div>
          </div>
          <ol style={{ ...card, padding: 0, listStyle: 'none', overflow: 'hidden' }}>
            {WEEKS.filter((w) => w.n >= season.from && w.n <= season.to).map((w, i) => {
              const c = byWeek.get(w.n), st = statusOf(w.n)
              const inner = (
                <>
                  <span style={{ width: 30, flexShrink: 0, fontFamily: DISPLAY, fontWeight: 600, color: 'var(--gold)', fontSize: 21, lineHeight: 1.15 }}>{w.n}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontFamily: DISPLAY, fontWeight: 600, fontSize: 21, lineHeight: 1.2, color: c ? 'var(--ink)' : '#55616D' }}>{w.theme}</span>
                    <span style={{ display: 'block', fontSize: 14.5, color: 'var(--muted)' }}>{w.ref.replace(/[ab]$/, '')}{st ? <span style={{ color: st.color }}> · {st.text}</span> : null}</span>
                  </span>
                  {c && <span aria-hidden="true" style={{ color: 'var(--muted)', alignSelf: 'center' }}>›</span>}
                </>
              )
              const row = { display: 'flex', gap: 8, width: '100%', textAlign: 'left', padding: '12px 16px', background: 'none', border: 'none' }
              return (
                <li key={w.n} style={{ borderTop: i ? '1px solid var(--line)' : 'none' }} data-week-row={w.n}>
                  {c ? <button type="button" onClick={() => onOpen(c.id)} style={row}>{inner}</button> : <div style={row}>{inner}</div>}
                </li>
              )
            })}
          </ol>
        </section>
      ))}
      {!state.paid && (
        <div style={{ display: 'grid', gap: 8 }}>
          <button type="button" onClick={onUnlock} style={primary}>Unlock all 52 weeks</button>
          <p style={{ fontSize: 15, color: 'var(--muted)', textAlign: 'center' }}>Week 1 is free. $49.99 once unlocks the rest for both of you.</p>
        </div>
      )}
    </div>
  )
}

function WeekTab({ state, act, busy, error, onUnlock, onDates }) {
  const list = state.checkins
  const current = list[list.length - 1] || null
  const [openId, setOpenId] = useState(null)
  const [contents, setContents] = useState(false)
  const top = () => { try { window.scrollTo(0, 0) } catch { /* not a browser */ } }
  const shown = (openId && list.find((c) => c.id === openId)) || current
  const alone = state.couple.members.length < 2
  const me = state.couple.members.find((m) => m.me), spouse = state.couple.members.find((m) => !m.me)

  if (contents) return <Contents state={state} onUnlock={onUnlock} onClose={() => { setContents(false); top() }} onOpen={(id) => { setOpenId(id); setContents(false); top() }} />

  const bar = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <Rings size={30} />
      <div style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 21, color: IVORY, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{spouse ? `${me.name} & ${spouse.name}` : me.name}</div>
      <button type="button" onClick={() => { setContents(true); top() }} data-open-contents
        style={{ background: 'rgba(243,237,224,0.08)', border: '1px solid rgba(211,182,124,0.5)', borderRadius: 999, padding: '7px 14px', fontFamily: UI, fontSize: 14, fontWeight: 500, color: IVORY, display: 'flex', alignItems: 'center', gap: 7 }}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /></svg>
        Contents
      </button>
    </div>
  )
  const soon = upcomingDates(state.dates).filter((x) => x.days <= 7).slice(0, 2)
  const extras = (alone || soon.length > 0) ? (
    <>
      {alone && <Invite code={state.couple.code} />}
      {soon.length > 0 && (
        <button type="button" onClick={onDates} data-coming-up style={{ ...card, borderColor: '#D8C7A6', textAlign: 'left', display: 'grid', gap: 4, width: '100%' }}>
          <span style={eyebrow}>Coming up</span>
          {soon.map(({ d, days }) => <span key={d.id} style={{ fontSize: 18.5 }}>{d.title} <span style={{ color: 'var(--wine)', fontSize: 16 }}>· {whenText(days)}</span></span>)}
        </button>
      )}
    </>
  ) : null

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {!current && (
        <section style={{ display: 'grid', gap: 18 }} data-start>
          <Band tall>
            {bar}
            <header style={{ marginTop: 22 }}>
              <div style={bandNote}>Week 1 of 52, Foundation</div>
              <h1 style={{ ...bandTitle, fontSize: 40, marginTop: 2 }}>{WEEKS[0].theme}</h1>
            </header>
            <Verse week={WEEKS[0]} />
          </Band>
          {extras}
          <p style={{ fontFamily: DISPLAY, fontSize: 24, lineHeight: 1.36, fontWeight: 500 }}>Once a week you each answer six short prompts on your own. Nobody sees the other's answers until both are in. Then you open them together.</p>
          {error && <Notice tone="error">{error}</Notice>}
          <button type="button" disabled={busy} onClick={() => act('at_start_week')} style={primary}>{busy ? 'Opening…' : 'Begin Week 1'}</button>
        </section>
      )}
      {shown && <WeekView key={shown.id} ck={shown} state={state} act={act} busy={busy} error={error} onUnlock={onUnlock} isCurrent={shown === current}
        bar={bar} extras={extras} onBack={shown !== current ? () => setOpenId(null) : null} />}
    </div>
  )
}

// ── shared lists: prayer, thank-you notes, date ideas ──────────────────────────────────────────
const LISTS = {
  prayer: { title: 'Prayer', lead: 'What you are asking God for, together.', placeholder: 'Add a prayer request', add: 'Add request', empty: 'Nothing here yet. Add the first thing you want your spouse praying about.', done: 'Answered', doneCta: 'Mark answered', undo: 'Not yet answered', doneHead: 'Answered prayers', notePrompt: 'How did God answer? (optional)' },
  thanks: { title: 'Thank-You Notes', lead: 'Small thanks, said while you remember them.', placeholder: 'Thank your spouse for something', add: 'Leave note', empty: 'No notes yet. Thank your spouse for one ordinary thing today.' },
  intimate: { title: 'Just Us', lead: 'Notes for the two of you only: flirting, desire, and the conversations that are easier to start in writing. Desire between a husband and wife is God\u2019s good gift.', placeholder: 'Write something for your spouse only', add: 'Send', empty: 'Nothing here yet. Say the thing you have been thinking, or tap for a question to ask.' },
  date: { title: 'Date Ideas', lead: 'A running list, so "what do you want to do?" has an answer.', placeholder: 'Add a date idea', add: 'Add idea', empty: 'No ideas yet. Add one, or tap for a suggestion.', done: 'Done', doneCta: 'We did this', undo: 'Do it again', doneHead: 'Dates you have had', notePrompt: 'A line to remember it by (optional)' },
}

function Item({ it, kind, spouseName, act, busy }) {
  const L = LISTS[kind]
  const [marking, setMarking] = useState(false)
  const [note, setNote] = useState('')
  const [removing, setRemoving] = useState(false)
  const small = { background: 'none', border: '1px solid #D6CCB8', borderRadius: 9, padding: '7px 12px', fontFamily: UI, fontSize: 14, fontWeight: 500, color: 'var(--ink)' }
  return (
    <li style={{ ...card, display: 'grid', gap: 10, opacity: it.done_at ? 0.92 : 1 }} data-item={kind}>
      <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 18 }}>{it.body}</div>
      {it.done_at && <div style={{ color: 'var(--sage)', fontSize: 16 }}>✓ {L.done} {dateText(it.done_at)}{it.done_note ? `: ${it.done_note}` : ''}</div>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ flex: 1, minWidth: 90, fontSize: 14.5, color: 'var(--muted)' }}>{it.by_me ? 'You' : spouseName} · {dateText(it.created_at)}</span>
        {L.doneCta && !it.done_at && !marking && <button type="button" onClick={() => setMarking(true)} style={small}>{L.doneCta}</button>}
        {L.doneCta && it.done_at && <button type="button" disabled={busy} onClick={() => act('at_update_item', { p_id: it.id, p_done: false })} style={small}>{L.undo}</button>}
        {(it.by_me || kind === 'intimate') && !removing && <button type="button" aria-label="Delete this entry" onClick={() => setRemoving(true)} style={{ ...small, color: 'var(--muted)' }}>Delete</button>}
      </div>
      {marking && (
        <div style={{ display: 'grid', gap: 8 }}>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={L.notePrompt} maxLength={1000} aria-label={L.notePrompt} style={field} />
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" disabled={busy} onClick={() => act('at_update_item', { p_id: it.id, p_done: true, p_done_note: note }).then(() => setMarking(false))} style={{ ...small, background: 'var(--sage)', color: '#fff', borderColor: 'var(--sage)' }}>{L.doneCta}</button>
            <button type="button" onClick={() => setMarking(false)} style={small}>Cancel</button>
          </div>
        </div>
      )}
      {removing && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ flex: 1, fontSize: 16 }}>Delete this for both of you?</span>
          <button type="button" disabled={busy} onClick={() => act('at_delete_item', { p_id: it.id })} style={{ ...small, background: 'var(--wine)', color: '#fff', borderColor: 'var(--wine)' }}>Delete</button>
          <button type="button" onClick={() => setRemoving(false)} style={small}>Keep</button>
        </div>
      )}
    </li>
  )
}

function ListTab({ kind, state, act, busy, error, bare = false }) {
  const L = LISTS[kind]
  const [text, setText] = useState('')
  const spouse = state.couple.members.find((m) => !m.me)
  const spouseName = spouse?.name || 'Your spouse'
  const items = state.items.filter((i) => i.kind === kind)
  const open = items.filter((i) => !i.done_at), done = items.filter((i) => i.done_at)
  const add = (e) => { e.preventDefault(); if (!has(text)) return; act('at_add_item', { p_kind: kind, p_body: text }).then((ok) => { if (ok) setText('') }) }
  const pool = kind === 'intimate' ? JUST_US_QUESTIONS : DATE_IDEAS
  const suggest = () => setText(pool[Math.floor(Math.random() * pool.length)])
  return (
    <div style={{ display: 'grid', gap: 16 }} data-list={kind}>
      {bare ? <p style={{ color: 'var(--muted)' }}>{L.lead}</p> : (
        <Band>
          <h1 style={bandTitle}>{L.title}</h1>
          <p style={{ color: 'rgba(243,237,224,0.78)', marginTop: 6 }}>{L.lead}</p>
        </Band>
      )}
      <form onSubmit={add} style={{ ...card, display: 'grid', gap: 10 }}>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={2000} placeholder={L.placeholder} aria-label={L.placeholder} style={{ ...field, resize: 'vertical' }} />
        <div style={{ display: 'flex', gap: 10 }}>
          {(kind === 'date' || kind === 'intimate') && <button type="button" onClick={suggest} style={{ ...secondary, flex: 1, padding: '12px 10px', fontSize: 15 }}>{kind === 'intimate' ? 'Ask a question' : 'Suggest one'}</button>}
          <button type="submit" disabled={!has(text) || busy} style={{ ...primary, flex: 1, padding: '12px 10px', fontSize: 15, opacity: !has(text) || busy ? 0.55 : 1 }}>{L.add}</button>
        </div>
        {spouse && <p style={{ fontSize: 14.5, color: 'var(--muted)' }}>{kind === 'intimate' ? `${spouseName} is told a private note is waiting, never what it says. Either of you can delete any note here.` : `${spouseName} is notified that you added something, not what it says.`}</p>}
      </form>
      {error && <Notice tone="error">{error}</Notice>}
      {items.length === 0 && <p style={{ color: 'var(--muted)', textAlign: 'center', padding: '18px 8px' }}>{L.empty}</p>}
      <ul style={{ listStyle: 'none', display: 'grid', gap: 10 }}>
        {open.map((it) => <Item key={it.id} it={it} kind={kind} spouseName={spouseName} act={act} busy={busy} />)}
      </ul>
      {done.length > 0 && (
        <details data-done>
          <summary style={{ ...card, display: 'flex', alignItems: 'center' }}>
            <span style={{ flex: 1, fontSize: 18 }}>{L.doneHead}</span><span style={{ color: 'var(--sage)' }}>{done.length}</span>
          </summary>
          <ul style={{ listStyle: 'none', display: 'grid', gap: 10, marginTop: 10 }}>
            {done.map((it) => <Item key={it.id} it={it} kind={kind} spouseName={spouseName} act={act} busy={busy} />)}
          </ul>
        </details>
      )}
    </div>
  )
}

// ── important dates: the couple's shared calendar ─────────────────────────────────────────────
const KINDS = [['anniversary', 'Anniversary'], ['birthday', 'Birthday'], ['date', 'Date night'], ['other', 'Other']]
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const parseDay = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d) }
const startOfToday = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()) }
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
// The next time a date comes round, on or after today. A yearly date repeats; Feb 29 falls on Feb 28 in other years.
export function nextOccurrence(d, today = startOfToday()) {
  const on = parseDay(d.on_date)
  if (!d.yearly || on >= today) return on >= today ? on : null
  const at = (year) => { const x = new Date(year, on.getMonth(), on.getDate()); return x.getMonth() === on.getMonth() ? x : new Date(year, on.getMonth() + 1, 0) }
  const thisYear = at(today.getFullYear())
  return thisYear >= today ? thisYear : at(today.getFullYear() + 1)
}
const daysUntil = (next, today = startOfToday()) => Math.round((next - today) / 86400000)
const whenText = (n) => n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 14 ? `In ${n} days` : n < 60 ? `In ${Math.round(n / 7)} weeks` : `In ${Math.round(n / 30.4)} months`
const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]) }
// "3rd anniversary" / "turns 40": only for yearly anniversaries and birthdays whose first year is known.
function milestone(d, next) {
  if (!d.yearly || !next) return ''
  const years = next.getFullYear() - parseDay(d.on_date).getFullYear()
  if (years <= 0) return ''
  if (d.kind === 'anniversary') return `${ordinal(years)} anniversary`
  if (d.kind === 'birthday') return `Turns ${years}`
  return ''
}
export function upcomingDates(dates, today = startOfToday()) {
  return (dates || []).map((d) => { const next = nextOccurrence(d, today); return next ? { d, next, days: daysUntil(next, today) } : null })
    .filter(Boolean).sort((a, b) => a.next - b.next)
}

function DateForm({ initial, onSave, onCancel, busy }) {
  const [title, setTitle] = useState(initial?.title || '')
  const [on, setOn] = useState(initial?.on_date ? String(initial.on_date).slice(0, 10) : '')
  const [kind, setKind] = useState(initial?.kind || 'anniversary')
  const [yearly, setYearly] = useState(initial ? !!initial.yearly : true)
  const [note, setNote] = useState(initial?.note || '')
  const pick = (k) => { setKind(k); if (!initial) setYearly(k === 'anniversary' || k === 'birthday') }
  const ready = has(title) && /^\d{4}-\d{2}-\d{2}$/.test(on)
  const submit = (e) => { e.preventDefault(); if (ready) onSave({ p_id: initial?.id || null, p_title: title, p_on: on, p_kind: kind, p_yearly: yearly, p_note: note }) }
  return (
    <form onSubmit={submit} style={{ ...card, display: 'grid', gap: 12 }} data-date-form>
      <div role="group" aria-label="Kind of date" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {KINDS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => pick(k)}
            style={{ padding: '8px 13px', borderRadius: 999, fontSize: 15, border: `1px solid ${kind === k ? 'var(--ink)' : '#D6CCB8'}`, background: kind === k ? 'var(--ink)' : '#fff', color: kind === k ? '#fff' : 'var(--ink)' }}>{label}</button>
        ))}
      </div>
      <label style={{ display: 'grid', gap: 6 }}>
        <span style={{ fontSize: 16 }}>What is it?</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder={kind === 'anniversary' ? 'Our wedding anniversary' : kind === 'birthday' ? "Whose birthday?" : kind === 'date' ? 'Date night' : 'Name this day'} style={field} />
      </label>
      <label style={{ display: 'grid', gap: 6 }}>
        <span style={{ fontSize: 16 }}>{yearly && (kind === 'anniversary' || kind === 'birthday') ? 'Date (use the first year, so we can count the years)' : 'Date'}</span>
        <input type="date" value={on} onChange={(e) => setOn(e.target.value)} aria-label="Date" style={field} />
      </label>
      <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 17 }}>
        <input type="checkbox" checked={yearly} onChange={(e) => setYearly(e.target.checked)} style={{ width: 22, height: 22, accentColor: '#16202E' }} />
        Repeats every year
      </label>
      <label style={{ display: 'grid', gap: 6 }}>
        <span style={{ fontSize: 16, color: 'var(--muted)' }}>Note (optional)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="A plan, a place, a reminder" style={field} />
      </label>
      <div style={{ display: 'flex', gap: 10 }}>
        {onCancel && <button type="button" onClick={onCancel} style={{ ...secondary, flex: 1, padding: '12px 10px', fontSize: 15 }}>Cancel</button>}
        <button type="submit" disabled={!ready || busy} style={{ ...primary, flex: 1, padding: '12px 10px', fontSize: 15, opacity: !ready || busy ? 0.55 : 1 }}>{initial ? 'Save changes' : 'Add to our calendar'}</button>
      </div>
    </form>
  )
}

function DateRow({ d, next, days, act, busy }) {
  const [editing, setEditing] = useState(false)
  const [removing, setRemoving] = useState(false)
  const small = { background: 'none', border: '1px solid #D6CCB8', borderRadius: 9, padding: '7px 12px', fontFamily: UI, fontSize: 14, fontWeight: 500, color: 'var(--ink)' }
  const shown = next || parseDay(d.on_date)
  const soon = next && days <= 7
  if (editing) return <li><DateForm initial={d} busy={busy} onCancel={() => setEditing(false)} onSave={(args) => act('at_save_date', args).then((ok) => { if (ok) setEditing(false) })} /></li>
  return (
    <li style={{ ...card, display: 'grid', gap: 10, borderColor: soon ? '#D8C7A6' : 'var(--line)' }} data-date-row>
      <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
        <div aria-hidden="true" style={{ width: 56, flexShrink: 0, textAlign: 'center', background: soon ? 'var(--navy)' : 'var(--wash)', color: soon ? FOIL : 'var(--ink)', borderRadius: 12, padding: '7px 0 8px' }}>
          <div style={{ fontFamily: UI, fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{MONTHS[shown.getMonth()]}</div>
          <div style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 28, lineHeight: 1 }}>{shown.getDate()}</div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 22, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{d.title}</div>
          <div style={{ fontSize: 15, color: soon ? 'var(--wine)' : 'var(--muted)' }}>
            {next ? whenText(days) : shown.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
            {next && ` · ${shown.toLocaleDateString(undefined, { weekday: 'short' })}${shown.getFullYear() !== new Date().getFullYear() ? ' ' + shown.getFullYear() : ''}`}
            {milestone(d, next) && ` · ${milestone(d, next)}`}
            {d.yearly && !milestone(d, next) && ' · Every year'}
          </div>
          {d.note && <div style={{ fontSize: 16, color: '#4A5866', marginTop: 3, overflowWrap: 'anywhere' }}>{d.note}</div>}
        </div>
      </div>
      {!removing ? (
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" onClick={() => setEditing(true)} style={small}>Edit</button>
          <button type="button" aria-label={`Remove ${d.title}`} onClick={() => setRemoving(true)} style={{ ...small, color: 'var(--muted)' }}>Remove</button>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ flex: 1, fontSize: 16 }}>Remove this from your calendar, for both of you?</span>
          <button type="button" disabled={busy} onClick={() => act('at_delete_date', { p_id: d.id })} style={{ ...small, background: 'var(--wine)', color: '#fff', borderColor: 'var(--wine)' }}>Remove</button>
          <button type="button" onClick={() => setRemoving(false)} style={small}>Keep</button>
        </div>
      )}
    </li>
  )
}

function CalendarView({ state, act, busy, error }) {
  const [adding, setAdding] = useState(false)
  const dates = state.dates || []
  const coming = upcomingDates(dates)
  const past = dates.filter((d) => !nextOccurrence(d)).sort((a, b) => parseDay(b.on_date) - parseDay(a.on_date))
  const spouse = state.couple.members.find((m) => !m.me)
  return (
    <div style={{ display: 'grid', gap: 16 }} data-calendar>
      <p style={{ color: 'var(--muted)' }}>The days that matter to the two of you. You are both reminded a week before yearly dates, the day before, and that morning.</p>
      {adding ? (
        <DateForm busy={busy} onCancel={() => setAdding(false)} onSave={(args) => act('at_save_date', args).then((ok) => { if (ok) setAdding(false) })} />
      ) : (
        <button type="button" onClick={() => setAdding(true)} style={primary} data-add-date>Add an important date</button>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {dates.length === 0 && !adding && <p style={{ color: 'var(--muted)', textAlign: 'center', padding: '10px 8px' }}>Nothing yet. Start with your anniversary and each other's birthdays.</p>}
      {coming.length > 0 && (
        <section>
          <div style={{ ...eyebrow, color: 'var(--muted)', margin: '0 2px 8px' }}>Coming up</div>
          <ul style={{ listStyle: 'none', display: 'grid', gap: 10 }}>
            {coming.map(({ d, next, days }) => <DateRow key={d.id} d={d} next={next} days={days} act={act} busy={busy} />)}
          </ul>
        </section>
      )}
      {past.length > 0 && (
        <details data-past-dates>
          <summary style={{ ...card, display: 'flex', alignItems: 'center' }}><span style={{ flex: 1, fontSize: 18 }}>Past dates</span><span style={{ color: 'var(--muted)' }}>{past.length}</span></summary>
          <ul style={{ listStyle: 'none', display: 'grid', gap: 10, marginTop: 10 }}>
            {past.map((d) => <DateRow key={d.id} d={d} next={null} days={null} act={act} busy={busy} />)}
          </ul>
        </details>
      )}
      {spouse && <p style={{ fontSize: 14.5, color: 'var(--muted)', textAlign: 'center' }}>{spouse.name} can see, change and remove these too.</p>}
    </div>
  )
}

// The Notes tab holds two things: thank-you notes, and Just Us, the private notes between husband and wife.
// Just Us stays covered until it is tapped, and covers itself again whenever the app leaves the screen, so it is
// not on show if someone else picks up the phone. (A cover, not a lock: anyone signed in as you can open it.)
function NotesTab(props) {
  const [view, setView] = useState('thanks')
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const hide = () => { if (document.visibilityState !== 'visible') setOpen(false) }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [])
  const waiting = props.state.items.filter((i) => i.kind === 'intimate').length
  const seg = (id, label) => (
    <button type="button" role="tab" aria-selected={view === id} onClick={() => { setView(id); setOpen(false) }}
      style={{ flex: 1, padding: '10px 8px', borderRadius: 10, border: 'none', fontSize: 16, fontFamily: UI, fontWeight: 600, background: view === id ? 'var(--ink)' : 'transparent', color: view === id ? IVORY : 'var(--muted)' }}>{label}</button>
  )
  return (
    <div style={{ display: 'grid', gap: 16 }} data-notes-tab>
      <Band><h1 style={bandTitle}>Notes</h1></Band>
      <div role="tablist" style={{ display: 'flex', gap: 4, background: 'var(--wash)', borderRadius: 12, padding: 4 }}>
        {seg('thanks', 'Thank-you')}{seg('intimate', 'Just Us')}
      </div>
      {view === 'thanks' && <ListTab kind="thanks" bare {...props} />}
      {view === 'intimate' && !open && (
        <section style={{ ...card, textAlign: 'center', display: 'grid', gap: 12, padding: '30px 20px' }} data-just-us-cover>
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="var(--gold)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ justifySelf: 'center' }}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
          <div style={{ ...h2, fontSize: 27 }}>Just Us</div>
          <p style={{ color: 'var(--muted)' }}>Private notes between husband and wife. {waiting ? `${waiting} here.` : 'Nothing here yet.'} Kept covered until you open it.</p>
          <button type="button" onClick={() => setOpen(true)} style={primary}>Open</button>
        </section>
      )}
      {view === 'intimate' && open && (
        <>
          <ListTab kind="intimate" bare {...props} />
          <button type="button" onClick={() => setOpen(false)} style={{ ...quiet, justifySelf: 'center', color: 'var(--muted)' }}>Cover this again</button>
        </>
      )}
    </div>
  )
}

// The Dates tab holds two things: the calendar of important dates, and the running list of date ideas.
function DatesTab(props) {
  const [view, setView] = useState('calendar')
  const seg = (id, label) => (
    <button type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)}
      style={{ flex: 1, padding: '10px 8px', borderRadius: 10, border: 'none', fontSize: 16, fontFamily: UI, fontWeight: 600, background: view === id ? 'var(--ink)' : 'transparent', color: view === id ? IVORY : 'var(--muted)' }}>{label}</button>
  )
  return (
    <div style={{ display: 'grid', gap: 16 }} data-dates-tab>
      <Band><h1 style={bandTitle}>Dates</h1></Band>
      <div role="tablist" style={{ display: 'flex', gap: 4, background: 'var(--wash)', borderRadius: 12, padding: 4 }}>
        {seg('calendar', 'Calendar')}{seg('ideas', 'Date ideas')}
      </div>
      {view === 'calendar' ? <CalendarView {...props} /> : <ListTab kind="date" bare {...props} />}
    </div>
  )
}

// ── More: the couple, notifications, access, account ───────────────────────────────────────────
function Section({ title, children }) {
  return (
    <section>
      <div style={{ fontFamily: UI, fontSize: 13, fontWeight: 600, color: 'var(--muted)', margin: '0 2px 8px' }}>{title}</div>
      <div style={card}>{children}</div>
    </section>
  )
}

function MoreTab({ state, act, busy, error, onUnlock, onSignOut }) {
  const me = state.couple.members.find((m) => m.me), spouse = state.couple.members.find((m) => !m.me)
  const [name, setName] = useState(me.name)
  const [leaving, setLeaving] = useState(false)
  const theme = { text: 'var(--ink)', muted: 'var(--muted)', card: 'var(--card)', border: 'var(--line)', danger: '#6A2431', dangerF: 'rgba(124,45,58,0.07)', dangerB: 'rgba(124,45,58,0.4)', dark: false }
  return (
    <div style={{ display: 'grid', gap: 22 }} data-more>
      <Band><h1 style={bandTitle}>More</h1></Band>
      {error && <Notice tone="error">{error}</Notice>}

      <Section title="The two of you">
        <div style={{ display: 'grid', gap: 14 }}>
          <div style={{ fontSize: 18 }}>{spouse ? `${me.name} & ${spouse.name}` : `${me.name} (waiting for your spouse to join)`}</div>
          {!spouse && <div style={{ fontSize: 16, color: 'var(--muted)' }}>Your code: <strong style={{ fontFamily: UI, letterSpacing: '0.2em', color: 'var(--ink)' }}>{state.couple.code}</strong></div>}
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 16, color: 'var(--muted)' }}>Your first name</span>
            <span style={{ display: 'flex', gap: 8 }}>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} style={{ ...field, flex: 1 }} />
              <button type="button" disabled={busy || !has(name) || name.trim() === me.name} onClick={() => act('at_set', { p_name: name })} style={{ background: 'var(--ink)', color: '#fff', border: 'none', borderRadius: 12, padding: '0 16px', fontSize: 16, opacity: !has(name) || name.trim() === me.name ? 0.45 : 1 }}>Save</button>
            </span>
          </label>
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 16, color: 'var(--muted)' }}>Check-in day (for both of you)</span>
            <select value={state.couple.checkin_day} onChange={(e) => act('at_set', { p_checkin_day: Number(e.target.value) })} style={field} aria-label="Check-in day">
              {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          </label>
        </div>
      </Section>

      <Section title="Notifications"><NotifySettings supabase={supabase} dayName={DAYS[state.couple.checkin_day]} /></Section>

      <Section title="Access">
        {state.paid ? (
          <div style={{ fontSize: 17 }}>✓ All 52 weeks are unlocked for both of you.</div>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ fontSize: 17 }}>Week 1 and the shared lists are free. All 52 weeks are $49.99 once, for both of you.</div>
            <button type="button" onClick={onUnlock} style={primary}>Get Lifetime Access</button>
          </div>
        )}
      </Section>

      <ScriptureCredits notices={['BSB']} theme={theme} />
      <AccountPrivacy supabase={supabase} theme={theme}
        deletes={"This permanently deletes your Elora Radiance account and everything saved in it, in every app: Anchored Together, Anchored Steps Year 1 and Year 2, Armed & Anchored, and The Red Letters. In Anchored Together your check-in answers are removed; what you added to the shared lists stays for your spouse. It can't be undone."} />

      <Section title="More from Elora Radiance">
        <ul style={{ listStyle: 'none', display: 'grid', gap: 10 }}>
          {[['Anchored Steps', 'A 52-week guided Scripture journal.', 'https://eloraradiance.com/anchored-steps'], ['Armed & Anchored', 'Spiritual warfare training: 26 weapons of the believer.', 'https://eloraradiance.com/armed-anchored'], ['Anchored Verse', 'Scripture for what you are feeling right now. Free.', 'https://verse.eloraradiance.com'], ['The Red Letters', 'The words of Jesus by theme. Free.', 'https://eloraradiance.com/red-letters'], ['The Living Planner', 'Tasks, habits, goals, budget and faith in one place.', 'https://eloraradiance.com/the-living-planner']].map(([n, d, u]) => (
            <li key={n}><a href={u} target="_blank" rel="noopener" style={{ color: 'var(--ink)', textDecoration: 'none', display: 'block' }}><strong style={{ fontWeight: 600 }}>{n}</strong><br /><span style={{ color: 'var(--muted)', fontSize: 16 }}>{d}</span></a></li>
          ))}
        </ul>
      </Section>

      <Section title="This account">
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ fontSize: 16, color: 'var(--muted)', overflowWrap: 'anywhere' }}>Signed in as {state.user.email}</div>
          <button type="button" onClick={onSignOut} style={secondary}>Sign out</button>
          {!leaving ? <button type="button" onClick={() => setLeaving(true)} style={{ ...quiet, color: 'var(--muted)', fontSize: 15 }}>Leave this couple</button> : (
            <div style={{ display: 'grid', gap: 10 }} data-leave>
              <div style={{ fontSize: 16 }}>Leaving removes your check-in answers and disconnects you from {spouse ? spouse.name : 'this couple'}. Use this only if you joined the wrong code.</div>
              <button type="button" disabled={busy} onClick={() => act('at_leave')} style={{ ...primary, background: 'var(--wine)', borderColor: 'var(--wine)', boxShadow: 'none' }}>Leave</button>
              <button type="button" onClick={() => setLeaving(false)} style={secondary}>Stay</button>
            </div>
          )}
        </div>
      </Section>
      <p style={{ textAlign: 'center', fontSize: 14, color: 'var(--muted)' }}>© 2026 Elora Radiance Co. LLC</p>
    </div>
  )
}

// ── the app ────────────────────────────────────────────────────────────────────────────────────
const TABS = [
  { id: 'week', label: 'Week', icon: 'M4 5h16v15H4zM4 9h16M8 3v4M16 3v4' },
  { id: 'prayer', label: 'Prayer', icon: 'M12 3v18M7 8h10' },
  { id: 'thanks', label: 'Notes', icon: 'M12 20s-7-4.4-7-9.5A4 4 0 0 1 12 8a4 4 0 0 1 7 2.5C19 15.6 12 20 12 20z' },
  { id: 'date', label: 'Dates', icon: 'M12 3l2.6 5.6 6 .8-4.4 4.2 1.1 6-5.3-3-5.3 3 1.1-6L3.4 9.4l6-.8z' },
  { id: 'more', label: 'More', icon: 'M5 12h.01M12 12h.01M19 12h.01' },
]

export default function Together({ state, setState, reload, onUnlock, onSignOut, inviteCode }) {
  const [tab, setTab] = useState('week')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // One place for every change. Resolves true when it went through. `quiet` saves (drafts) show no spinner or error.
  const act = useCallback(async (fn, args, opts = {}) => {
    if (!opts.quiet) { setBusy(true); setError('') }
    try {
      const next = await call(fn, args)
      if (next) setState(next)
      return true
    } catch (e) {
      const msg = friendly(e.message)
      if (msg === 'locked') onUnlock()
      else if (!opts.quiet) setError(msg)
      return false
    } finally {
      if (!opts.quiet) setBusy(false)
    }
  }, [setState, onUnlock])

  // Your spouse changes things too: look again when the app comes back to the front, and every minute while open.
  useEffect(() => {
    const look = () => { if (document.visibilityState === 'visible') reload() }
    document.addEventListener('visibilitychange', look)
    window.addEventListener('focus', look)
    const t = setInterval(look, 60000)
    return () => { document.removeEventListener('visibilitychange', look); window.removeEventListener('focus', look); clearInterval(t) }
  }, [reload])

  const go = (id) => { setTab(id); setError(''); try { window.scrollTo(0, 0) } catch { /* not a browser */ } }

  if (!state.couple) return <Setup act={act} busy={busy} error={error} inviteCode={inviteCode} email={state.user.email} onSignOut={onSignOut} />

  const shared = { state, act, busy, error }
  return (
    <div style={{ minHeight: '100vh', overflowX: 'hidden' }}>
      <main style={{ maxWidth: 620, margin: '0 auto', padding: '0 18px calc(env(safe-area-inset-bottom, 0px) + 104px)' }}>
        {tab === 'week' && <WeekTab {...shared} onUnlock={onUnlock} onDates={() => go('date')} />}
        {tab === 'prayer' && <ListTab key={tab} kind={tab} {...shared} />}
        {tab === 'thanks' && <NotesTab {...shared} />}
        {tab === 'date' && <DatesTab {...shared} />}
        {tab === 'more' && <MoreTab {...shared} onUnlock={onUnlock} onSignOut={onSignOut} />}
      </main>
      <nav aria-label="Sections" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, background: 'var(--linen-dark) 0 0 / 200px 200px, rgba(20,29,41,0.97)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)', borderTop: '1px solid rgba(211,182,124,0.4)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', zIndex: 20 }}>
        <div style={{ maxWidth: 620, margin: '0 auto', display: 'flex' }}>
          {TABS.map((t) => (
            <button key={t.id} type="button" onClick={() => go(t.id)} aria-current={tab === t.id ? 'page' : undefined}
              style={{ flex: 1, background: 'none', border: 'none', padding: '9px 2px 8px', display: 'grid', justifyItems: 'center', gap: 2, color: tab === t.id ? FOIL : 'rgba(243,237,224,0.6)', minHeight: 56 }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={tab === t.id ? 2.1 : 1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={t.icon} /></svg>
              <span style={{ fontSize: 11, fontFamily: UI, fontWeight: tab === t.id ? 600 : 500 }}>{t.label}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}
