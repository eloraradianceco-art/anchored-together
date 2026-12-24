import { useState, useEffect, useCallback, Component } from 'react'
import { supabase } from './supabaseClient'
import { call, friendly } from './api'
import Paywall from './components/Paywall'
import Auth from './components/Auth'
import Together from './Together'

class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null } }
  static getDerivedStateFromError(error) { return { error } }
  render() {
    if (this.state.error) return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 14, padding: 24, textAlign: 'center', background: '#141D29', color: '#DDD6C7' }}>
        <div style={{ fontFamily: "'Cormorant Garamond',Georgia,serif", fontSize: 26, fontWeight: 600, color: '#F3EDE0' }}>Something went wrong</div>
        <div style={{ maxWidth: 360 }}>Nothing you saved was lost. Reload to carry on.</div>
        <button onClick={() => window.location.reload()} style={{ background: '#D3B67C', color: '#141D29', border: 'none', borderRadius: 12, padding: '12px 22px', fontSize: 16, fontWeight: 600 }}>Reload</button>
      </div>
    )
    return this.props.children
  }
}

// An invitation link (?join=CODE) is remembered through sign-up, so the code is already filled in afterwards.
function rememberInvite() {
  try {
    const code = new URLSearchParams(window.location.search).get('join')
    if (code) localStorage.setItem('at_invite', code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))
  } catch { /* private mode */ }
}
rememberInvite()
const invite = () => { try { return localStorage.getItem('at_invite') || '' } catch { return '' } }

function AppInner() {
  const [session, setSession] = useState(null)
  const [state, setState] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [showSignIn, setShowSignIn] = useState(false) // false | 'signin' | 'signup'
  const [showUnlock, setShowUnlock] = useState(false)
  const [verifyTries, setVerifyTries] = useState(0)
  const [inviteDismissed, setInviteDismissed] = useState(false)

  const params = new URLSearchParams(window.location.search)
  const stripeSessionId = params.get('session_id')
  const returnedFromCheckout = !!stripeSessionId || params.get('paid') === 'true'

  // Remember a checkout the moment the buyer arrives back from Stripe
  useEffect(() => {
    try {
      if (stripeSessionId) localStorage.setItem('pending_stripe_session', stripeSessionId)
      else if (returnedFromCheckout && !localStorage.getItem('pending_stripe_session')) localStorage.setItem('pending_stripe_session', 'pending')
    } catch { /* private mode */ }
  }, [stripeSessionId, returnedFromCheckout])

  const pendingSession = () => { try { return localStorage.getItem('pending_stripe_session') } catch { return null } }

  // Loads this account. The database applies any purchase made with this account, this email or the checkout just finished.
  const load = useCallback(async () => {
    try {
      const pending = pendingSession()
      const data = await call('at_load', pending && pending.startsWith('cs_') ? { checkout_session: pending } : {})
      setState(data || null); setLoadError('')
      if (data?.paid && pending) {
        try { localStorage.removeItem('pending_stripe_session') } catch { /* private mode */ }
        if (returnedFromCheckout) window.history.replaceState({}, '', window.location.pathname)
        setShowUnlock(false)
      }
    } catch (e) {
      setLoadError(friendly(e.message))
    } finally {
      setLoading(false)
    }
  }, [returnedFromCheckout])

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      if (session) load(); else setLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session)
      if (!session) { setState(null); setLoading(false) }
    })
    return () => subscription.unsubscribe()
  }, [load])

  // Just paid: Stripe tells our server within seconds. Check a few times before showing the unlock page again.
  const pendingPurchase = !!pendingSession()
  const MAX_TRIES = 8
  useEffect(() => {
    if (!session || !state || state.paid || !pendingPurchase || verifyTries >= MAX_TRIES) return
    const t = setTimeout(() => { setVerifyTries((n) => n + 1); load() }, 2500)
    return () => clearTimeout(t)
  }, [session, state, pendingPurchase, verifyTries, load])

  const handleAuthComplete = async () => {
    const { data: { session } } = await supabase.auth.getSession()
    setSession(session)
    if (session) { setLoading(true); await load() }
    setShowSignIn(false)
  }

  const signOut = async () => {
    try { for (const k of Object.keys(localStorage)) if (k.startsWith('at_draft_')) localStorage.removeItem(k) } catch { /* private mode */ }
    await supabase.auth.signOut()
    setShowUnlock(false)
  }

  if (loading) return <LoadingScreen />

  // Returned from Stripe, not signed in yet: create the account (or sign in)
  if (returnedFromCheckout && !session) return <Auth isNewUser onComplete={handleAuthComplete} />

  if (!session) {
    if (showSignIn) return <Auth key={showSignIn} initialMode={showSignIn === 'signup' ? 'signup' : 'signin'} freeStart={showSignIn === 'signup'} joining={!!invite()}
      onComplete={handleAuthComplete} onBack={() => setShowSignIn(false)} />
    if (invite() && !inviteDismissed) return <Auth key="invited" initialMode="signup" joining onComplete={handleAuthComplete} onBack={() => setInviteDismissed(true)} />
    return <Paywall onShowSignIn={() => setShowSignIn('signin')} onTryFree={() => setShowSignIn('signup')} />
  }

  if (!state) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 14, padding: 24, textAlign: 'center', background: '#141D29', color: '#DDD6C7' }}>
      <div style={{ maxWidth: 340 }}>{loadError || "We couldn't load your account."}</div>
      <button onClick={() => { setLoading(true); load() }} style={{ background: '#D3B67C', color: '#141D29', border: 'none', borderRadius: 12, padding: '12px 22px', fontSize: 16, fontWeight: 600 }}>Try again</button>
      <button onClick={signOut} style={{ background: 'none', border: 'none', color: '#D3B67C', textDecoration: 'underline', fontSize: 15 }}>Sign out</button>
    </div>
  )

  // Just paid and still confirming
  if (!state.paid && pendingPurchase && verifyTries < MAX_TRIES) return <LoadingScreen message="Confirming your purchase…" />

  if (showUnlock && !state.paid) return (
    <Paywall session={session} pending={pendingPurchase}
      onCheckAgain={() => { setVerifyTries(0); load() }} onSignOut={signOut} onBack={() => setShowUnlock(false)} />
  )

  return <Together state={state} setState={setState} reload={load} session={session} onUnlock={() => setShowUnlock(true)} onSignOut={signOut} inviteCode={invite()} />
}

export default function App() {
  return <ErrorBoundary><AppInner /></ErrorBoundary>
}

function LoadingScreen({ message }) {
  return (
    <div style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', textAlign: 'center', background: 'radial-gradient(120% 90% at 50% 20%, #24344A 0%, #141D29 70%)' }}>
      <svg width="74" height="46" viewBox="0 0 50 31" fill="none" stroke="#D3B67C" strokeWidth="2.2" aria-hidden="true" style={{ marginBottom: 18 }}><circle cx="17.5" cy="15.5" r="13" /><circle cx="32.5" cy="15.5" r="13" /></svg>
      <div style={{ fontFamily: "'Cormorant Garamond',Georgia,serif", color: '#F3EDE0', fontSize: 28, fontWeight: 600, marginBottom: 6 }}>Anchored Together</div>
      <div style={{ color: '#9BA5AF', fontSize: 16, fontStyle: 'italic' }}>{message || 'Opening…'}</div>
    </div>
  )
}
