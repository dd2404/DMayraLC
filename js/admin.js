import { call, session, signIn, signOut, isDemo, uploadPhoto } from './store.js';
import { html, $, $$, put, rm, toSen, date, today, orderNo, STATUS, toast, busy, pageUrl, whatsapp } from './common.js';

const app = $('#app'), dlg = $('#dlg');
const LABEL = { new: 'New', confirmed: 'Confirmed', ready: 'Ready', done: 'Completed', cancelled: 'Cancelled' };
const TABS = { orders: 'Orders', baking: 'Baking list', cakes: 'Cakes & prices', settings: 'Settings' };
let db, filter = 'open', search = '', known = null;
const tab = () => (TABS[location.hash.slice(1)] ? location.hash.slice(1) : 'orders');
const setCat = c => { Object.assign(db, c); render(); };
const setOrder = o => { db.orders = db.orders.map(x => (x.id === o.id ? o : x)); render(); };
const money = sen => (sen / 100).toFixed(2);
const amount = (v, label) => { const n = v.trim() === '' ? 0 : toSen(v); if (Number.isNaN(n)) throw new Error(`${label}: enter an amount such as 12.50.`); return n; };

function login() {
  put(app, html`<main class="wrap narrow"><form id="login" class="panel"><h1>Admin sign in</h1>
    <label>Email <input name="email" type="email" required autocomplete="username"></label>
    <label>Password <input name="password" type="password" required autocomplete="current-password"></label><button class="btn big">Sign in</button></form></main>`);
}
async function start() {
  try { if (!(await session())) return login(); db = await call('admin_load'); known = db.orders.length; render(); }
  catch (e) { put(app, html`<main class="wrap narrow"><section class="panel"><h1>Could not open the admin page</h1><p>${e.message}</p><p class="row"><button class="btn" data-a="reload">Try again</button><button class="btn ghost" data-a="signout">Sign out</button></p></section></main>`); }
}

function render() {
  const t = tab(), fresh = db.orders.filter(o => o.status === 'new').length;
  put(app, html`<header class="bar"><div class="layers" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><div class="wrap"><b><img src="images/icon.svg" alt="">${db.settings.business}</b>
    <nav>${Object.entries(TABS).map(([k, v]) => html`<a href="#${k}" ${k === t ? html`aria-current="page"` : ''}>${v}${k === 'orders' && fresh > 0 && html` <i class="n">${fresh}</i>`}</a>`)}</nav>
    <span class="row"><a href="index.html" target="_blank">View shop</a>${!isDemo && html`<button class="link" data-a="signout">Sign out</button>`}</span></div></header>
    <main class="wrap">${{ orders, baking, cakes, settings }[t]()}</main>`);
  if (t === 'orders') list();
}

