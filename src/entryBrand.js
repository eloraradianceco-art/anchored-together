// Words and colors for this app's welcome, sign-in and unlock screens (components/EntryScreens.jsx,
// the same file as in the other Elora Radiance apps).
export const BRAND = {
  name: 'Anchored Together',
  shortName: 'Together',
  icon: '/icon-192.png',
  tagline: 'A Weekly Check-In for Married Couples',
  verse: { text: 'A cord of three strands is not quickly broken.', ref: 'Ecclesiastes 4:12 · BSB' },
  headline: 'Stay close on purpose. One honest check-in a week.',
  unlockHeadline: 'Keep going. All 52 weeks, for both of you.',
  groups: [
    { title: 'Each week', items: ['One Scripture, a reflection and a question for your marriage', 'Thank you, close, missed, ahead, pray: asked a new way every week', 'One small step to take together'] },
    { title: 'Honest', items: ['Answer on your own, with no one watching', 'Answers stay sealed until you have both finished', 'Open them together and talk'] },
    { title: 'All week', items: ['A shared prayer list, with answers marked', 'Thank-you notes, date ideas and a shared calendar of important dates', 'Your spouse is notified when you add something'] },
  ],
  price: '$49.99 once, for both of you',
  priceNote: 'No subscription. One purchase unlocks your spouse too.',
  cta: 'Get Lifetime Access',
  from: 'One-time purchase, $49.99 per couple · No subscription',
  offerName: 'Anchored Together · All 52 Weeks',
  fine: '',
  freeCta: 'Start Week 1 Free',
  freeFine: 'Free account, no card. The whole first week, with the shared prayer list, notes, date ideas and calendar.',
  signInPrompt: 'Already have an account?',
  signinSubtitle: 'Welcome back',
  signupSubtitle: 'Create your account',
  // The welcome, sign-in and unlock screens are the cover of the book: midnight navy with gold foil.
  colors: {
    bg: '#141D29',
    glow: 'radial-gradient(ellipse at 50% -10%, rgba(211,182,124,0.16) 0%, transparent 55%), radial-gradient(ellipse at 85% 110%, rgba(124,45,58,0.20) 0%, transparent 50%)',
    eyebrow: '#D3B67C', title: '#F3EDE0', text: '#DDD6C7', muted: '#9BA5AF', accent: '#D3B67C', link: '#D3B67C',
    card: 'rgba(255,255,255,0.04)', cardBorder: 'rgba(211,182,124,0.28)', cardShadow: 'none',
    divider: 'rgba(211,182,124,0.16)',
    ctaBg: '#D3B67C', ctaBorder: '#D3B67C', ctaText: '#141D29',
    panel: 'rgba(255,255,255,0.05)', panelBorder: 'rgba(211,182,124,0.3)',
    inputBg: 'rgba(255,255,255,0.07)', inputBorder: 'rgba(211,182,124,0.35)', inputText: '#F3EDE0', placeholder: '#8892A0',
    tabBg: 'rgba(255,255,255,0.06)', tabActiveBg: '#D3B67C', tabActiveText: '#141D29',
    errorBg: 'rgba(196,90,104,0.14)', errorBorder: 'rgba(196,90,104,0.5)', errorText: '#F0B4BC',
    okBg: 'rgba(120,170,140,0.14)', okBorder: 'rgba(120,170,140,0.45)', okText: '#BFE0CB',
  },
}

// Stripe payment link: $49.99 once. The purchase belongs to the buyer's account and unlocks their spouse too.
export const STRIPE_LINK = 'https://buy.stripe.com/eVq5kC3Va2Tk7CDdE757W0j'
export const APP_URL = 'https://together.eloraradiance.com'
