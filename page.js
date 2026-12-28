// Al-Bayan's entries and the money, on a phone, for a login that may only look. Nothing here is secret: the figures come after signing in, and the database decides who gets them (cloud/web-viewer.sql).
const LOCAL = location.hostname == '127.0.0.1', API = LOCAL ? location.origin : 'https://riynpffbrkujdfvsnayl.supabase.co', KEY = 'sb_publishable_AKn4yitqKzwQf1LiQnGkKw_VUWFdU0u';
const $ = s => document.querySelector(s), store = { get: k => localStorage.getItem('np_' + k), set: (k, v) => v == null ? localStorage.removeItem('np_' + k) : localStorage.setItem('np_' + k, v) };
const fmt = n => Number(n || 0).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), num = (v, c = '') => `<bdi dir="ltr" class="${c}">${v < 0 ? '−' : ''}${fmt(Math.abs(v))}</bdi>`, sign = v => `<bdi dir="ltr" class="${v < 0 ? 'neg' : 'pos'}">${v < 0 ? '−' : '+'}${fmt(Math.abs(v))}</bdi>`;
const pill = (t, c = '') => `<span class="tag ${c}">${T(t)}</span>`, today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10) }, plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const FK = { sale: 'Sales', purchase: 'Purchases', cash: 'Cash', journal: 'Journal', cheque: 'Cheques', production: 'Production', sale_return: 'Sales returns', purchase_return: 'Purchase returns', stock_count: 'Stock count', transfer: 'Transfer', order: 'Orders', production_order: 'Production orders', account: 'New accounts', item: 'New items', opening: 'Opening entry', other: 'Other' };
const SUM = { customer_in: 'From customers (money, or bills they paid for the factory)', income: 'Other income', partner_in: 'Put in by partners', advance_in: 'Advances paid back', supplier_out: 'Paid to suppliers', expense: 'Expenses', wages: 'Wages', advance_out: 'Worker advances', partner_out: 'Personal withdrawals', customer_out: 'Added to what customers owe', supplier_in: 'Added to what we owe suppliers', other_out: 'Other accounts, in', other_in: 'Other accounts, out', sale: 'Sales invoices', purchase: 'Purchase invoices', sale_return: 'Sales returns', purchase_return: 'Purchase returns' };
const CHECK = { no_price: 'Invoice without prices', returned: 'Returned payment', deleted: 'Deleted entry' };

// ---- signing in and reading ----
let token = null, until = 0, sayT;
function say(m) { $('#say').textContent = m ? T(m) : ''; clearTimeout(sayT); if (m) sayT = setTimeout(() => say(), 7000) }
class Out extends Error { }
async function http(path, body, auth) {
  let r; try { r = await fetch(API + path, { method: body ? 'POST' : 'GET', cache: 'no-store', headers: { apikey: KEY, 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {}) }, body: body && JSON.stringify(body) }) } catch { throw Error('No internet connection') }
  if (r.ok) return r.status == 204 ? null : r.json().catch(() => null);
  if (r.status >= 500 || r.status == 429) throw Error('The cloud is not answering');
  const d = await r.json().catch(() => ({})); throw Object.assign(new Out(d.message || d.msg || d.error_description || 'Sign in again'), { status: r.status });
}
function signed(d) { token = d.access_token; until = Date.now() + (d.expires_in - 60) * 1000; store.set('refresh', d.refresh_token) }
// Each saved login can be used once, so two open tabs must take turns
const alone = f => navigator.locks ? navigator.locks.request('np_login', f) : f();
const fresh = () => alone(async () => { if (token && Date.now() < until) return; const t = store.get('refresh'); if (!t) throw new Out('Sign in first'); try { signed(await http('/auth/v1/token?grant_type=refresh_token', { refresh_token: t })) } catch (e) { throw e instanceof Out ? new Out('Sign in again') : e } });
async function call(path, body) { await fresh(); return http('/rest/v1/' + path, body, token) }
async function all(q) { const out = []; for (; ;) { const p = await call(`${q}&limit=1000&offset=${out.length}`); out.push(...p); if (p.length < 1000) return out } }
async function login(email, password) {
  let d; try { d = await http('/auth/v1/token?grant_type=password', { email, password }) } catch (e) { throw e instanceof Out ? Error('Wrong email or password') : e }
  const me = (await http(`/rest/v1/profiles?select=role,active&user_id=eq.${d.user.id}`, null, d.access_token))[0];
  if (!me?.active || !['viewer', 'owner'].includes(me.role)) { http('/auth/v1/logout?scope=local', {}, d.access_token).catch(() => { }); throw Error('This login has no access yet. Ask the owner.') }
  signed(d);
}
function leave() { if (token) http('/auth/v1/logout?scope=local', {}, token).catch(() => { }); token = null; store.set('refresh', null); A = D = null; rows = []; signIn() }

