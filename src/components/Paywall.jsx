// Welcome page (signed out) and unlock page (signed in, not purchased yet). Week 1 is free; this page is what
// opening Week 2 leads to. Layout: components/EntryScreens.jsx, shared with the other Elora Radiance apps.
import { Welcome } from './EntryScreens.jsx'
import { BRAND, STRIPE_LINK } from '../entryBrand.js'

// Signed-in buyers carry their account to Stripe so the purchase unlocks it directly.
function buyLink(session) {
  if (!session?.user) return STRIPE_LINK
  const q = new URLSearchParams({ client_reference_id: session.user.id })
  if (session.user.email) q.set('prefilled_email', session.user.email)
  return STRIPE_LINK + '?' + q.toString()
}

export default function Paywall({ onShowSignIn, onTryFree, onBack, session, pending, onCheckAgain, onSignOut }) {
  return (
    <Welcome brand={BRAND} session={session} buyHref={buyLink(session)}
      onSignIn={onShowSignIn} onSignOut={onSignOut} onCheckAgain={session ? onCheckAgain : undefined}
      onTryFree={onTryFree} freeCta={BRAND.freeCta} freeFine={BRAND.freeFine} onBack={onBack} backLabel="Back to your week"
      notice={pending && session ? 'Just paid? It can take a minute to show up. Tap Check Again.' : null} />
  )
}
