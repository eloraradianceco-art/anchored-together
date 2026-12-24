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
  colors: {
    bg: '#FBF7F0',
    glow: 'radial-gradient(ellipse at 15% 0%, rgba(168,80,58,0.10) 0%, transparent 55%), radial-gradient(ellipse at 85% 100%, rgba(169,130,63,0.12) 0%, transparent 50%)',
    eyebrow: '#8A6A2F', title: '#22303F', text: '#33414F', muted: '#5E6B78', accent: '#8A6A2F', link: '#8F4230',
    card: '#FFFFFF', cardBorder: '#E3D8C5', cardShadow: '0 1px 2px rgba(34,48,63,0.05)',
    divider: '#EDE4D3',
    ctaBg: '#A8503A', ctaBorder: '#A8503A', ctaText: '#FFFFFF',
    panel: '#FFFFFF', panelBorder: '#E3D8C5',
    inputBg: '#FFFFFF', inputBorder: '#CFC3AE', inputText: '#22303F', placeholder: '#7A8591',
    tabBg: '#F4ECDF', tabActiveBg: '#22303F', tabActiveText: '#FFFFFF',
    errorBg: 'rgba(168,80,58,0.08)', errorBorder: 'rgba(168,80,58,0.4)', errorText: '#8F3A26',
    okBg: 'rgba(63,107,82,0.08)', okBorder: 'rgba(63,107,82,0.35)', okText: '#2F5740',
  },
}

// Stripe payment link: $49.99 once. The purchase belongs to the buyer's account and unlocks their spouse too.
export const STRIPE_LINK = 'https://buy.stripe.com/eVq5kC3Va2Tk7CDdE757W0j'
export const APP_URL = 'https://together.eloraradiance.com'
