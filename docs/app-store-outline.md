# Anchored Together: getting it on the App Store (outline written 2026-12-24)

Asked by Anthony 2026-12-24: "a complete detailed outline to get together on App Store". Nothing here is built yet.
The app today is the website version at together.eloraradiance.com. The route is the same one the other Elora apps
took: the website wrapped with Capacitor, built by Codemagic, purchases through Apple with RevenueCat.

**Who does what:** "Claude" steps are code and can be done in a session. "Anthony" steps need the Apple, Codemagic or
RevenueCat sites, or a real phone.

**Rough size:** about three working sessions of code, one evening of Apple setup, then two phones for testing.
Apple's review time is outside our control.

---

## 0. Decide first (these change what gets built)

| # | Decision | Recommendation | Why it matters |
|---|---|---|---|
| 1 | Price in the App Store | $49.99 once, same as the website | The standing rule is one price everywhere. |
| 2 | Who a purchase covers | One purchase opens the app for both spouses (as on the website) | Apple allows it because access belongs to the account, not the device. Family Sharing stays off. |
| 3 | What is free | Week 1, the prayer list, notes, Just Us, date ideas and the calendar | A reviewer must be able to use the app before paying. Same as the website. |
| 4 | Just Us in version 1.0 | Keep it, with two safety additions (step 2.6) | It is private writing between two people, which Apple treats as user-written content. See the risks in section 7. |
| 5 | Invitation link | Version 1.0: the spouse types the 6-character code | A link that opens the app directly needs extra Apple setup (step 2.7). It can follow in 1.1. |
| 6 | Giving line | Still open | If the 10% commitment covers this app, the line goes on the purchase screen as in the other Anchored apps. |
| 7 | All-Access | Still open | The app already opens for All-Access members. The All-Access page does not say so. |

---

## 1. Apple and service setup (Anthony, about an hour)

1. **Apple Developer → Identifiers:** new App ID `com.eloraradiance.anchoredtogether`, with **Push Notifications** ticked.
2. **App Store Connect → Apps → +:** name "Anchored Together", that bundle ID, SKU `anchoredtogether`, primary
   language English (U.S.).
3. **Apple Developer → Profiles:** an "App Store Connect" profile for the new App ID using the existing
   `elora_distribution` certificate. Name it `anchored_together_appstore`.
4. **Codemagic → Code signing identities → Provisioning profiles → Fetch profiles**, tick the new one.
5. **Push key:** the planner already has an Apple push key (.p8). One key works for every app on the team, so the
   same key's text goes into the shared database's secrets (step 2.4 says where). Never paste it into chat.
6. **App Store Connect → the app → In-App Purchases → +:** Non-Consumable, reference name "Lifetime Access",
   product ID **`at_lifetime_access`**, price $49.99, Family Sharing off. Display name "Lifetime Access",
   description "All 52 weeks, for both of you." (30 characters). A product ID can never be reused, so type it once, carefully.
7. **RevenueCat:** new project "Anchored Together" → add the App Store app (bundle ID, the existing In-App Purchase
   key) → entitlement `lifetime` → product `at_lifetime_access` → offering `default` with one **Lifetime** package →
   webhook (address and secret come from step 2.3). The public key (`appl_…`) is safe to send in chat; the secret key
   is not.
8. **RevenueCat → the new app → Apple Small Business Program:** enter the effective date from Apple's acceptance email.

---

## 2. Code (Claude)

### 2.1 Wrap the app
- Capacitor 8 in the `anchored-together` repo, **one branch** (`main`), as Anchored Verse does: Vercel builds the
  website, Codemagic builds the app from the same code. An `isNative` switch turns app-only behaviour on.
- App name "Anchored Together", "Together" under the icon. iPhone (portrait) and iPad. iOS 15 or later.
- Icon and launch screen from the existing navy and gold rings icon (1024 × 1024, no transparency).
- `Info.plist` export-compliance answer and `PrivacyInfo.xcprivacy` (no tracking), copied from Armed & Anchored.
- `codemagic.yaml`: one workflow, "iOS to TestFlight", upload only.

