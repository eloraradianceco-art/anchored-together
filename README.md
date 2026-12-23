# Anchored Together

A weekly check-in for Christian married couples. Elora Radiance Co.
Live at https://together.eloraradiance.com (Vercel project `anchored-together`, branch `main`).

- Two accounts make a couple (one starts, the other joins with a 6-character code or the invitation link).
- Each week: one Scripture (Berean Standard Bible), a short thought, six prompts answered alone. Answers are
  sealed until both spouses finish, then both open.
- A Contents page lists all 52 weeks by season; weeks open one at a time, in order.
- A shared calendar of important dates (anniversary, birthdays, date nights), with reminders to both spouses a week
  before yearly dates, the day before and that morning.
- Shared prayer list, thank-you notes and date ideas. The other spouse is notified that something was added,
  never what it says.
- Week 1 and the lists are free. All 52 weeks: $49.99 once per couple (Stripe), unlocked for both.

## Where things are
| | |
|---|---|
| `src/weeks.js` | The 52 weeks: theme, reference, thought, question, step. Original content. |
| `src/reflections.js` | The longer reflection for each week (paragraphs), shown under the thought. |
| `src/verses.generated.js` | Verse wording, built from the published BSB by `scripts/build-verses.cjs`. Never typed by hand. |
| `src/Together.jsx` | The signed-in app (week, lists, More). |
| `src/App.jsx` | Sign-in, checkout return, unlock page. |
| `src/api.js` | Calls the `at_*` database functions. |
| `supabase/anchored_together.sql` | Tables and functions on the shared Elora Radiance database (project `cvtukqamaqrhjtdvmslb`). Already applied. |
| `src/components/EntryScreens.jsx`, `AccountPrivacy.jsx`, `ScriptureCredits.jsx`, `src/reminders.js` | Same files as the other Elora Radiance apps. Keep them identical. |

Purchases are recorded by the shared Stripe webhook and notifications are delivered by the shared push relay, both in
the `anchored-steps` repo (`api/webhook.js`, `api/send-reminders.js`).

## Tests
`npm test` builds the app and runs `tests/app.cjs`: two spouses on two devices against a stand-in database that
follows the same rules as the SQL (sealed answers, week order, week 1 free, who is notified).
