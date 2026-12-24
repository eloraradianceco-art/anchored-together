// Makes the website's "look inside" pictures of the app with a made-up sample couple (not real people).
// Run: npm run build && node scripts/site-shots.cjs <out folder> [fonts node_modules folder]
let chromium; try { ({ chromium } = require('playwright')) } catch { ({ chromium } = require('/opt/npm-tools/node_modules/playwright')) }
const http = require('http'), fs = require('fs'), path = require('path')
const DIST = path.resolve(__dirname, '../dist'), OUT = process.argv[2], FONTS = process.argv[3] || '', PORT = 4872, REF = 'cvtukqamaqrhjtdvmslb'
if (!OUT) { console.error('Give an output folder.'); process.exit(1) }
fs.mkdirSync(OUT, { recursive: true })
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d }
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const yearsAgo = (d, y) => { const x = new Date(d); x.setFullYear(x.getFullYear() - y); return x }
const couple = { id: 'c1', code: 'K7M2QX', checkin_day: 0, created_at: day(-20).toISOString(), members: [{ name: 'James', role: 'husband', me: true }, { name: 'Sarah', role: 'wife', me: false }] }
const done = (n) => day(n).toISOString()
const week1 = { id: 'k1', week: 1, started_at: done(-9),
  mine: { submitted_at: done(-8), answers: { week: 'The budget. I have been doing it at midnight so you would not worry, and it has made me short with you.', thanks: 'You took the early shift with the kids on Thursday so I could sleep in. I noticed.', close: 'Saturday on the porch, after the house went quiet.', missed: 'I was on my phone at dinner Tuesday. I am sorry.', ahead: 'Big review at work on Wednesday. I need grace if I am quiet that night.', pray: 'That I would lead with patience and not pressure.' } },
  spouse: { submitted: true, submitted_at: done(-7), answers: { week: 'My mom\u2019s appointments. I keep saying I am fine and I am not. I would love for you to come with me on Friday.', thanks: 'You prayed for me before my presentation without me asking.', close: 'When you held my hand in church.', missed: 'I snapped at you about the dishes. That was not about the dishes.', ahead: 'Two late nights at the hospital. Can you handle bedtime?', pray: 'For peace about Mom, and energy for the week.' } } }