// ---- the page ----
let A = null, D = null, day = null, kind = '', word = '', rows = [], more = false, busy = false;
const COLS = 'database,kind,ref,entered_at,date,title,total,lines,from_app,edited,deleted', SIZE = 50;
const one = async q => (await call(`bayan_feed?select=entered_at&${q}&limit=1`))[0]?.entered_at.slice(0, 10) || null;
async function readDay() {
  const d = day || await one('entered_at=gte.1901-01-01&order=entered_at.desc'); if (!d) return null; const next = plus(d, 1);
  const [r, before, after] = await Promise.all([all(`bayan_feed?select=kind,ref,title,total,date,entered_at,lines,postings,deleted&entered_at=gte.${d}&entered_at=lt.${next}&order=entered_at,database,kind,ref`), one(`entered_at=lt.${d}&order=entered_at.desc`), one(`entered_at=gte.${next}&order=entered_at`)]);
  return { ...summarise(r, A), day: d, before, after };
}
async function readRows(n = SIZE, from = 0) {
  const w = word.replace(/[^\p{L}\p{N} -]/gu, '').trim(), r = await call(`bayan_feed?select=${COLS}&order=entered_at.desc.nullslast,database,kind,ref&limit=${n + 1}&offset=${from}${kind ? `&kind=eq.${kind}` : ''}${w ? `&title=ilike.${encodeURIComponent(`*${w}*`)}` : ''}`);
  more = r.length > n; return r.slice(0, n);
}
async function guard(f) { try { return await f() } catch (e) { if (e instanceof Out && (/^Sign in/.test(e.message) || e.message == 'Not allowed' || e.status == 401)) { leave(); say(e.message == 'Not allowed' ? 'This login has no access yet. Ask the owner.' : 'Sign in again') } else say(e.message) } }
const reload = quiet => guard(async () => {
  if (busy) return; busy = true;
  try { A = await call('rpc/finance_accounts', {}); const [d, r] = await Promise.all([readDay(), readRows(Math.max(SIZE, Math.min(rows.length, 500)))]); D = d; rows = r; if (!$('#money')) frame(); draw(quiet) } finally { busy = false }
});
function frame() {
  $('#out').hidden = false; $('#main').innerHTML = `<div id="money"></div><div id="sum"></div><div class="card"><h2>${T('All entries')}</h2><input type="search" id="q" enterkeyhint="search" placeholder="${T('Search')}" aria-label="${T('Search')}" value="${esc(word)}"><div class="chips" id="chips"></div><div id="list"></div></div>`;
}
// A refresh in the background leaves whatever is being read open
function draw(quiet) { $('#money').innerHTML = moneyBox(moneyNow(A)); if (!quiet || !$('#sum details[open]')) $('#sum').innerHTML = dayBox(D); if (!quiet || !$('#list details[open]')) drawList() }
function moneyBox(m) {
  if (!m) return `<div class="card">${T('Al-Bayan is not connected yet.')}</div>`; const at = new Date(m.checked), c = v => v < 0 ? 'neg' : '';
  return `<div class="card"><h2>${T('Money in the factory now')}</h2><div class="total">${num(m.total, c(m.total))} <small>${T('EGP')}</small></div>${m.boxes.map(b => `<div class="line"><span>${esc(b.name)}</span><b>${b.dollar ? '<bdi dir="ltr">$ ' + (b.balance < 0 ? '−' : '') + fmt(Math.abs(b.balance)) + '</bdi>' : num(b.balance, c(b.balance))}${b.pounds == null ? '' : `<small>≈ ${num(b.pounds)} ${T('EGP')}</small>`}</b></div>`).join('')}
  <p class="mut">${T('As entered in Al-Bayan.')} ${T('Last checked')} <bdi>${at.toLocaleString('en-GB').slice(0, 17)}</bdi> ${Date.now() - at > 6e5 ? pill("The accountant's PC is off or offline", 'a') : ''}${m.boxes.some(b => b.balance < 0) ? `<br>${T('A box below zero means something has not been entered in Al-Bayan yet.')}` : ''}</p></div>`;
}
function dayBox(d) {
  if (!d) return ''; const nav = (t, x) => `<button class="btn" data-do="day" data-d="${x || ''}" ${x ? '' : 'disabled'}>${T(t)}</button>`;
  return `<div class="card"><h2>${T('What the accountant entered')}</h2><div class="day">${nav('Previous day', d.before)}<input type="date" id="d" value="${d.day}" max="${today()}" aria-label="${T('Date')}">${nav('Next day', d.after)}</div>
  ${!d.count && !d.check.length ? `<p class="mut">${T('Nothing was entered on this day.')}</p>` : d.waiting ? `<div class="note">${T("The summary appears once the connector on the accountant's PC has updated itself.")}</div>` : `<p>${T('Entries')}: <b>${d.count}</b>${d.late ? `. ${T('Older dates, entered late')}: <b>${d.late.count}</b> (<bdi>${d.late.first}</bdi>${d.late.last == d.late.first ? '' : ` ${T('to')} <bdi>${d.late.last}</bdi>`})` : ''}</p>
  ${d.boxes.length ? `<div class="line"><b>${T('Change in the cash boxes')}</b><b>${sign(d.cash)}</b></div>${d.boxes.map(b => `<div class="it"><span>${esc(b.name)}</span>${sign(b.amount)}</div>`).join('')}` : ''}
  ${d.groups.map(g => `<details><summary><span>${T(SUM[g.kind])} <span class="mut">(${g.count})</span></span><b>${num(g.amount)}</b></summary>${g.items.map(i => `<div class="it"><span>${esc(i.name)}${i.notes.length ? `<br><span class="mut">${i.notes.map(n => `${esc(n.text)} ${num(n.amount)}`).join(' · ')}</span>` : ''}</span>${num(i.amount)}</div>`).join('')}</details>`).join('')}
  ${d.check.length ? `<div class="note"><b>${T('Worth asking about')}</b>${d.check.map(c => `<br>${T(CHECK[c.kind])}: ${esc(c.text)}${c.amount ? ` ${num(c.amount)}` : ''}`).join('')}</div>` : ''}`}</div>`;
}
function lines(e) {
  const L = e.lines || []; if (!L.length) return `<div class="it mut">${T('No details.')}</div>`;
  return L.map(l => 'qty' in l ? `<div class="it"><span>${esc(l.name)}<br><span class="mut"><bdi dir="ltr">${esc(l.qty)} × ${fmt(l.price)}</bdi>${'made' in l ? ' · ' + T(l.made ? 'made' : 'used') : ''}</span></span>${num(l.value)}</div>` : `<div class="it"><span>${esc(l.name)}${l.note ? `<br><span class="mut">${esc(l.note)}</span>` : ''}</span>${num(l.value)}</div>`).join('');
}
function drawList() {
  $('#chips').innerHTML = [['', 'All'], ...Object.entries(FK)].map(([k, t]) => `<button class="btn ${k == kind ? 'on' : ''}" data-do="kind" data-k="${k}" aria-pressed="${k == kind}">${T(t)}</button>`).join('');
  $('#list').innerHTML = (rows.map(e => `<details class="e ${e.deleted ? 'gone' : ''}"><summary><div class="top">${pill(FK[e.kind] || 'Other', { sale: 'g', purchase: 'a', cash: 'b' }[e.kind] || '')}<bdi class="mut">${esc((e.entered_at || '').slice(0, 16).replace('T', ' '))}</bdi>${e.deleted ? pill('deleted', 'r') : ''}${e.edited ? pill('edited', 'a') : ''}${e.from_app ? pill('from the app', 'b') : ''}<b>${e.total == null ? '' : num(e.total)}</b></div><div class="t">${esc(e.title)}</div></summary>${lines(e)}</details>`).join('') || `<p class="mut">${T('Nothing found.')}</p>`) + (more ? `<button class="btn w" data-do="more">${T('Show more')}</button>` : '');
}
function signIn() { $('#out').hidden = true; $('#main').innerHTML = `<form class="card in"><h2>${T('Sign in')}</h2><label>${T('Email')}<input type="email" name="email" autocomplete="username" dir="ltr" required></label><label>${T('Password')}<input type="password" name="password" autocomplete="current-password" dir="ltr" required></label><button class="btn p">${T('Sign in')}</button></form>` }
function language(l) { useLang(l); store.set('lang', l); $('#lang').textContent = l == 'ar' ? 'English' : 'العربية'; $('#out').textContent = T('Sign out') }