// ---------- orders ----------
const live = () => db.orders.filter(o => o.status !== 'cancelled');
function orders() {
  const sum = (l, f) => l.reduce((s, o) => s + f(o), 0);
  return html`<div class="stats"><div><small>To complete</small><b>${live().filter(o => o.status !== 'done').length}</b></div>
    <div><small>Total ordered</small><b>${rm(sum(live(), o => o.total))}</b></div><div><small>Received</small><b>${rm(sum(live(), o => o.paid))}</b></div><div><small>Still owed</small><b>${rm(sum(live(), o => o.total - o.paid))}</b></div></div>
    <div class="row filters"><label class="inline">Show <select id="filter">${Object.entries({ open: 'To complete', unpaid: 'Not fully paid', all: 'All orders', ...LABEL }).map(([k, v]) => html`<option value="${k}" ${k === filter ? 'selected' : ''}>${v}</option>`)}</select></label>
    <input id="search" type="search" placeholder="Name, phone or order number" aria-label="Search orders" value="${search}"><button class="btn ghost" data-a="reload">Refresh</button></div><div id="list"></div>`;
}
function list() {
  const s = search.trim().toLowerCase().replace(/^#0*/, '');
  const show = db.orders.filter(o => (filter === 'all' || (filter === 'open' ? !['done', 'cancelled'].includes(o.status) : filter === 'unpaid' ? o.status !== 'cancelled' && o.total > o.paid : o.status === filter))
    && (!s || [o.name, o.phone, String(o.id), o.invoice_no].some(x => x?.toLowerCase().includes(s))));
  put($('#list'), show.length ? html`<table class="orders"><thead><tr><th>Order</th><th>Customer</th><th>Cakes</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead><tbody>${show.map(o => html`<tr data-open="${o.id}">
    <td><button class="link" data-order="${o.id}">${orderNo(o.id)}</button><small>${date(o.created_at)}</small></td><td>${o.name}<small>${o.phone}</small></td>
    <td>${o.items.map(i => `${i.qty} × ${i.name} ${i.variant}`).join(', ')}${o.custom && html`<small>Custom: ${o.custom}</small>`}</td><td>${rm(o.total)}</td>
    <td>${o.total > 0 && o.paid >= o.total ? html`<i class="tag good">Paid</i>` : o.paid ? html`<i class="tag warn">Owes ${rm(o.total - o.paid)}</i>` : html`<i class="tag">Unpaid</i>`}</td><td><i class="tag s-${o.status}">${LABEL[o.status]}</i></td></tr>`)}</tbody></table>`
    : html`<p class="empty">${db.orders.length ? 'No orders match this filter.' : 'No orders yet. Share your shop link and orders will appear here.'}</p>`);
}
const extraRow = (x = { label: '', amount: '' }) => html`<div class="pair"><input name="xl" aria-label="Description" placeholder="e.g. Kek Lapis Evergreen (Whole) or Diskaun" value="${x.label}" maxlength="100"><input name="xa" aria-label="Amount in RM" inputmode="decimal" placeholder="0.00" value="${x.amount === '' ? '' : money(x.amount)}"><button type="button" class="x" data-a="rmrow" aria-label="Remove">×</button></div>`;

function openOrder(id) {
  const o = db.orders.find(x => x.id === id), due = o.total - o.paid, link = pageUrl('pesanan.html', { t: o.token });
  const docUrl = r => pageUrl('dokumen.html', r ? { t: o.token, r } : { t: o.token });
  put(dlg, html`<div class="head"><h2>${orderNo(o.id)} ${o.name}</h2><button class="x" data-a="close" aria-label="Close">×</button></div>
    <label class="inline">Status <select id="status" data-id="${o.id}">${Object.entries(LABEL).map(([k, v]) => html`<option value="${k}" ${k === o.status ? 'selected' : ''}>${v}</option>`)}</select></label>
    <p>${o.phone}\n${o.method}${o.address && `\n${o.address}`}</p>
    ${o.custom && html`<p class="notice"><b>Custom cake requested:</b> ${o.custom}\nAdd its price under “Other charges” below.</p>`}${o.note && html`<p class="notice"><b>Note:</b> ${o.note}</p>`}
    <ul class="lines plain">${o.items.map(i => html`<li><div><b>${i.qty} × ${i.name}</b> <span class="muted">${i.variant}</span>${i.picks.length > 0 && html`<small>${i.picks.join(', ')}</small>`}</div><span>${rm(i.price * i.qty)}</span></li>`)}</ul>
    <form id="charges" data-id="${o.id}"><label>Postage and packaging (RM) <input name="postage" inputmode="decimal" value="${money(o.postage)}"></label>
      <div class="lab">Other charges or discount <small>Use a minus sign for a discount, such as -10</small></div><div id="extras">${o.extras.map(x => extraRow(x))}</div>
      <p class="row"><button type="button" class="btn ghost" data-a="addrow">Add a line</button><button class="btn">Save charges</button></p></form>
    <p class="total"><span>Total</span><strong>${rm(o.total)}</strong></p><p class="total sub"><span>Paid</span><span>${rm(o.paid)}</span></p><p class="total sub"><span>Balance</span><b>${rm(due)}</b></p>
    <h3>Invoice</h3><p class="row">${o.invoice_no ? html`<a class="btn" target="_blank" href="${docUrl()}">Open ${o.invoice_no}</a><a class="btn ghost" target="_blank" rel="noreferrer" href="${whatsapp(o.phone, `Salam ${o.name}, ini invois ${o.invoice_no} untuk tempahan ${orderNo(o.id)}. Jumlah: ${rm(o.total)}${o.paid ? `, baki: ${rm(due)}` : ''}.\n${docUrl()}`)}">Send by WhatsApp</a>`
      : html`<button class="btn" data-a="invoice" data-id="${o.id}">Create invoice</button>`}</p>
    <h3>Payments and receipts</h3>${o.payments.map(p => html`<div class="pay-row ${p.voided ? 'void' : ''}"><span><b>${rm(p.amount)}</b> ${p.method}<small>${date(p.paid_on)} · ${p.receipt_no}${p.voided && ' · cancelled'}</small></span>
      ${!p.voided && html`<span class="row"><a class="btn ghost" target="_blank" href="${docUrl(p.id)}">Receipt</a><a class="btn ghost" target="_blank" rel="noreferrer" href="${whatsapp(o.phone, `Salam ${o.name}, terima kasih. Bayaran ${rm(p.amount)} telah diterima. Resit ${p.receipt_no}:\n${docUrl(p.id)}`)}">WhatsApp</a><button class="link" data-a="void" data-id="${p.id}">Cancel receipt</button></span>`}</div>`)}
    ${due > 0 && o.status !== 'cancelled' && html`<form id="pay" data-id="${o.id}"><div class="three"><label>Amount (RM) <input name="amount" inputmode="decimal" required value="${money(due)}"></label>
      <label>Method <select name="method"><option>Pindahan bank</option><option>DuitNow QR</option><option>Tunai</option></select></label><label>Date <input name="paid_on" type="date" required value="${today()}"></label></div><button class="btn">Record payment and create receipt</button></form>`}
    <h3>Message the customer</h3><p class="row"><a class="btn ghost" target="_blank" rel="noreferrer" href="${whatsapp(o.phone, `Salam ${o.name}, status tempahan ${orderNo(o.id)}: ${STATUS[o.status]}.\n${link}`)}">Send order status by WhatsApp</a></p>`);
  if (!dlg.open) dlg.showModal();
}

// ---------- baking list ----------
function baking() {
  const todo = db.orders.filter(o => ['new', 'confirmed'].includes(o.status)), m = new Map(), combo = new Map();
  const add = (map, a, b, n) => { const r = map.get(a) ?? {}; r[b] = (r[b] ?? 0) + n; map.set(a, r); };
  for (const o of todo) for (const i of o.items) { if (i.picks.length) i.picks.forEach(p => add(combo, p, 'n', i.qty)); else add(m, i.name, i.variant, i.qty); }
  const sizes = [...new Set([...m.values()].flatMap(Object.keys))], custom = todo.filter(o => o.custom);
  const sorted = map => [...map].sort((a, b) => a[0].localeCompare(b[0]));
  return html`<h1>Baking list</h1><p class="muted">Everything in orders marked New or Confirmed (${todo.length}).</p>
    ${!todo.length && html`<p class="empty">Nothing to bake right now.</p>`}
    ${m.size > 0 && html`<table class="bake"><thead><tr><th>Cake</th>${sizes.map(s => html`<th>${s}</th>`)}</tr></thead><tbody>${sorted(m).map(([n, r]) => html`<tr><td>${n}</td>${sizes.map(s => html`<td>${r[s] ?? '–'}</td>`)}</tr>`)}</tbody></table>`}
    ${combo.size > 0 && html`<h2>For combo sets</h2><table class="bake"><thead><tr><th>Flavour</th><th>Pieces</th></tr></thead><tbody>${sorted(combo).map(([n, r]) => html`<tr><td>${n}</td><td>${r.n}</td></tr>`)}</tbody></table>`}
    ${custom.length > 0 && html`<h2>Custom requests</h2><ul>${custom.map(o => html`<li>${orderNo(o.id)} ${o.name}: ${o.custom}</li>`)}</ul>`}`;
}

// ---------- cakes ----------
const cakes = () => html`<div class="head"><h1>Cakes & prices</h1><span class="row"><button class="btn" data-a="cake">Add a cake</button><button class="btn ghost" data-a="cat">Add a category</button></span></div>
  ${db.categories.map(c => html`<section><div class="head"><h2>${c.name}</h2><button class="link" data-a="cat" data-id="${c.id}">Edit category</button></div>
    <div class="cakelist">${db.products.filter(p => p.category_id === c.id).map(p => html`<div>${p.image ? html`<img src="${p.image}" alt="">` : html`<span class="noimg"></span>`}<span><b>${p.name}</b><small>${p.variants.map(v => `${v.name} ${rm(v.price)}`).join(' · ')}</small></span>
      <label class="check"><input type="checkbox" data-avail="${p.id}" ${p.available ? 'checked' : ''}> Available</label><button class="btn ghost" data-a="cake" data-id="${p.id}">Edit</button></div>`)}</div></section>`)}`;
const sizeRow = (v = { name: '', price: '' }) => html`<div class="pair"><input name="vn" aria-label="Size" placeholder="Size, e.g. Whole" value="${v.name}" maxlength="40"><input name="vp" aria-label="Price in RM" inputmode="decimal" placeholder="0.00" value="${v.price === '' ? '' : money(v.price)}"><button type="button" class="x" data-a="rmrow" aria-label="Remove">×</button></div>`;
function editCake(id) {
  const p = db.products.find(x => x.id === id) ?? { name: '', flavour: '', image: '', variants: [{ name: 'Whole', price: '' }, { name: 'Loaf', price: '' }], pick_count: 0, pick_options: [], available: true };
  put(dlg, html`<div class="head"><h2>${id ? 'Edit cake' : 'Add a cake'}</h2><button class="x" data-a="close" aria-label="Close">×</button></div><form id="cake" data-id="${id ?? ''}">
    <label>Name <input name="name" required maxlength="100" value="${p.name}"></label><label>Flavour or description <textarea name="flavour" rows="2" maxlength="300">${p.flavour}</textarea></label>
    <label>Category <select name="category_id">${db.categories.map(c => html`<option value="${c.id}" ${c.id === p.category_id ? 'selected' : ''}>${c.name}</option>`)}</select></label>
    <div class="lab">Sizes and prices (RM)</div><div id="sizes">${p.variants.map(v => sizeRow(v))}</div><button type="button" class="btn ghost" data-a="addsize">Add a size</button>
    <label>Photo ${p.image && html`<img class="thumb" src="${p.image}" alt="Current photo">`}<input name="photo" type="file" accept="image/*"></label>
    <details ${p.pick_count ? 'open' : ''}><summary>This is a combo set</summary><label>How many flavours the customer chooses <input name="pick_count" type="number" min="0" max="50" value="${p.pick_count}"><small>Use 0 for a normal cake</small></label>
      <label>Flavours to choose from, one per line <textarea name="pick_options" rows="8">${p.pick_options.join('\n')}</textarea></label></details>
    <p class="row"><button class="btn">Save cake</button>${id && html`<button type="button" class="link danger" data-a="delcake" data-id="${id}">Delete cake</button>`}</p></form>`);
  dlg.showModal();
}
function editCat(id) {
  const c = db.categories.find(x => x.id === id) ?? { name: '', note: '' };
  put(dlg, html`<div class="head"><h2>${id ? 'Edit category' : 'Add a category'}</h2><button class="x" data-a="close" aria-label="Close">×</button></div><form id="cat" data-id="${id ?? ''}"><label>Name <input name="name" required maxlength="80" value="${c.name}"></label>
    <label>Description <textarea name="note" rows="3" maxlength="500">${c.note}</textarea></label><p class="row"><button class="btn">Save category</button>${id && html`<button type="button" class="link danger" data-a="delcat" data-id="${id}">Delete category</button>`}</p></form>`);
  dlg.showModal();
}

// ---------- settings ----------
const methodRow = (m = { name: '', address: true }) => html`<div class="pair"><input name="mn" aria-label="Method" value="${m.name}" maxlength="100" placeholder="e.g. Pos: J&T"><label class="check"><input type="checkbox" name="ma" ${m.address ? 'checked' : ''}> Needs address</label><button type="button" class="x" data-a="rmrow" aria-label="Remove">×</button></div>`;
function settings() {
  const s = db.settings, f = (n, l, extra = '') => html`<label>${l} <input name="${n}" value="${s[n] ?? ''}" ${extra}></label>`;
  return html`<h1>Settings</h1><form id="settings"><section class="panel"><h2>Taking orders</h2><label class="check"><input type="checkbox" name="open" ${s.open ? 'checked' : ''}> Shop is open for orders</label>
    <label>Last day to order (optional) <input type="date" name="closes_on" value="${s.closes_on}"></label>${f('title', 'Heading, such as Tempahan Aidilfitri 2027')}
    <label>Announcement for customers, such as postage dates <textarea name="notice" rows="5">${s.notice}</textarea></label>
    <div class="lab">Delivery and pickup methods</div><div id="methods">${s.methods.map(m => methodRow(m))}</div><button type="button" class="btn ghost" data-a="addmethod">Add a method</button></section>
    <section class="panel"><h2>Invoice and receipt details</h2>${f('business', 'Business name', 'required')}${f('phone', 'WhatsApp number', 'required')}${f('email', 'Email (optional)')}
    <label>Business address (optional) <textarea name="address" rows="2">${s.address}</textarea></label>
    <label>How to pay: bank, account number and account name <textarea name="bank" rows="3" placeholder="Bank name&#10;Account number&#10;Account name">${s.bank}</textarea><small>Shown on invoices and on each customer’s order page</small></label>${f('invoice_note', 'Closing line')}</section>
    <button class="btn big">Save settings</button></form>`;
}

// ---------- events ----------
const rows = (root, a, b) => $$('.pair', root).map(r => [$(`[name=${a}]`, r), $(`[name=${b}]`, r)]).filter(([x, y]) => x.value.trim() || (y.type !== 'checkbox' && y.value.trim()));
const actions = {
  close: () => dlg.close(), signout: async () => { await signOut(); location.reload(); },
  reload: () => start(),
  rmrow: b => b.closest('.pair').remove(),
  addrow: () => $('#extras').insertAdjacentHTML('beforeend', extraRow()), addsize: () => $('#sizes').insertAdjacentHTML('beforeend', sizeRow()), addmethod: () => $('#methods').insertAdjacentHTML('beforeend', methodRow()),
  invoice: async b => { const o = await call('admin_issue_invoice', { id: +b.dataset.id }); setOrder(o); openOrder(o.id); toast(`Invoice ${o.invoice_no} created`); },
  void: async b => { if (!confirm('Cancel this receipt? The amount will be owed again. The receipt number stays on record.')) return; const o = await call('admin_void_payment', { payment_id: +b.dataset.id }); setOrder(o); openOrder(o.id); },
  cake: b => editCake(b.dataset.id && +b.dataset.id), cat: b => editCat(b.dataset.id && +b.dataset.id),
  delcake: async b => { if (!confirm('Delete this cake from the shop? Past orders are not affected.')) return; setCat(await call('admin_delete_product', { id: +b.dataset.id })); dlg.close(); },
  delcat: async b => { if (!confirm('Delete this category?')) return; setCat(await call('admin_delete_category', { id: +b.dataset.id })); dlg.close(); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (b) return busy(b, async () => actions[b.dataset.a](b));
  const row = e.target.closest('[data-open]');
  if (row) openOrder(+row.dataset.open);
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'filter') { filter = t.value; list(); }
  if (t.id === 'status') busy(t, async () => { const id = +t.dataset.id; try { setOrder(await call('admin_update_order', { id, status: t.value })); toast('Status saved'); } finally { openOrder(id); } });
  if (t.dataset.avail) busy(t, async () => { const p = db.products.find(x => x.id === +t.dataset.avail); try { setCat(await call('admin_save_product', { ...p, available: t.checked })); } catch (err) { t.checked = p.available; throw err; } });
});
document.addEventListener('input', e => { if (e.target.id === 'search') { search = e.target.value; list(); } });
const forms = {
  login: async f => { await signIn(f.elements.email.value, f.elements.password.value); await start(); },
  charges: async f => { const o = await call('admin_update_order', { id: +f.dataset.id, postage: amount(f.elements.postage.value, 'Postage'),
    extras: rows(f, 'xl', 'xa').map(([l, a]) => ({ label: l.value, amount: amount(a.value, l.value || 'Charge') })) }); setOrder(o); openOrder(o.id); toast('Charges saved'); },
  pay: async f => { const o = await call('admin_add_payment', { id: +f.dataset.id, amount: amount(f.elements.amount.value, 'Amount'), method: f.elements.method.value, paid_on: f.elements.paid_on.value }); setOrder(o); openOrder(o.id); toast(`Receipt ${o.payments.at(-1).receipt_no} created`); },
  cake: async f => {
    const e = f.elements, id = f.dataset.id ? +f.dataset.id : null, old = db.products.find(p => p.id === id);
    const p = { id, name: e.name.value, flavour: e.flavour.value, category_id: +e.category_id.value, available: old?.available ?? true, image: old?.image ?? '',
      variants: rows($('#sizes'), 'vn', 'vp').map(([n, v]) => { if (!v.value.trim()) throw new Error(`Enter a price for ${n.value || 'each size'}.`); return { name: n.value.trim(), price: amount(v.value, n.value) }; }),
      pick_count: +e.pick_count.value, pick_options: [...new Set(e.pick_options.value.split('\n').map(x => x.trim()).filter(Boolean))] };
    if (e.photo.files[0]) p.image = await uploadPhoto(e.photo.files[0]);
    setCat(await call('admin_save_product', p)); dlg.close(); toast('Cake saved');
  },
  cat: async f => { setCat(await call('admin_save_category', { id: f.dataset.id ? +f.dataset.id : null, name: f.elements.name.value, note: f.elements.note.value })); dlg.close(); toast('Category saved'); },
  settings: async f => { const d = Object.fromEntries(new FormData(f)); delete d.mn; delete d.ma;
    setCat(await call('admin_save_settings', { ...db.settings, ...d, open: f.elements.open.checked, methods: rows($('#methods'), 'mn', 'ma').map(([n, a]) => ({ name: n.value.trim(), address: a.checked })) })); toast('Settings saved'); },
};
document.addEventListener('submit', e => { e.preventDefault(); busy(e.submitter, () => forms[e.target.id](e.target)); });
addEventListener('hashchange', () => { if (db) render(); });
// Look for new orders each minute, unless something is being edited.
setInterval(async () => {
  if (!db || dlg.open || tab() === 'settings' || document.hidden) return;
  try { const next = await call('admin_load'); if (dlg.open || tab() === 'settings' || document.activeElement?.id === 'search') return;
    db = next; render(); if (db.orders.length > known) toast('New order received'); known = db.orders.length; } catch { /* try again next minute */ }
}, 60000);
start();
