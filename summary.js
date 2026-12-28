// The figures of the page, worked out in the browser. The same rules as daysum.py and money() in cloudstore.py; test_cloud.py checks that both agree.
const BILL = ['sale', 'purchase', 'sale_return', 'purchase_return'];
const TREE = { 174: 'partner', 175: 'advance', 151: 'customer', 152: null, 2211: 'supplier', 2212: null, 31: 'wages', 3: 'expense', 4: 'income' };
const ORDER = ['customer_in', 'income', 'partner_in', 'advance_in', 'supplier_out', 'expense', 'wages', 'advance_out', 'partner_out', 'customer_out', 'supplier_in', 'other_out', 'other_in', ...BILL];
const r2 = v => Math.round((v + Number.EPSILON * Math.sign(v)) * 100) / 100, sum = a => a.reduce((x, y) => x + y, 0);

function summarise(rows, F) {
  const acc = new Map(F.accounts.map(a => [a.num, a])), tree = { ...TREE, [F.cash]: 'cash', [F.advances]: 'advance' }, name = n => acc.get(n)?.name ?? String(n);
  const kind = n => { for (let i = 0; i < 20; i++) { if (n in tree) return tree[n]; if (!acc.has(n)) break; n = acc.get(n).parent } return 'other' };
  const live = rows.filter(r => !r.deleted), groups = new Map(), boxes = new Map();
  const put = (g, who, v, note) => { if (!groups.has(g)) groups.set(g, new Map()); const m = groups.get(g); if (!m.has(who)) m.set(who, { v: 0, c: 0, notes: new Map() }); const x = m.get(who); x.v += v; x.c++; if (note) x.notes.set(note, (x.notes.get(note) || 0) + v) };
  for (const r of live) {
    if (r.kind == 'opening') continue; const bill = BILL.includes(r.kind);
    if (bill) put(r.kind, r.title.split(' - ')[0], r.total || 0);
    for (const p of r.postings || []) {
      const k = kind(p.acc), v = p.value;
      if (k == 'cash') boxes.set(p.acc, (boxes.get(p.acc) || 0) + v);
      else if (bill || k === null) continue; // the invoice itself is already counted
      else if (k == 'expense' || k == 'wages') put(k, name(p.acc), v, p.note);
      else if (k == 'income') put(k, name(p.acc), -v, p.note);
      else put(k + (v > 0 ? '_out' : '_in'), name(p.acc), Math.abs(v), p.note);
    }
  }
  const group = k => { const items = [...groups.get(k)].map(([n, x]) => ({ name: n, amount: r2(x.v), count: x.c, notes: [...x.notes].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3).map(([text, a]) => ({ text, amount: r2(a) })) })); return { kind: k, amount: r2(sum(items.map(i => i.amount))), count: sum(items.map(i => i.count)), items: items.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)) } };
  const day = s => Date.parse(s.slice(0, 10)) / 864e5, late = live.filter(r => r.date && r.entered_at && !['account', 'item'].includes(r.kind) && day(r.entered_at) - day(r.date) > 7).map(r => r.date).sort();
  const bad = (k, l, a) => l.map(r => ({ kind: k, text: r.title.slice(0, 120), amount: a(r) }));
  return {
    count: live.length, late: late.length ? { count: late.length, first: late[0], last: late.at(-1) } : null, waiting: live.some(r => r.postings == null && !['account', 'item'].includes(r.kind)),
    boxes: [...boxes].sort((a, b) => a[0] - b[0]).filter(b => Math.abs(b[1]) >= .01).map(([n, v]) => ({ name: name(n), amount: r2(v) })), cash: r2(sum([...boxes.values()])),
    groups: ORDER.filter(k => groups.has(k)).map(group),
    check: [...bad('no_price', live.filter(r => BILL.includes(r.kind) && r.lines?.length && !r.total), () => null), ...bad('returned', live.filter(r => /مسترد|مرتد/.test(r.title)), r => r.total), ...bad('deleted', rows.filter(r => r.deleted), r => r.total)]
  };
}

function moneyNow(F) {
  const top = F.accounts.find(a => a.num == F.cash); if (!top || !F.state) return null;
  // Every account is written at each reading, so an older time means it was deleted in Al-Bayan
  const boxes = F.accounts.filter(b => b.parent == F.cash && b.synced_at == top.synced_at && Math.abs(b.balance) >= .01), foreign = boxes.filter(b => ![null, undefined, 0, 1].includes(b.currency));
  const pounds = r2(top.balance - sum(boxes.filter(b => !foreign.includes(b)).map(b => b.balance)));
  return { total: top.balance, checked: F.state.last_sync, boxes: boxes.map(b => ({ name: b.name, balance: b.balance, foreign: foreign.includes(b), dollar: b.currency == 2, pounds: foreign.length == 1 && foreign[0] == b ? pounds : null })) };
}
if (typeof module != 'undefined') module.exports = { summarise, moneyNow };