const week2open = { id: 'k2', week: 2, started_at: done(-1), mine: null, spouse: null }
const items = [
  { id: 'i1', kind: 'prayer', body: 'Peace and clear answers at Mom\u2019s appointment on Friday.', by_me: false, created_at: done(-2), done_at: null, done_note: null },
  { id: 'i2', kind: 'prayer', body: 'Wisdom for the job decision. Open the right door and close the wrong one.', by_me: true, created_at: done(-4), done_at: null, done_note: null },
  { id: 'i3', kind: 'prayer', body: 'That the house would close on time.', by_me: true, created_at: done(-30), done_at: done(-6), done_note: 'Closed two days early.' },
  { id: 'i4', kind: 'thanks', body: 'Thank you for filling up my car without saying a word.', by_me: false, created_at: done(-1), done_at: null, done_note: null },
]
const dates = [
  { id: 'd1', title: 'Our wedding anniversary', kind: 'anniversary', on_date: iso(yearsAgo(day(5), 7)), yearly: true, note: 'Dinner where we got engaged', by_me: true },
  { id: 'd2', title: 'Sarah\u2019s birthday', kind: 'birthday', on_date: iso(yearsAgo(day(23), 34)), yearly: true, note: null, by_me: true },
  { id: 'd3', title: 'Date night', kind: 'date', on_date: iso(day(9)), yearly: false, note: 'Sitter is booked', by_me: false },
]
const base = { user: { id: 'u1', email: 'james@example.com' }, paid: true, couple, items, dates }
let state = base
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2' }
const server = http.createServer((req, res) => {
  if (req.url.startsWith('/__api/')) { res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify(state)) }
  if (req.url.startsWith('/__font/')) { const f = path.join(FONTS, '@fontsource', req.url.slice(8)); res.setHeader('Content-Type', 'font/woff2'); res.setHeader('Access-Control-Allow-Origin', '*'); return fs.createReadStream(f).pipe(res) }
  let f = path.join(DIST, decodeURIComponent(req.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'index.html')
  res.setHeader('Content-Type', TYPES[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(res)
})
const face = (family, pkg, w, style) => `@font-face{font-family:'${family}';font-style:${style};font-weight:${w};src:url(http://localhost:${PORT}/__font/${pkg}/files/${pkg}-latin-${w}-${style}.woff2) format('woff2')}`
const CSS = [face('Cinzel', 'cinzel', 400, 'normal'), face('Cinzel', 'cinzel', 600, 'normal'), face('Cinzel', 'cinzel', 700, 'normal'),
  ...[400, 500, 600].map((w) => face('EB Garamond', 'eb-garamond', w, 'normal')), face('EB Garamond', 'eb-garamond', 400, 'italic'), face('EB Garamond', 'eb-garamond', 500, 'italic'),
  face('Cormorant Garamond', 'cormorant-garamond', 500, 'normal'), face('Cormorant Garamond', 'cormorant-garamond', 600, 'normal'), face('Cormorant Garamond', 'cormorant-garamond', 500, 'italic'), face('Cormorant Garamond', 'cormorant-garamond', 600, 'italic')].join('\n')
;(async () => {
  await new Promise((r) => server.listen(PORT, r))
  const b = await chromium.launch()
  const tok = { access_token: 'x.' + Buffer.from(JSON.stringify({ sub: 'u1', exp: 4102444800 })).toString('base64') + '.y', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'r', user: { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'james@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } }
  const ctx = await b.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  await ctx.route(/fonts\.googleapis\.com/, (r) => FONTS ? r.fulfill({ contentType: 'text/css', body: CSS }) : r.fulfill({ body: '' }))
  await ctx.route(/fonts\.gstatic\.com/, (r) => r.fulfill({ body: '' }))
  await ctx.route(`https://${REF}.supabase.co/**`, (route) => { const u = new URL(route.request().url()); return u.pathname.startsWith('/auth/v1/user') ? route.fulfill({ json: tok.user }) : u.pathname.startsWith('/auth/v1/token') ? route.fulfill({ json: tok }) : route.fulfill({ json: null }) })
  await ctx.addInitScript(([api, key, t]) => { window.__AT_TEST_API__ = api; window.__AT_TEST_USER__ = 'u1'; localStorage.setItem(key, JSON.stringify(t)) }, [`http://localhost:${PORT}/__api`, `sb-${REF}-auth-token`, tok])
  const p = await ctx.newPage()
  const open = async (s) => { state = s; await p.goto(`http://localhost:${PORT}/`); await p.waitForTimeout(900); await p.evaluate(() => document.fonts.ready) }
  const snap = (name) => p.screenshot({ path: path.join(OUT, name + '.png') })
  const tab = (name) => p.getByRole('navigation').getByRole('button', { name }).click()

  await open({ ...base, checkins: [week1, week2open] }); await snap('at-1-week')                       // this week: verse and reflection
  await open({ ...base, checkins: [week1] }); await p.locator('[data-answers="both"]').scrollIntoViewIfNeeded()
  await p.evaluate(() => window.scrollBy(0, -70)); await p.waitForTimeout(200); await snap('at-2-answers')   // both answers, opened together
  await tab('Prayer'); await p.waitForTimeout(300); await snap('at-3-prayer')
  await tab('Dates'); await p.waitForTimeout(300); await snap('at-4-calendar')
  await tab('Week'); await p.locator('[data-open-contents]').click(); await p.waitForTimeout(300); await snap('at-5-contents')
  await b.close(); server.close(); console.log('pictures written to', OUT)
})().catch((e) => { console.error(e); process.exit(1) })