### 2.2 Sign-in on the phone
- Keep the sign-in in the phone's own storage so people stay signed in.
- Sign-up and password-reset emails keep pointing at together.eloraradiance.com (reset on the web, then sign in to the app).

### 2.3 Buying inside the app
- No Stripe link, no website price and no "More from Elora Radiance" links anywhere in the App Store build.
- The unlock screen shows Apple's price for the person's country, **Unlock all 52 weeks**, **Restore purchases**,
  and Terms and Privacy links.
- Server: the shared `store-sync` function learns `app=at`. A confirmed Apple purchase marks the buyer as paid, and
  the existing couple rule then opens the app for the spouse too. A refund removes access only if nothing else paid
  for it (a website purchase, All-Access or complimentary access).
- Test purchases (TestFlight and Apple's reviewer) unlock for real, as in the other apps.

### 2.4 Notifications on iPhone (the largest piece)
- Today the app sends **web** notifications only. The App Store app needs Apple's push service, and the shared
  database has no Apple sender yet (the planner has one in its own database, which is the pattern to copy).
- Build: the phone registers with Apple and saves its device token to the account; a sender signs each message with
  the push key and delivers the same events as today: spouse joined, finished a check-in, opened the next week, added
  a prayer request, note, date idea or date, marked a prayer answered, left a private note; plus date reminders and
  the weekly check-in reminder.
- Messages still never include what was written. Tapping one opens the right tab.
- Secrets to add to the shared database: key ID, team ID `HC658Y5Y3D`, the key's text.

### 2.5 App-only polish
- No "Add to Home Screen" wording. Status bar set for the navy cover.
- Just Us covers itself when the app goes to the background (already does on the web; verify in the app).
- Share sheet for the invitation (Messages, Mail, AirDrop).

### 2.6 Safety additions for Just Us and the shared lists
- A **Report a concern** link (opens an email to support) on Just Us and in More.
- Wording in More that **Leave this couple** ends all sharing at once and removes the private notes.
- These answer Apple's rules for user-written content: a way to report, a way to cut someone off, and contact details.

### 2.7 Invitation
- Version 1.0: the invitation message carries the code and the App Store link. The spouse installs, signs up and
  types the code.
- Later (1.1): a link that opens the app with the code filled in. Needs an association file on
  together.eloraradiance.com and the Associated Domains setting on the App ID.

### 2.8 Tests
- The existing two-spouse browser test runs against the app build with a stand-in for the phone (as the planner and
  Anchored Verse do), plus new checks: no Stripe or website links, purchase and restore with a stand-in App Store,
  device token saved, sign-out clears the purchase sign-in.

---

## 3. First build and real-phone testing (Anthony, with his wife's phone)

1. Codemagic → Add application → `anchored-together`, branch `main`, workflow "iOS to TestFlight" → Start build.
2. Install from TestFlight on **two** phones, one account each.
3. Check on the phones:
   - Sign up, start a couple, send the invitation, join with the code. Names appear on both phones.
   - Turn on notifications on both. Each spouse action arrives on the other phone, with no written content in it.
   - Finish a check-in on one phone: the seal shows. Finish on the other: both sets of answers open.
   - Add a date for tomorrow and confirm the 8 am reminder.
   - Just Us: send a note; switch apps and come back: it is covered again.
   - Week 2 is locked. Buy with a sandbox account on one phone: week 2 opens on **both** phones.
   - Delete the app, reinstall, Restore purchases.
   - More → Privacy & Account → Delete Account works and signs out.
   - iPad: layout holds in both orientations.
4. Take one plain screenshot of the purchase screen for the in-app purchase review.

---

## 4. Listing

| Field | Text |
|---|---|
| Name | Anchored Together (17 of 30) |
| Subtitle | Weekly check-in for marriage (28 of 30) |
| Promotional text | Stay close on purpose. One honest check-in a week: answer alone, then open your answers together. Plus a shared prayer list, a calendar for your dates and private notes. (169 of 170) |
| Keywords | christian,couples,husband,wife,devotional,prayer,date night,anniversary,journal,bible,love,spouse (97 of 100) |
| Categories | Lifestyle / Reference (same as Armed & Anchored) |
| Price | Free download; one in-app purchase, Lifetime Access $49.99 |
| URLs | Marketing eloraradiance.com/anchored-together.html · Support /support.html · Privacy /privacy.html · Terms /terms.html |
| Copyright | 2026 Elora Radiance Co. LLC |

- **Description:** to be written from the website page, selling the outcome (staying close, saying the hard thing
  kindly, praying for each other), with no prices in it.
- **Screenshots:** iPhone 6.9" (1320 × 2868) and iPad 13" (2064 × 2752). Six screens: the week with its verse, the
  sealed moment, both answers opened, the prayer list, the calendar, Contents. Sample couple James & Sarah.
  Just Us stays out of the screenshots. Captions sell the outcome, for example "Say the thing you have been meaning to say."
- **Age rating:** answer Apple's questions as they are. The honest answers include that people write their own
  content to each other and that a private section is meant for flirting between husband and wife. Expect a rating
  above the 4+ the other apps have. Apple's questionnaire sets the number; do not choose answers to get a lower one.
- **App Privacy:** Contact Info (email), User Content (check-in answers, prayer requests, notes, dates), Purchases
  (purchase history), Identifiers (user ID). All linked to the person, App Functionality only, no tracking.
  Whether to add "Sensitive Info" is the same judgment call as on the other apps, and the private section makes the
  case for ticking it stronger here.

---

## 5. Notes for Apple's reviewer

The app cannot be reviewed with one account, so give Apple **two demo accounts that are already paired**:
- Husband account and wife account, on the same couple, neither purchased (so Apple can test buying).
- State left ready: week 1 finished by both (answers open), so the reviewer sees the whole flow at once.
- Notes to include: what the app is; that answers stay sealed until both spouses finish; where the purchase is
  (opening week 2); that one purchase unlocks both accounts and a sandbox purchase does so for real; that
  notifications never contain what was written; that Just Us is private text between the two paired spouses, with no
  photos, no public content and no contact with anyone else; where Report a concern, Leave this couple and Delete
  Account are; that Scripture is the Berean Standard Bible (public domain).
- Demo passwords go into App Store Connect only, never into chat.

---

## 6. Submit

1. Attach the build to version 1.0. Add the in-app purchase to the version ("Add for Review") with its screenshot.
2. Pricing and Availability: confirm the **app** price is **$0.00**. (Anchored Steps and Armed & Anchored were first
   listed at $39.99 by mistake.)
3. Fill in App Privacy, the age rating, review notes and the two demo accounts. Submit.
4. After approval: App Store badge and "two doors" hero on the website page, homepage line, the FAQ and its search
   data, the Stripe checkout line ("opens on the web and in the iPhone and iPad app"), and the invitation message's
   App Store link.

---

## 7. What could draw a question from Apple

| Risk | Answer built in |
|---|---|
| "This is a website in a wrapper" | Apple push notifications, purchases through Apple, share sheet, sign-in kept on the device. The same shape passed for three Elora apps. |
| A reviewer cannot see the main feature alone | Two paired demo accounts with week 1 already opened. |
| Private writing between users | Only two paired people, text only, either can delete, Leave this couple, Report a concern, support contact. |
| Intimate content | The app's own prompts are warm and not explicit; honest age-rating answers; Just Us is left out of screenshots and marketing text in the store. |
| A purchase that covers a second account | Stated plainly in the review notes and on the purchase screen. |
| An account is required | It is needed to pair two people; Delete Account is in the app. |

---

## 8. Not in version 1.0

Android, a home-screen widget, Face ID lock for Just Us (possible once the app is native; a good 1.1 item), the
invitation link that opens the app, and All-Access sold inside the app.

**Deadline to keep in mind:** from April 2027 Apple needs uploads built with the iOS 27 tools; check what
Codemagic's "latest" is before then.
