// Anchored Together, end to end in a browser with two spouses on two devices.
// The database is a stand-in that follows the same rules as supabase/anchored_together.sql (sealed answers,
// week order, week 1 free, who may change what, who gets notified). Run: npm test   (or: node tests/app.cjs [shots folder])
let chromium, devices; try { ({ chromium, devices } = require('playwright')) } catch { ({ chromium, devices } = require('/opt/npm-tools/node_modules/playwright')) }
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto')
const DIST = path.resolve(__dirname, '../dist'), OUT = process.argv[2] || '', PORT = 4871, REF = 'cvtukqamaqrhjtdvmslb'
if (OUT) fs.mkdirSync(OUT, { recursive: true })

// ── stand-in database ──
const db = { couples: [], members: [], checkins: [], answers: [], items: [], dates: [], paid: new Set(), notes: [] }
const id = () => crypto.randomUUID()
const fail = (m) => { const e = new Error(m); e.expected = true; throw e }
const memberOf = (u) => db.members.find((m) => m.user === u)
const spouseOf = (u) => { const me = memberOf(u); return me ? db.members.find((m) => m.couple === me.couple && m.user !== u) : null }
const called = (u) => 'Your ' + (memberOf(u)?.role || 'spouse')
const notify = (to, body) => { if (to) db.notes.push({ to: to.user, body }) }
const paid = (u) => db.paid.has(u) || (spouseOf(u) && db.paid.has(spouseOf(u).user))
function stateFor(u) {
  const me = memberOf(u), sp = spouseOf(u), c = me && db.couples.find((x) => x.id === me.couple)
  return {
    user: { id: u, email: u + '@example.com' }, paid: !!paid(u),
    couple: c ? { id: c.id, code: c.code, checkin_day: c.day, created_at: c.at, members: db.members.filter((m) => m.couple === c.id).map((m) => ({ name: m.name, role: m.role, me: m.user === u })) } : null,
    checkins: c ? db.checkins.filter((k) => k.couple === c.id).sort((a, b) => a.week - b.week).map((k) => {
      const mine = db.answers.find((a) => a.checkin === k.id && a.user === u), theirs = sp && db.answers.find((a) => a.checkin === k.id && a.user === sp.user)
      return { id: k.id, week: k.week, started_at: k.at, mine: mine ? { answers: mine.answers, submitted_at: mine.done } : null,
        spouse: theirs ? { submitted: !!theirs.done, submitted_at: theirs.done, answers: theirs.done && mine && mine.done ? theirs.answers : null } : null }
    }) : [],
    dates: c ? db.dates.filter((d) => d.couple === c.id).sort((a, b) => a.on.localeCompare(b.on)).map((d) => ({ id: d.id, title: d.title, kind: d.kind, on_date: d.on, yearly: d.yearly, note: d.note, by_me: d.by === u })) : [],
    items: c ? db.items.filter((i) => i.couple === c.id).sort((a, b) => b.at.localeCompare(a.at)).map((i) => ({ id: i.id, kind: i.kind, body: i.body, by_me: i.by === u, created_at: i.at, done_at: i.done, done_note: i.note })) : [],
  }
}
const now = () => new Date().toISOString()
const fns = {
  at_load: (u) => stateFor(u),
  at_create_couple: (u, a) => { if (!String(a.p_name || '').trim()) fail('name required'); if (!['husband', 'wife'].includes(a.p_role)) fail('choose husband or wife'); if (memberOf(u)) fail('already paired')
    const c = { id: id(), code: 'ABC234', day: 0, at: now() }; db.couples.push(c); db.members.push({ couple: c.id, user: u, name: a.p_name.trim(), role: a.p_role }); return stateFor(u) },
  at_join: (u, a) => { if (!String(a.p_name || '').trim()) fail('name required'); if (memberOf(u)) fail('already paired')
    const code = String(a.p_code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), c = db.couples.find((x) => x.code === code); if (!c) fail('code not found')
    const there = db.members.filter((m) => m.couple === c.id); if (there.length !== 1) fail('code already used')
    db.members.push({ couple: c.id, user: u, name: a.p_name.trim(), role: there[0].role === 'husband' ? 'wife' : 'husband' }); notify(there[0], called(u) + ' joined you in Anchored Together.'); return stateFor(u) },
  at_leave: (u) => { const me = memberOf(u); if (me) { db.answers = db.answers.filter((a) => a.user !== u); db.members = db.members.filter((m) => m.user !== u) } return stateFor(u) },
  at_set: (u, a) => { const me = memberOf(u); if (!me) fail('not paired'); if (a.p_name && a.p_name.trim()) me.name = a.p_name.trim(); if (a.p_checkin_day != null) db.couples.find((c) => c.id === me.couple).day = a.p_checkin_day; return stateFor(u) },
  at_start_week: (u) => { const me = memberOf(u); if (!me) fail('not paired')
    const last = db.checkins.filter((k) => k.couple === me.couple).sort((a, b) => b.week - a.week)[0]; let nxt = 1
    if (last) { const done = db.answers.filter((a) => a.checkin === last.id && a.done).length; if (done < 2 && Date.now() - new Date(last.at) < 6 * 864e5) fail('finish this week first'); nxt = last.week + 1 }
    if (nxt > 1 && !paid(u)) fail('locked')
    db.checkins.push({ id: id(), couple: me.couple, week: nxt, at: now() }); if (nxt > 1) notify(spouseOf(u), `Week ${nxt} is open. Take a few minutes for your check-in.`); return stateFor(u) },
  at_save_answers: (u, a) => { const me = memberOf(u), k = me && db.checkins.find((x) => x.id === a.p_checkin && x.couple === me.couple); if (!k) fail('not your check-in')
    let row = db.answers.find((x) => x.checkin === k.id && x.user === u); if (row && row.done) fail('already finished')
    if (!row) { row = { checkin: k.id, user: u }; db.answers.push(row) } row.answers = a.p_answers; row.done = a.p_submit ? now() : null
    if (a.p_submit) { const sp = spouseOf(u), spDone = sp && db.answers.find((x) => x.checkin === k.id && x.user === sp.user && x.done), who = called(u)
      notify(sp, spDone ? who + " finished this week's check-in. Both of your answers are open." : who + " finished this week's check-in. Finish yours to read " + (who === 'Your wife' ? 'hers' : 'his') + '.') }
    return stateFor(u) },
  at_add_item: (u, a) => { const me = memberOf(u); if (!me) fail('not paired'); if (!String(a.p_body || '').trim()) fail('empty')
    db.items.push({ id: id(), couple: me.couple, kind: a.p_kind, body: a.p_body.trim(), by: u, at: now(), done: null, note: null }); const who = called(u)
    notify(spouseOf(u), a.p_kind === 'prayer' ? 'New prayer request from ' + who.toLowerCase() + '.' : a.p_kind === 'thanks' ? who + ' left you a thank-you note.' : a.p_kind === 'intimate' ? who + ' left you a private note.' : who + ' added a date idea.'); return stateFor(u) },
  at_update_item: (u, a) => { const me = memberOf(u), it = me && db.items.find((i) => i.id === a.p_id && i.couple === me.couple); if (!it) fail('not found')
    if (a.p_body) { if (it.by !== u) fail('not yours'); it.body = a.p_body }
    if (a.p_done != null) { const was = it.done; it.done = a.p_done ? (it.done || now()) : null; it.note = a.p_done ? (String(a.p_done_note || it.note || '').trim() || null) : null
      if (a.p_done && !was && it.kind === 'prayer') notify(spouseOf(u), called(u) + ' marked a prayer as answered.') }
    return stateFor(u) },
  at_save_date: (u, a) => { const me = memberOf(u); if (!me) fail('not paired'); if (!String(a.p_title || '').trim()) fail('title required'); if (!/^\d{4}-\d{2}-\d{2}$/.test(a.p_on || '')) fail('date required')
    if (!a.p_id) { db.dates.push({ id: id(), couple: me.couple, title: a.p_title.trim(), kind: a.p_kind, on: a.p_on, yearly: !!a.p_yearly, note: String(a.p_note || '').trim() || null, by: u }); notify(spouseOf(u), called(u) + ' added an important date.') }
    else { const d = db.dates.find((x) => x.id === a.p_id && x.couple === me.couple); if (!d) fail('not found'); Object.assign(d, { title: a.p_title.trim(), kind: a.p_kind, on: a.p_on, yearly: !!a.p_yearly, note: String(a.p_note || '').trim() || null }) }
    return stateFor(u) },
  at_delete_date: (u, a) => { const me = memberOf(u), d = me && db.dates.find((x) => x.id === a.p_id && x.couple === me.couple); if (!d) fail('not found'); db.dates = db.dates.filter((x) => x !== d); return stateFor(u) },
  at_delete_item: (u, a) => { const me = memberOf(u), it = me && db.items.find((i) => i.id === a.p_id && i.couple === me.couple); if (!it || (it.by !== u && it.kind !== 'intimate')) fail('not yours'); db.items = db.items.filter((i) => i !== it); return stateFor(u) },
}

