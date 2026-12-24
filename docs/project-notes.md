# Anchored Together (built 2026-12-23; live the same day)

A weekly check-in for Christian married couples. Anthony's idea came from a printed marriage journal; **the app
copies nothing from it** (original prompts, structure and name; Scripture is the BSB).
Decisions (Anthony, 2026-12-23): name **Anchored Together**; **$49.99 once per couple; week 1 free**; a deeper
reflection for each week; a **Contents** page; **weeks stay one at a time** (he likes that); a **calendar of important
dates**; a **page on eloraradiance.com**; an **intimate section** ("naughty messages, bedroom talk"), built as **Just Us**; **prompts must not go stale: "the goal is to foster growth the entire year"**.

## Status
- **App live at https://together.eloraradiance.com** (Vercel project `anchored-together`, created by Anthony; domain
  added 2026-12-23; `anchored-together.vercel.app` stays attached).
- **Website page live at https://eloraradiance.com/anchored-together.html** (short links `/anchored-together`,
  `/together`, `/marriage`). See "Website" below.
- **Code:** repo `eloraradianceco-art/anchored-together` (private), branch `main`. Pushes to `main` deploy.
- **Database:** shared project `cvtukqamaqrhjtdvmslb` (migrations `anchored_together_tables`, `anchored_together_dates`).
- **Stripe (live):** product `prod_VrbQO9Y3UJjr91`, price `price_1UpsDUBr8nMXOo8tfuPdSZF3` ($49.99),
  payment link `plink_1UpsDYBr8nMXOo8tcILeqpB7` (buy.stripe.com/eVq5kC3Va2Tk7CDdE757W0j, metadata `app=at`,
  returns to `together.eloraradiance.com/?session_id=…`). Tax off, like the other one-time links.
- **Webhook + push relay:** updated in `anchored-steps` main `66b4234` (deployed).
- **Owner access:** Anthony's account is on `comp_access` with `at` (2026-12-23), so all 52 weeks are open for him and,
  once she joins his couple, for his wife. She signs in with her existing Elora account; no new account needed.
- **Still for Anthony:** Supabase → Authentication → URL Configuration → add `https://together.eloraradiance.com` to
  the redirect URLs (password reset). Not confirmed done.
- The Vercel connection can read these projects but can't create projects or add domains.

## How it works
- Two accounts make a couple: one starts (name + husband/wife) and gets a 6-character code; the other joins with the
  code or the invitation link (`/?join=CODE`, remembered through sign-up). The joiner gets the other role. The invite
  card disappears once the spouse joins; the code then stops working.
- 52 weeks in four seasons (Foundation, Friendship, Pressure, Legacy). Each week: theme, one Scripture, a short
  thought, a three-paragraph reflection (about 130 words), one question, then five touchpoints (thank you, close,
  missed, ahead, pray), and one step together.
- **Prompts change every week** (`src/prompts.js`): the five touchpoints and their saved keys stay, but thank you,
  close and missed are worded for each week's theme (156 unique prompts) and ahead and pray change with the season.
  Week 1 keeps the original wording. After both answers open, a **"Go deeper · talk, don't type"** question appears
  (52, one per week; often about family of origin, fear, faith), for conversation, not writing.
- **Contents** (button on the Week tab): all 52 weeks by season with theme, reference and status (opened together,
  waiting, yours to finish, next, locked). A started week opens from it; later weeks show title and reference only.
- **Sealed answers:** each spouse answers alone; the database returns a spouse's answers only when both have
  finished. Finished answers can't be changed. Drafts save to the device at once and to the account after a pause.