const DO = {
  lang() { language(lang == 'ar' ? 'en' : 'ar'); if (A && $('#money')) { frame(); draw() } else if ($('form.in')) signIn() },
  out() { leave() },
  day(b) { goDay(b.dataset.d) },
  kind(b) { kind = b.dataset.k; list() },
  more(b) { b.disabled = true; guard(async () => { rows = rows.concat(await readRows(SIZE, rows.length)); drawList() }).finally(() => b.disabled = false) }
};
let turn = 0;
function goDay(d) { const n = ++turn; day = d || null; guard(async () => { const x = await readDay(); if (n == turn) { D = x; $('#sum').innerHTML = dayBox(x) } }) }
let ask = 0; function list() { const n = ++ask; guard(async () => { const r = await readRows(); if (n == ask) { rows = r; const x = $('#chips').scrollLeft; drawList(); $('#chips').scrollLeft = x } }) }
document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) DO[b.dataset.do](b) });
document.addEventListener('change', e => { if (e.target.id == 'd') goDay(e.target.value); if (e.target.id == 'q') { word = e.target.value; list() } });
document.addEventListener('submit', async e => { e.preventDefault(); const f = new FormData(e.target), b = e.target.querySelector('button'); b.disabled = true; say(); try { await login(f.get('email').trim(), f.get('password')); await reload() } catch (x) { say(x.message) } finally { b.disabled = false } });
const tick = () => { if (!document.hidden && $('#money')) reload(true) };
setInterval(tick, 12e4); document.addEventListener('visibilitychange', tick);
language(store.get('lang') || 'ar');
if (top !== self) document.body.textContent = ''; // never inside another site's page
else if (store.get('refresh')) { $('#main').innerHTML = `<p class="mut">${T('Loading…')}</p>`; reload().then(() => { if (!$('#money') && !$('form.in')) $('#main').innerHTML = `<button class="btn w" data-do="again">${T('Try again')}</button>` }) }
else signIn();
DO.again = () => location.reload();