const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.json': 'application/json' }
const server = http.createServer((req, res) => {
  if (req.url.startsWith('/__api/')) {
    let body = ''; req.on('data', (d) => (body += d)); req.on('end', () => {
      const fn = fns[req.url.slice(7)], u = req.headers['x-user']
      res.setHeader('Content-Type', 'application/json')
      try { if (!fn || !u) fail('not signed in'); res.end(JSON.stringify(fn(u, body ? JSON.parse(body) : {}))) }
      catch (e) { res.statusCode = 400; res.end(JSON.stringify({ error: e.expected ? e.message : 'crash: ' + e.message })) }
    }); return
  }
  let f = path.join(DIST, decodeURIComponent(req.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'index.html')
  res.setHeader('Content-Type', TYPES[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(res)
})

let fails = 0; const check = (n, ok, extra = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (extra ? ' — ' + extra : '')); if (!ok) fails++ }
const errs = []
async function person(b, user, device, query = '') {
  const tokenFor = (u) => ({ access_token: 'x.' + Buffer.from(JSON.stringify({ sub: u, exp: 4102444800 })).toString('base64') + '.y', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'r',
    user: { id: u, aud: 'authenticated', role: 'authenticated', email: u + '@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } })
  const ctx = await b.newContext({ ...device })
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ body: '' }))
  await ctx.route(`https://${REF}.supabase.co/**`, (route) => {
    const u = new URL(route.request().url())
    if (!user) return route.fulfill({ status: 401, json: {} })
    if (u.pathname.startsWith('/auth/v1/user')) return route.fulfill({ json: tokenFor(user).user })
    if (u.pathname.startsWith('/auth/v1/token')) return route.fulfill({ json: tokenFor(user) })
    if (u.pathname.startsWith('/auth/v1/')) return route.fulfill({ status: 204, body: '' })
    return route.fulfill({ json: null })
  })
  await ctx.addInitScript(([api, u, key, tok]) => { window.__AT_TEST_API__ = api; window.__AT_TEST_USER__ = u; if (u && !sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem(key, JSON.stringify(tok)) } },
    [`http://localhost:${PORT}/__api`, user, `sb-${REF}-auth-token`, user ? tokenFor(user) : null])
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(user + ': ' + e.message)); p.on('dialog', (d) => d.accept())
  await p.goto(`http://localhost:${PORT}/${query}`); await p.waitForTimeout(900)
  return p
}
const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const shot = async (p, name) => { if (OUT) await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }) }
const text = (p) => p.locator('body').innerText()