- The next week opens when both finished, or six days after the week was opened. Weeks go in order.
- **Dates tab** has two parts: **Calendar** (important dates) and **Date ideas**.
  - Calendar: either spouse adds, changes or removes a date. Kinds: anniversary, birthday, date night, other. One time
    or every year. Yearly anniversaries and birthdays count the years when the first year is entered ("3rd
    anniversary", "Turns 40"). Past one-time dates fold under "Past dates". Dates within 7 days show on the Week tab.
- Shared lists: prayer (mark answered, with a note), thank-you notes, date ideas (mark done; "Suggest one").
  Only the writer can edit or delete a list entry.
- **Notes tab** has two parts: **Thank-you** and **Just Us** (private notes between husband and wife, kind `intimate`).
  Just Us is words only (no photos), stays covered until tapped and covers itself when the app leaves the screen (a
  cover, not a lock). "Ask a question" offers 16 conversation starters, written warm and plain, not explicit; what
  the couple writes is their own. Either spouse can delete any private note. All private notes are removed if either
  spouse leaves the couple or deletes their account. Notification: "Your wife left you a private note."
- **Free:** week 1, the lists, Just Us and the calendar. **Paid:** weeks 2–52. Either spouse's purchase unlocks both.
  All-Access members and `comp_access` rows with `at` in `apps` are also unlocked.

## Content files
- `src/weeks.js`: theme, reference, thought, question, step.
- `src/prompts.js`: each week's wording of the five touchpoints and its talk-it-through question.
- `src/reflections.js`: the longer reflection per week, as paragraphs. Scripture is described or referenced there,
  **never quoted from a licensed translation**.
- `src/verses.generated.js`: verse wording, built from the published BSB USFM files
  (github.com/usfm-bible/examples.bsb) by `scripts/build-verses.cjs`. A partial verse needs a letter on the reference
  and `only` (the exact words kept); the build refuses words not in the published verse.

## Notifications
- Web push through the existing service (`push_subscriptions`, app `at`; relay `steps.eloraradiance.com/api/send-reminders`,
  kind `notify`). One switch per device in More → Notifications.
- The other spouse is told when: spouse joins; finishes a check-in; opens the next week; adds a prayer request,
  thank-you note, date idea or important date; marks a prayer answered. **These never include what was written.**
- **Date reminders** go to both spouses and do name the date (their own shared calendar): "One week until …" (yearly
  dates), "Tomorrow: …", "Today: …", at 8 am each device's own time. pg_cron job `at-date-reminders` runs
  `at_run_date_reminders()` at minute 5 of every hour.
- Weekly reminder on the couple's check-in day (More → check-in day, default Sunday) at each device's time
  (default 7:00 pm). `claim_due_push_reminders` skips `at` devices on other days.
- iPhone on the website: only after Add to Home Screen.
- There is no in-app banner when the spouse joins (names appear, invite card goes); offered, not built.

## Database (`at_` prefix; SQL in the repo at `supabase/anchored_together.sql`)
- Tables `at_couples`, `at_members` (one couple per account), `at_checkins`, `at_answers`, `at_items`, `at_dates`.
  RLS on with **no policies** and no browser grants: all access is through `at_*` functions that check the caller.
- App functions: `at_load`, `at_create_couple`, `at_join`, `at_leave`, `at_set`, `at_start_week`, `at_save_answers`,
  `at_add_item`, `at_update_item`, `at_delete_item`, `at_save_date`, `at_delete_date`. Each returns the whole state
  the caller may see.
- `purchases.app` and `push_subscriptions.app` accept `at`; `save_push_subscription` accepts `at`.
- Account deletion cascades: the person's answers and membership go; shared list entries and dates stay for the
  spouse; a couple with nobody left is removed.

## Website (eloraradiance repo `83eb08a`, 2026-12-23)
- `anchored-together.html`: hero ("Start Week 1 free", one door: open in the browser), five app pictures, how a week
  works, the five prompts, the four seasons, between check-ins, price card ($49.99 once per couple), 13 FAQs with FAQ
  search data, SoftwareApplication search data. Accent colour is wine, matching the app (the page is the Armed & Anchored layout recoloured).
- The pictures (`assets/screens/at-1-week` … `at-5-contents.webp`) are real app screens with a **made-up sample couple
  (James & Sarah)**; the page says so. Re-make them with `node scripts/site-shots.cjs <out> <fonts folder>` in the app repo.
- Homepage: app card (after Armed & Anchored), top-menu button "Together" (11 buttons; menu button now below 1440px),
  phone menu, footer links (app and "Christian Marriage").
- Every other product page: menu link and an "Also from Elora Radiance" card.
- Privacy and Terms (effective Dec 23, 2026) and Support: Anchored Together named; what a couple shares with each
  other, notifications, per-couple purchase, pairing help and account deletion described. Scripture credits table.
  Sitemap (page + images) and short links.
- Just Us has a feature card on the page and is named in Privacy (added the same evening).
- **Not on the page:** the giving line, and any All-Access claim (both undecided). The All-Access and Library pages'
  own wording was not changed.
- **Done 2026-12-24 (websites of the apps):** the "More from Elora Radiance" lists in Year 1, Year 2, Armed & Anchored,
  Red Letters and the planner name Anchored Together, and the shared delete-account wording names it. **The App Store
  builds still carry the old delete-account wording until their next build** (`capacitor` branches not touched).
  Together's own list now also names The Red Letters and The Living Planner.

## Tested
- Database, as real users in rolled-back transactions: 31 checks on the core (sealed answers, strangers refused,
  third person can't join, week 2 locked unpaid, spouse's purchase unlocks both, tables and internal functions not
  callable), 12 on dates (stranger refused, either spouse edits, next-occurrence maths incl. Feb 29) and 7 on private
  notes (stranger can't read or delete, either spouse deletes, removed when a spouse leaves).
- Browser (`npm test`), two spouses on two devices with a stand-in database: 73 checks, all passing.
- Website: new page and homepage render with no errors, no broken images and no sideways scroll at phone and
  desktop widths; homepage menu fits one row at 1440px with the real fonts; live page answers.
- Live: Anthony opened the app on iPad and iPhone and started Week 1.
- **Not tested:** a second person joining on the live site, a real push arriving on a phone, a date reminder firing
  at 8 am, a real $49.99 checkout.
- The reflections have not been read through by Anthony yet.

## Open decisions
- **Giving line:** not shown. The 10% commitment names specific apps; Anthony decides whether it covers this one.
- **All-Access:** the app unlocks for All-Access members (assumed from "every paid app"); not confirmed, not advertised.
- Free lists and calendar stay free after week 1 (Anthony may want them locked).
- Just Us has no passcode; a PIN or Face ID lock is possible later (Face ID needs the App Store version).
- Read-ahead preview of future weeks: discussed, not built (try the pacing first).
- App Store version: not started (would need in-app purchase and Apple push).

## Look (2026-12-23)

Anthony asked for a premium feel. The app now looks like a bound book: a midnight navy band with gold across the
top of every screen (on the Week tab it holds the names, the week title, the verse and a gold line showing how far
through the year), vellum pages below, a navy tab bar with gold for the active tab.

- Colours: navy `#16202E` / `#141D29`, gold foil `#D3B67C` on navy and `#8A6A2F` on light, vellum `#F3F1EC`,
  cards `#FFFEFB`, wine `#7C2D3A` for attention and delete. The old clay is gone.
- Type: Cormorant Garamond for titles, prompts and Scripture; EB Garamond for reading and writing; the device's
  own sans for buttons, tabs and small labels. No tracked capitals in the signed-in app.
- Answers are written in a framed ivory box with a gold edge while writing (ruled lines were tried and Anthony
  asked for the box back, 2026-12-24). A sealed check-in shows a round seal with the two rings.
- Welcome, sign-in, unlock, loading and reset-password screens are navy and gold. The shared `EntryScreens.jsx`
  is unchanged; only its colours in `src/entryBrand.js` changed.
- Status bar is `black-translucent`, so every screen must start with a dark top (the `Band` component).
- Website pictures were re-made with `scripts/site-shots.cjs` (needs `@fontsource/cormorant-garamond` in the fonts folder).
- **Linen (same evening, Anthony's request):** the vellum pages and the navy cover and tab bar carry a fine woven
  linen texture; cards stay smooth. The texture is two CSS variables in `index.html` (`--linen`, `--linen-dark`)
  written by `python3 scripts/linen.py`; strength is set by the numbers in that script.

## 2026-12-24
- App Store outline written: `claude/anchored-together-app-store.md` (repo `docs/app-store-outline.md`). Nothing built.
- Year-end special proposed, not switched on: `claude/year-end-special.md`.
- Audit of apps and website: `claude/consistency-audit-2026-12-24.md`.