;(async () => {
  await new Promise((r) => server.listen(PORT, r))
  const b = await chromium.launch()
  const phone = { ...devices['iPhone 14'], viewport: { width: 390, height: 844 } }

  // ── signed out ──
  const guest = await person(b, null, phone)
  let t = await text(guest)
  check('welcome: free start and one price button', /Start Week 1 Free/.test(t) && /Get Lifetime Access/.test(t) && /Sign in/.test(t))
  check('welcome: says the price is once, per couple', /\$49\.99 per couple/.test(t) && /No subscription/.test(t))
  await shot(guest, '01-welcome')
  await guest.locator('[data-see-prices]').click(); await guest.waitForTimeout(300)
  const href = await guest.locator('[data-offers] a').first().getAttribute('href')
  check('prices page: one paid choice, links to checkout', (await guest.locator('[data-offers] a').count()) === 1 && /^https:\/\/buy\.stripe\.com\//.test(href), href)
  check('prices page: one purchase covers both spouses', /unlocks your spouse too/.test(await text(guest)))
  check('welcome fits the phone', await fits(guest))
  await guest.getByText('← Back').click(); await guest.getByRole('button', { name: 'Start Week 1 Free' }).click(); await guest.waitForTimeout(300)
  check('free start opens create account', /Create a free account to start Week 1/.test(await text(guest)))
  await guest.context().close()

  // ── husband starts the couple ──
  const H = await person(b, 'hank', phone)
  check('new account: asked to start or join', (await H.locator('[data-setup]').count()) === 1)
  await H.getByPlaceholder('What your spouse calls you').fill('Hank')
  check('start is off until a role is chosen', await H.getByRole('button', { name: 'Start', exact: true }).isDisabled())
  await H.getByRole('button', { name: 'husband' }).click(); await H.getByRole('button', { name: 'Start', exact: true }).click(); await H.waitForTimeout(500)
  t = await text(H)
  check('invite card shows the code', /ABC234/.test(t) && /Send the invitation/.test(t))
  check('week 1 ready to begin, with its verse', /Two Are Better/.test(t) && /Two are better than one/.test(t) && /Berean Standard Bible/.test(t))
  await shot(H, '02-invite-and-week1')
  await H.getByRole('button', { name: 'Begin Week 1' }).click(); await H.waitForTimeout(500)
  check('week 1 has its thought and the longer reflection', (await H.locator('[data-reflection] p').count()) === 4 && /One of you will fall\. Not might\./.test(await text(H)))
  check('check-in form: six prompts', (await H.locator('[data-checkin-form] textarea').count()) === 6)
  check('finish is off until something is written', await H.getByRole('button', { name: 'Finish my check-in' }).isDisabled())
  const boxes = H.locator('[data-checkin-form] textarea')
  await boxes.nth(0).fill('HANK-SECRET carrying the budget alone'); await boxes.nth(1).fill('HANK-SECRET thank you for Tuesday'); await H.waitForTimeout(1500)
  check('draft is saved to the account while typing', /HANK-SECRET carrying/.test(JSON.stringify(db.answers)) && !db.answers[0].done && /Draft saved/.test(await text(H)))
  await H.reload(); await H.waitForTimeout(900)
  check('draft is still there after closing and reopening', (await H.locator('[data-checkin-form] textarea').nth(0).inputValue()).includes('HANK-SECRET carrying'))
  await shot(H, '03-checkin-form')
  await H.getByRole('button', { name: 'Finish my check-in' }).click(); await H.waitForTimeout(200)
  check('finishing warns that answers are sealed', /You answered 2 of 6/.test(await text(H)) && /sealed and can't be changed/.test(await text(H)))
  await H.getByRole('button', { name: 'Seal my answers' }).click(); await H.waitForTimeout(600)
  t = await text(H)
  check('husband: sealed and waiting', /Sealed\. Your answers open when your spouse joins/.test(t) && (await H.locator('[data-checkin-form]').count()) === 0)
  check('no next week yet', (await H.locator('[data-next-week]').count()) === 0)

  // ── wife joins from the invitation link ──
  const W = await person(b, 'wren', phone, '?join=abc234')
  check('invitation link: join tab with the code filled in', (await W.getByPlaceholder('6 letters and numbers').inputValue()) === 'ABC234')
  await W.getByPlaceholder('What your spouse calls you').fill('Wren'); await W.getByRole('button', { name: 'Join my spouse' }).click(); await W.waitForTimeout(600)
  t = await text(W)
  check('wife joined: sees both names and week 1', /Wren & Hank/i.test(t) && /Two Are Better/.test(t) && (await W.locator('[data-invite]').count()) === 0)
  check('wife is told he finished', /Hank has finished\. Finish yours to open both/.test(t))
  check('SEALED: his answers are nowhere on her screen', !/HANK-SECRET/.test(t) && !/HANK-SECRET/.test(await W.content()))
  check('SEALED: the server did not send them either', !JSON.stringify(fns.at_load('wren')).includes('HANK-SECRET'))
  const wb = W.locator('[data-checkin-form] textarea')
  for (let i = 0; i < 6; i++) await wb.nth(i).fill('WREN-ANSWER ' + (i + 1))
  await W.getByRole('button', { name: 'Finish my check-in' }).click(); await W.getByRole('button', { name: 'Seal my answers' }).click(); await W.waitForTimeout(600)
  t = await text(W)
  check('both finished: she reads his and hers', /HANK-SECRET carrying the budget alone/.test(t) && /WREN-ANSWER 1/.test(t) && (await W.locator('[data-answers="both"]').count()) === 1)
  check('a prompt he skipped shows as left blank', /Left blank/.test(t))
  check('after opening: a question to talk through out loud', /talk, don.t type/i.test(t) && /who did people in your family go to when they needed help/.test(t))
  check('the step to take together appears', /This week, together/i.test(t) && /Pick one thing on each of your lists/.test(t))
  await shot(W, '04-both-answers')
  check('answers page fits the phone', await fits(W))

  // ── week 2 is paid ──
  await H.reload(); await H.waitForTimeout(900)
  check('husband now reads hers', /WREN-ANSWER 3/.test(await text(H)))
  check('next week asks to unlock', /Unlock Week 2 and the rest of the year/.test(await text(H)) && /One purchase unlocks both of you/.test(await text(H)))
  await H.locator('[data-next-week]').click(); await H.waitForTimeout(400)
  const buy = await H.locator('[data-offers] a').first().getAttribute('href')
  check('unlock page carries his account to checkout', /client_reference_id=hank/.test(buy) && /prefilled_email=hank%40example\.com/.test(buy), buy)
  check('unlock page has Check Again and a way back', /I've Paid · Check Again/.test(await text(H)) && /Back to your week/.test(await text(H)))
  await shot(H, '05-unlock')
  await H.getByText('← Back to your week').click(); await H.waitForTimeout(300)
  await H.locator('[data-open-contents]').click(); await H.waitForTimeout(300)
  check('contents before paying: later weeks locked, with one unlock button', /Locked/.test(await H.locator('[data-week-row="2"]').innerText()) && /Locked/.test(await H.locator('[data-week-row="52"]').innerText()) && (await H.getByRole('button', { name: 'Unlock all 52 weeks' }).count()) === 1)
  await H.getByText('← Back to this week').click(); await H.waitForTimeout(200)
  check('the stand-in refuses week 2 unpaid', (() => { try { fns.at_start_week('hank'); return false } catch (e) { return e.message === 'locked' } })())
  db.paid.add('wren')   // her purchase
  await H.reload(); await H.waitForTimeout(900)
  check('her purchase unlocks him', /Open Week 2: One Flesh/.test(await text(H)))
  await H.locator('[data-next-week]').click(); await H.waitForTimeout(600)
  t = await text(H)
  check('week 2 opens with its own verse and question', /Week 2 of 52/i.test(t) && /One Flesh/.test(t) && /they will become one flesh/.test(t) && /What still gets my first loyalty/.test(t) && /Leaving is rarely about geography/.test(t))
  check('week 2 asks the five a new way', /A way you put us first this week/.test(t) && /Where I let something or someone else come before you/.test(t) && !/One thing I am thankful for about you this week/.test(t) && (await H.locator('[data-checkin-form] textarea').count()) === 6)
  check('the talk-it-through question stays hidden until both have finished', (await H.locator('[data-deeper]').count()) === 0)
  // ── contents ──
  await H.locator('[data-open-contents]').click(); await H.waitForTimeout(300)
  t = await text(H)
  check('contents: all 52 weeks in four seasons', (await H.locator('[data-week-row]').count()) === 52 && (await H.locator('[data-season]').count()) === 4 && /He Who Began/.test(t) && /1 of 52 opened together/.test(t))
  check('contents: shows where the couple is', /Opened together/.test(await H.locator('[data-week-row="1"]').innerText()) && /Yours to finish/.test(await H.locator('[data-week-row="2"]').innerText()) && /Next/.test(await H.locator('[data-week-row="3"]').innerText()))
  check('contents: a week not started yet cannot be opened', (await H.locator('[data-week-row="3"] button').count()) === 0)
  check('contents fits the phone', await fits(H))
  await shot(H, '05b-contents')
  await H.locator('[data-week-row="1"] button').click(); await H.waitForTimeout(400)
  check('past week opens from contents', /WREN-ANSWER 2/.test(await text(H)) && /Back to this week/.test(await text(H)))

  // ── shared lists ──
  const tab = (p, name) => p.getByRole('navigation').getByRole('button', { name }).click()
  await tab(H, 'Prayer'); await H.getByPlaceholder('Add a prayer request').fill('PRAYER-TEXT for the job interview'); await H.getByRole('button', { name: 'Add request' }).click(); await H.waitForTimeout(500)
  check('prayer request added and the box cleared', /PRAYER-TEXT/.test(await text(H)) && (await H.getByPlaceholder('Add a prayer request').inputValue()) === '')
  await W.reload(); await W.waitForTimeout(900); await tab(W, 'Prayer'); await W.waitForTimeout(300)
  check('wife sees his request, marked as his', /PRAYER-TEXT/.test(await text(W)) && /Hank ·/.test(await text(W)))
  check('wife cannot delete what he wrote', (await W.locator('[data-item="prayer"]').getByRole('button', { name: 'Delete this entry' }).count()) === 0)
  await W.getByRole('button', { name: 'Mark answered' }).first().click(); await W.getByPlaceholder('How did God answer? (optional)').fill('He got the job'); await W.getByRole('button', { name: 'Mark answered' }).last().click(); await W.waitForTimeout(500)
  await W.locator('[data-done] summary').click()
  check('answered prayer moves to Answered with the note', /Answered prayers/.test(await text(W)) && /He got the job/.test(await text(W)))
  await shot(W, '06-prayer')
  await tab(W, 'Notes'); await W.getByPlaceholder('Thank your spouse for something').fill('THANKS-TEXT for making coffee'); await W.getByRole('button', { name: 'Leave note' }).click(); await W.waitForTimeout(400)
  // ── Just Us: private notes ──
  await W.getByRole('tab', { name: 'Just Us' }).click(); await W.waitForTimeout(200)
  check('Just Us starts covered', (await W.locator('[data-just-us-cover]').count()) === 1 && (await W.locator('[data-list="intimate"]').count()) === 0)
  await W.getByRole('button', { name: 'Open', exact: true }).click(); await W.waitForTimeout(200)
  await W.getByRole('button', { name: 'Ask a question' }).click()
  check('a question to ask fills the box', /\?$/.test(await W.getByPlaceholder('Write something for your spouse only').inputValue()))
  await W.getByPlaceholder('Write something for your spouse only').fill('JUSTUS-TEXT from her'); await W.getByRole('button', { name: 'Send' }).click(); await W.waitForTimeout(400)
  check('private note saved as its own kind', db.items.some((i) => i.kind === 'intimate' && i.body === 'JUSTUS-TEXT from her'))
  await shot(W, '06a-just-us')
  await W.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
  await W.waitForTimeout(200)
  check('it covers itself when the app leaves the screen', (await W.locator('[data-just-us-cover]').count()) === 1 && !/JUSTUS-TEXT/.test(await text(W)))
  await W.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }) })
  await H.reload(); await H.waitForTimeout(900); await tab(H, 'Notes'); await H.waitForTimeout(300)
  check('his Notes tab shows thank-you notes, not the private one', /THANKS-TEXT/.test(await text(H)) && !/JUSTUS-TEXT/.test(await text(H)))
  await H.getByRole('tab', { name: 'Just Us' }).click(); await H.getByRole('button', { name: 'Open', exact: true }).click(); await H.waitForTimeout(300)
  check('he reads her private note once he opens it', /JUSTUS-TEXT from her/.test(await text(H)))
  await H.getByRole('button', { name: 'Delete this entry' }).click(); await H.getByRole('button', { name: 'Delete', exact: true }).click(); await H.waitForTimeout(400)
  check('either spouse can delete a private note', !db.items.some((i) => i.kind === 'intimate'))
  await tab(H, 'Week'); await H.waitForTimeout(200)

  // ── calendar of important dates ──
  await tab(W, 'Dates'); await W.waitForTimeout(300)
  check('Dates tab opens on the calendar, with date ideas beside it', (await W.locator('[data-calendar]').count()) === 1 && /Start with your anniversary/.test(await text(W)) && (await W.getByRole('tab', { name: 'Date ideas' }).count()) === 1)
  const day = (offset) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  const addDate = async (p, kind, title, on, yearly) => {
    await p.locator('[data-add-date]').click(); await p.getByRole('button', { name: kind, exact: true }).click()
    await p.getByLabel('What is it?').fill(title); await p.getByLabel('Date', { exact: true }).fill(on)
    const box = p.getByRole('checkbox', { name: 'Repeats every year' }); if ((await box.isChecked()) !== yearly) await box.click()
    await p.getByRole('button', { name: 'Add to our calendar' }).click(); await p.waitForTimeout(400)
  }
  const threeYearsAgoIn3Days = (() => { const d = new Date(); d.setDate(d.getDate() + 3); return `${d.getFullYear() - 3}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
  await addDate(W, 'Anniversary', 'ANNIV our wedding', threeYearsAgoIn3Days, true)
  await addDate(W, 'Date night', 'DATENIGHT dinner out', day(40), false)
  await addDate(W, 'Other', 'OLDTRIP last month', day(-30), false)
  t = await text(W)
  check('yearly anniversary shows its next date and counts the years', /ANNIV our wedding/.test(t) && /In 3 days/.test(t) && /3rd anniversary/.test(t))
  check('dates are listed soonest first', t.indexOf('ANNIV') < t.indexOf('DATENIGHT') && /In 6 weeks/.test(t))
  check('a one-time date that has passed moves to Past dates', (await W.locator('[data-past-dates]').count()) === 1 && (await W.locator('section [data-date-row]').count()) === 2)
  await shot(W, '06b-calendar')
  check('calendar fits the phone', await fits(W))
  await H.reload(); await H.waitForTimeout(900)
  check('husband sees the anniversary on his Week tab as coming up', /ANNIV our wedding/.test(await H.locator('[data-coming-up]').innerText()) && /In 3 days/i.test(await H.locator('[data-coming-up]').innerText()))
  await H.locator('[data-coming-up]').click(); await H.waitForTimeout(300)
  await H.locator('[data-date-row]').filter({ hasText: 'DATENIGHT' }).getByRole('button', { name: 'Edit' }).click()
  await H.getByLabel('What is it?').fill('DATENIGHT changed by him'); await H.getByRole('button', { name: 'Save changes' }).click(); await H.waitForTimeout(400)
  check('either spouse can change a date', db.dates.some((d) => d.title === 'DATENIGHT changed by him' && d.by === 'wren'))
  await H.locator('[data-date-row]').filter({ hasText: 'DATENIGHT' }).getByRole('button', { name: /Remove DATENIGHT/ }).click()
  await H.locator('[data-date-row]').filter({ hasText: 'DATENIGHT' }).getByRole('button', { name: 'Remove', exact: true }).click(); await H.waitForTimeout(400)
  check('either spouse can remove a date', !db.dates.some((d) => /DATENIGHT/.test(d.title)) && db.dates.length === 2)
  await W.getByRole('tab', { name: 'Date ideas' }).click(); await W.waitForTimeout(200)
  await W.getByRole('button', { name: 'Suggest one' }).click()
  check('date suggestion fills the box', (await W.getByPlaceholder('Add a date idea').inputValue()).length > 10)
  await W.getByRole('button', { name: 'Add idea' }).click(); await W.waitForTimeout(400)
  await W.getByRole('button', { name: 'Delete this entry' }).click(); await W.getByRole('button', { name: 'Delete', exact: true }).click(); await W.waitForTimeout(400)
  check('she can delete her own entry', db.items.filter((i) => i.kind === 'date').length === 0)

  // ── notifications: the right person, never the words ──
  const toH = db.notes.filter((n) => n.to === 'hank').map((n) => n.body), toW = db.notes.filter((n) => n.to === 'wren').map((n) => n.body)
  check('he was told she joined, finished, answered a prayer, left a note, added a date idea and an important date', ['Your wife joined you in Anchored Together.', "Your wife finished this week's check-in. Both of your answers are open.", 'Your wife marked a prayer as answered.', 'Your wife left you a thank-you note.', 'Your wife left you a private note.', 'Your wife added a date idea.', 'Your wife added an important date.'].every((m) => toH.includes(m)), JSON.stringify(toH))
  check('she was told about week 2 and his prayer request', toW.includes('Week 2 is open. Take a few minutes for your check-in.') && toW.includes('New prayer request from your husband.'), JSON.stringify(toW))
  check('nobody is notified about their own action', !toH.some((m) => /husband/.test(m)) && !toW.some((m) => /wife/.test(m)))
  check('no notification contains what was written', !db.notes.some((n) => /SECRET|ANSWER|PRAYER-TEXT|THANKS-TEXT|job|ANNIV|DATENIGHT|OLDTRIP|JUSTUS/.test(n.body)))

  // ── More ──
  await tab(W, 'More'); await W.waitForTimeout(400)
  t = await text(W)
  check('More: couple, notifications, access, credits, account', /Wren & Hank/.test(t) && /Notify me on this device/.test(t) && /All 52 weeks are unlocked for both of you/.test(t) && /Bible translations used/.test(t) && /Delete/i.test(t), t.slice(0, 600))
  check('notifications promise not to show what was written', /Never what they wrote/.test(t))
  await W.getByLabel('Check-in day').selectOption('3'); await W.waitForTimeout(400)
  check('check-in day saved for the couple', db.couples[0].day === 3 && /Wednesday reminder at/.test(await text(W)))
  await shot(W, '07-more')
  check('More fits the phone', await fits(W))

  // ── iPad ──
  const P = await person(b, 'hank', { ...devices['iPad Pro 11'] })
  check('iPad: week view fits and is centred', (await fits(P)) && /Week 2 of 52/i.test(await text(P)))
  await shot(P, '08-ipad-week')
  await P.context().close()

  check('no page errors', errs.length === 0, errs.join(' | '))
  await b.close(); server.close()
  console.log(fails ? `\n${fails} FAILED` : '\nAll passed'); process.exit(fails ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
