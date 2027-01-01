import { readLine, findIngredient, worthCounting, amountIn } from './ingredients.js';
import { call, session, signIn, sendAdminReset, resetLink, signOut, uploadPhoto, uploadPdf, pdfUrl, removePdf } from './store.js';
import { html, $, $$, put, rm, toSen, date, today, STATUS, deliveryStages, deliverTo, toast, busy, pageUrl, whatsapp, shipping } from './common.js';
import { costBook, totals, byMonth, years } from './report.js';

const app = $('#app'), dlg = $('#dlg');
const LABEL = { new: 'Belum', confirmed: 'Proses', done: 'Selesai', cancelled: 'Batal' };
const FILTERS = { open: 'Belum selesai (semua)', unpaid: 'Belum selesai bayar', unsent: 'Belum dihantar / diambil', all: 'Semua tempahan', new: 'Status: Belum', confirmed: 'Status: Proses', done: 'Status: Selesai', cancelled: 'Status: Batal' };
const TABS = { orders: 'Tempahan', customers: 'Pelanggan', baking: 'Senarai bakar', cakes: 'Kek, harga & stok', recipes: 'Resipi', costs: 'Kira kos', report: 'Laporan', settings: 'Tetapan' };
let db, filter = 'open', search = '', only = null, known = null; // only: order numbers of the customer being looked at
let edits = new Map(); // prices and stock typed but not saved yet
const tab = () => (TABS[location.hash.slice(1)] ? location.hash.slice(1) : 'orders');
const setData = d => { Object.assign(db, d); render(); };
const setOrder = o => { db.orders = db.orders.map(x => (x.id === o.id ? o : x)); render(); };
const money = sen => (sen / 100).toFixed(2);
const amount = (v, label) => { const n = v.trim() === '' ? 0 : toSen(v); if (Number.isNaN(n)) throw new Error(`${label}: masukkan jumlah seperti 12.50.`); return n; };
const quantity = v => Number(v.trim().replace(',', '.'));
const head = title => html`<div class="head"><h2>${title}</h2><button class="x" data-a="close" aria-label="Tutup">×</button></div>`;
const show = content => { put(dlg, content); if (!dlg.open) dlg.showModal(); dlg.scrollTo(0, 0); };
const productOptions = id => html`<option value="">Tiada</option>${db.products.map(p => html`<option value="${p.id}" ${p.id === id ? 'selected' : ''}>${p.name}</option>`)}`;

function login() {
  put(app, html`<main class="wrap narrow"><form id="login" class="panel"><h1>Log masuk admin</h1>
    <label>Emel <input name="email" type="email" required autocomplete="username"></label>
    <label>Kata laluan <input name="password" type="password" required autocomplete="current-password"></label><button class="btn big">Log masuk</button><p class="swap"><button type="button" class="link" data-a="forgot">Lupa kata laluan?</button></p></form></main>`);
}
async function start() {
  try { if (!(await session())) return login(); db = await call('admin_load'); known = db.orders.length; render(); }
  catch (e) { put(app, html`<main class="wrap narrow"><section class="panel"><h1>Halaman admin tidak dapat dibuka</h1><p>${e.message}</p><p class="row"><button class="btn" data-a="reload">Cuba lagi</button><button class="btn ghost" data-a="signout">Log keluar</button></p></section></main>`); }
}

function render() {
  const t = tab(), fresh = db.orders.filter(o => o.status === 'new').length;
  put(app, html`<header class="bar"><div class="layers" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><div class="wrap"><b><img src="images/icon.svg" alt="">${db.settings.business}</b>
    <nav>${Object.entries(TABS).map(([k, v]) => html`<a href="#${k}" ${k === t ? html`aria-current="page"` : ''}>${v}${{ orders: fresh, customers: db.customers.filter(c => c.reset_at).length }[k] > 0 && html` <i class="n">${k === 'orders' ? fresh : db.customers.filter(c => c.reset_at).length}</i>`}</a>`)}</nav>
    <span class="row"><a href="index.html" target="_blank">Lihat kedai</a><button class="link" data-a="signout">Log keluar</button></span></div></header>
    <main class="wrap">${{ orders, customers, baking, cakes, recipes, costs, report, settings }[t]()}</main>`);
  if (t === 'orders') list();
}

// ---------- orders ----------
const live = () => db.orders.filter(o => o.status !== 'cancelled');
const shows = { open: o => !['done', 'cancelled'].includes(o.status), unpaid: o => o.status !== 'cancelled' && o.total > o.paid, unsent: o => o.status !== 'cancelled' && o.delivery === 'pending', all: () => true };
function orders() {
  const sum = (l, f) => l.reduce((s, o) => s + f(o), 0);
  return html`<div class="stats"><div><small>Belum selesai</small><b>${live().filter(o => o.status !== 'done').length}</b></div>
    <div><small>Jumlah tempahan</small><b>${rm(sum(live(), o => o.total))}</b></div><div><small>Telah dibayar</small><b>${rm(sum(live(), o => o.paid))}</b></div><div><small>Belum dibayar</small><b>${rm(sum(live(), o => o.total - o.paid))}</b></div></div>
    <div class="row filters"><label class="inline">Tunjuk <select id="filter">${Object.entries(FILTERS).map(([k, v]) => html`<option value="${k}" ${k === filter ? 'selected' : ''}>${v}</option>`)}</select></label>
    <input id="search" type="search" placeholder="Nama, telefon atau no. tempahan" aria-label="Cari tempahan" value="${search}"><button class="btn ghost" data-a="reload">Muat semula</button></div><div id="list"></div>`;
}
/** A dropdown that saves the order as soon as it changes. */
const picker = (o, field, options, label) => html`<select class="pick ${field}-${o[field]}" data-set="${field}" data-id="${o.id}" aria-label="${label} ${o.code}">${Object.entries(options).map(([k, v]) => html`<option value="${k}" ${k === o[field] ? 'selected' : ''}>${v}</option>`)}</select>`;
const paidTag = o => (o.total > 0 && o.paid >= o.total ? html`<i class="tag good">Selesai bayar</i>` : o.paid ? html`<i class="tag warn">Baki ${rm(o.total - o.paid)}</i>` : html`<i class="tag">Belum bayar</i>`);
function list() {
  const s = search.trim().toLowerCase(), test = shows[filter] ?? (o => o.status === filter);
  const found = db.orders.filter(o => test(o) && (only ? only.includes(o.id) : !s || [o.name, o.phone, o.to_name, o.to_phone, o.code, o.tracking].some(x => x?.toLowerCase().includes(s))));
  put($('#list'), found.length ? html`<table class="orders"><thead><tr><th>Tempahan</th><th>Pelanggan</th><th>Kek</th><th>Jumlah</th><th>Bayaran</th><th>Status</th><th>Penghantaran</th></tr></thead><tbody>${found.map(o => html`<tr data-open="${o.id}">
    <td><button class="link" data-order="${o.id}">${o.code}</button><small>${date(o.created_at)}</small></td><td>${o.name}<small>${o.phone}</small>${o.to_name && o.to_name !== o.name && html`<small>Untuk: ${o.to_name}</small>`}</td>
    <td>${o.items.map(i => `${i.qty} × ${i.name} ${i.variant}`).join(', ')}${o.custom && html`<small>Kek lain: ${o.custom}</small>`}</td><td>${rm(o.total)}</td>
    <td>${paidTag(o)}</td><td>${picker(o, 'status', LABEL, 'Status')}</td><td>${picker(o, 'delivery', deliveryStages(o), 'Penghantaran')}<small>${o.method}</small></td></tr>`)}</tbody></table>`
    : html`<p class="empty">${db.orders.length ? 'Tiada tempahan yang sepadan.' : 'Belum ada tempahan. Kongsi pautan kedai anda dan tempahan akan muncul di sini.'}</p>`);
}
const extraRow = (x = { label: '', amount: '' }) => html`<div class="pair"><input name="xl" aria-label="Perkara" placeholder="Contoh: Lapis Evergreen (Whole) atau Diskaun" value="${x.label}" maxlength="100"><input name="xa" aria-label="Jumlah RM" inputmode="decimal" placeholder="0.00" value="${x.amount === '' ? '' : money(x.amount)}"><button type="button" class="x" data-a="rmrow" aria-label="Buang">×</button></div>`;

/** The invoice as a WhatsApp message: everything the customer needs, then the link to the invoice itself. */
function invoiceText(o, url) {
  const s = db.settings, due = o.total - o.paid, bank = [s.bank_name, s.bank_no, s.bank_holder].filter(Boolean);
  const block = (...rows) => rows.filter(Boolean).join('\n');
  return [`Salam ${o.name}, ini invois ${o.invoice_no} untuk tempahan anda.`,
    block(...o.items.map(i => `${i.qty} × ${i.name} (${i.variant}): ${rm(i.price * i.qty)}${i.picks.length ? `\n   ${i.picks.join(', ')}` : ''}`), ...o.extras.map(x => `${x.label}: ${rm(x.amount)}`),
      o.postage > 0 && `Pos dan packaging: ${rm(o.postage)}`, `*Jumlah: ${rm(o.total)}*`, o.paid > 0 && `Telah dibayar: ${rm(o.paid)}`, o.paid > 0 && `*Baki: ${rm(due)}*`),
    due > 0 && bank.length && block('*Bayar ke:*', ...bank), block(...shipping(o).map(([k, v]) => `${k}: ${v}`)),
    `${due > 0 && s.qr ? 'Invois penuh dan QR bayaran' : 'Invois penuh'}:\n${url}`].filter(Boolean).join('\n\n');
}
/** Hides the send button after an edit, because its message still holds the old details. */
const unsaved = () => { if ($('#sendinvoice')) { $('#sendinvoice').hidden = true; $('#unsaved').hidden = false; } };
function openOrder(id) {
  const o = db.orders.find(x => x.id === id), due = o.total - o.paid, link = pageUrl('pesanan.html', { t: o.token }), top = dlg.open ? dlg.scrollTop : 0;
  const docUrl = r => pageUrl('dokumen.html', r ? { t: o.token, r } : { t: o.token });
  const sent = o.delivery !== 'pending' ? `\nPenghantaran: ${deliveryStages(o)[o.delivery]}${o.tracking ? ` (No. tracking: ${o.tracking})` : ''}` : '';
  show(html`${head(`${o.code} ${o.name}`)}
    <div class="two"><label>Status tempahan ${picker(o, 'status', LABEL, 'Status')}</label><label>${o.address ? 'Penghantaran' : 'Ambil sendiri'} ${picker(o, 'delivery', deliveryStages(o), 'Penghantaran')}</label></div>
    <p>Pembeli: ${o.name}, ${o.phone}\n${o.method}</p>${o.address && html`<p class="notice"><b>Hantar kepada:</b>\n${deliverTo(o)}</p>`}
    ${o.custom && html`<p class="notice"><b>Kek lain diminta:</b> ${o.custom}\nMasukkan harganya di bawah “Caj lain”.</p>`}${o.note && html`<p class="notice"><b>Catatan:</b> ${o.note}</p>`}
    <ul class="lines plain">${o.items.map(i => html`<li><div><b>${i.qty} × ${i.name}</b> <span class="muted">${i.variant}</span>${i.picks.length > 0 && html`<small>${i.picks.join(', ')}</small>`}</div><span>${rm(i.price * i.qty)}</span></li>`)}</ul>
    <h3>Invois ${o.invoice_no && html`<i class="tag good">${o.invoice_no}</i>`}</h3><form id="charges" data-id="${o.id}"><p class="courier">${o.address ? 'Courier pilihan pelanggan' : 'Penerimaan'}: <b>${shipping(o)[0][1]}</b></p>
      <div class="two"><label>${o.address ? 'Tarikh pos' : 'Tarikh ambil'} <input name="ship_date" type="date" value="${o.ship_date ?? ''}"></label>${o.address && html`<label>No. tracking (jika ada) <input name="tracking" maxlength="60" value="${o.tracking}"></label>`}</div>
      <label>Pos dan packaging (RM) <input name="postage" inputmode="decimal" value="${money(o.postage)}"></label>
      <div class="lab">Caj lain atau diskaun <small>Guna tanda tolak untuk diskaun, contohnya -10</small></div><div id="extras">${o.extras.map(x => extraRow(x))}</div>
      <p class="row"><button type="button" class="btn ghost" data-a="addrow">Tambah baris</button>${o.invoice_no || o.status === 'cancelled' ? html`<button class="btn">Simpan</button>` : html`<button class="btn ghost">Simpan</button><button class="btn" name="issue">Simpan dan buat invois</button>`}</p></form>
    <p class="total"><span>Jumlah</span><strong>${rm(o.total)}</strong></p><p class="total sub"><span>Telah dibayar</span><span>${rm(o.paid)}</span></p><p class="total sub"><span>Baki</span><b>${rm(due)}</b></p>
    ${o.invoice_no && html`${due > 0 && !db.settings.bank_no && !db.settings.qr && html`<p class="notice">No. akaun dan QR belum diisi, jadi invois ini belum tunjuk cara bayaran. Isi di <a href="#settings" data-a="close">Tetapan</a>.</p>`}
      <p class="row" id="sendinvoice"><a class="btn" target="_blank" rel="noreferrer" href="${whatsapp(o.phone, invoiceText(o, docUrl()))}">Hantar invois ke WhatsApp</a><a class="btn ghost" target="_blank" href="${docUrl()}">Lihat invois</a></p><p class="muted" id="unsaved" hidden>Tekan Simpan dahulu supaya invois ikut perubahan ini.</p>`}
    <h3>Bayaran dan resit ${paidTag(o)}</h3>${o.payments.map(p => html`<div class="pay-row ${p.voided ? 'void' : ''}"><span><b>${rm(p.amount)}</b> ${p.method}<small>${date(p.paid_on)} · ${p.receipt_no}${p.voided && ' · dibatalkan'}</small></span>
      ${!p.voided && html`<span class="row"><a class="btn ghost" target="_blank" href="${docUrl(p.id)}">Resit</a><a class="btn ghost" target="_blank" rel="noreferrer" href="${whatsapp(o.phone, `Salam ${o.name}, terima kasih. Bayaran ${rm(p.amount)} telah diterima. Resit ${p.receipt_no}:\n${docUrl(p.id)}`)}">WhatsApp</a><button class="link" data-a="void" data-id="${p.id}">Batal resit</button></span>`}</div>`)}
    ${due > 0 && o.status !== 'cancelled' && html`<form id="pay" data-id="${o.id}"><div class="three"><label>Jumlah (RM) <input name="amount" inputmode="decimal" required value="${money(due)}"></label>
      <label>Cara bayaran <select name="method"><option>Pindahan bank</option><option>DuitNow QR</option><option>Tunai</option></select></label><label>Tarikh <input name="paid_on" type="date" required value="${today()}"></label></div><button class="btn">Sahkan bayaran dan buat resit</button></form>`}
    <h3>Maklumkan pelanggan</h3><p class="row"><a class="btn ghost" target="_blank" rel="noreferrer" href="${whatsapp(o.phone, `Salam ${o.name}, status tempahan ${o.code}: ${STATUS[o.status]}.${sent}\n${link}`)}">Hantar status melalui WhatsApp</a></p>`);
  dlg.scrollTo(0, top);
}

// ---------- customers ----------
const customers = () => html`<h1>Pelanggan</h1><p class="muted">Setiap pelanggan yang mendaftar, bersama alamat simpanan mereka. Tekan bilangan tempahan untuk melihat tempahannya.</p>
  ${db.customers.length ? html`<div class="cakelist">${[...db.customers].sort((a, b) => !!b.reset_at - !!a.reset_at).map(c => { const own = live().filter(o => c.order_ids.includes(o.id));
    return html`<div class="cust"><span class="grow"><b>${c.name}</b><small>${c.phone} · ${c.email}</small>${c.reset_at && html`<small class="asks">Minta kata laluan baharu</small>`}</span><span class="right"><button class="link" data-a="ordersof" data-email="${c.email}">${own.length} tempahan</button><small>${rm(own.reduce((s, o) => s + o.total, 0))}</small></span>
      <a class="btn ghost" target="_blank" rel="noreferrer" href="${whatsapp(c.phone, `Salam ${c.name}, `)}">WhatsApp</a>
      <button class="btn ${c.reset_at ? '' : 'ghost'}" data-a="resetlink" data-email="${c.email}">Reset kata laluan</button>
      ${c.recipients.length > 0 && html`<details><summary>${c.recipients.length} alamat simpanan</summary>${c.recipients.map(r => html`<p class="pre"><b>${r.label}</b>\n${r.name}, ${r.phone}\n${r.address}</p>`)}</details>`}</div>`; })}</div>` : html`<p class="empty">Belum ada pelanggan yang mendaftar.</p>`}`;

// ---------- baking list ----------
const LOAVES = 5; // one whole cake is cut into five loaves
function baking() {
  const todo = db.orders.filter(o => shows.open(o) && o.delivery === 'pending'), m = new Map(), combo = new Map();
  const add = (map, key, name, size, n) => { const r = map.get(key) ?? { key, name, have: db.baked[key] ?? 0 }; r[size] = (r[size] ?? 0) + n; map.set(key, r); };
  let fromStock = 0;
  for (const o of todo) for (const i of o.items) { if (i.stocked) fromStock += i.qty; else if (i.picks.length) i.picks.forEach(p => add(combo, `s:${p}`, p, 'Loaf', i.qty)); else add(m, `p${i.product_id}`, i.name, i.variant, i.qty); }
  const cakes = bakeable(); // baked already, though nobody ordered them yet
  for (const key of Object.keys(db.baked)) { const map = key[0] === 's' ? combo : m; if (!map.has(key)) map.set(key, { key, name: cakes.get(key) ?? 'Kek yang telah dipadam', have: db.baked[key] }); }
  const all = [...m.values(), ...combo.values()], sizes = ['Whole', 'Loaf', ...new Set([...m.values()].flatMap(Object.keys).filter(k => !['Whole', 'Loaf', 'key', 'name', 'have'].includes(k)))], custom = todo.filter(o => o.custom);
  const left = r => (r.Whole ?? 0) * LOAVES + (r.Loaf ?? 0) - r.have, bake = r => Math.max(0, Math.ceil(left(r) / LOAVES)), spare = r => bake(r) * LOAVES - left(r), sum = f => all.reduce((t, r) => t + f(r), 0);
  const table = (map, cols, title) => html`<table class="bake"><thead><tr><th>${title}</th>${cols.map(s => html`<th>${s}</th>`)}<th>Bakar</th></tr></thead><tbody>${[...map.values()].sort((a, b) => a.name.localeCompare(b.name)).map(r => html`<tr><td>${r.name}${r.have > 0 && html`<small class="have">Siap: ${amountOf(r.have)}</small>`}<button class="link" data-a="bake" data-key="${r.key}" data-n="${bake(r) || ''}" aria-label="Catat ${r.name} yang siap">Catat siap</button></td>${cols.map(s => html`<td>${r[s] ?? '–'}</td>`)}
      <td><b>${bake(r) ? `${bake(r)} biji` : 'Cukup'}</b>${spare(r) > 0 && html`<small>lebih ${spare(r)} loaf</small>`}</td></tr>`)}</tbody></table>`;
  return html`<div class="head"><h1>Senarai bakar</h1><button class="btn" data-a="bake">Catat kek siap</button></div><p class="muted">Semua kek dalam ${todo.length} tempahan yang belum selesai dan belum dihantar. 1 biji kek = ${LOAVES} loaf.${fromStock > 0 && ` Tidak termasuk ${fromStock} kek yang diambil daripada stok sedia ada.`}</p>
    ${all.length > 0 && html`<div class="bakesum"><p><b>${sum(bake)}</b> biji lagi perlu dibakar</p><p><b>${sum(r => r.Whole ?? 0)}</b> Whole perlu disediakan</p><p><b>${sum(r => r.Loaf ?? 0)}</b> Loaf perlu disediakan</p></div>`}
    ${!all.length && !custom.length && html`<p class="empty">Tiada kek untuk dibakar sekarang.</p>`}
    ${m.size > 0 && table(m, sizes, 'Kek')}
    ${combo.size > 0 && html`<h2>Untuk set kombo</h2>${table(combo, ['Loaf'], 'Perisa')}`}
    ${custom.length > 0 && html`<h2>Permintaan khas</h2><p class="muted">Belum termasuk dalam kiraan di atas.</p><ul>${custom.map(o => html`<li>${o.code} ${o.name}: ${o.custom}</li>`)}</ul>`}`;
}
/** Everything that can be baked: key to name. */
const bakeable = () => new Map(db.products.flatMap(p => (p.pick_count ? p.pick_options.map(x => [`s:${x}`, x]) : [[`p${p.id}`, p.name]])));
const amountOf = n => [Math.floor(n / LOAVES) && `${Math.floor(n / LOAVES)} biji`, n % LOAVES && `${n % LOAVES} loaf`].filter(Boolean).join(' + ') || 'tiada';
function openBake(key = '', n = '') {
  const cakes = [...bakeable()], part = (title, c) => html`<optgroup label="${title}">${cakes.filter(([k]) => k[0] === c).map(([k, v]) => html`<option value="${k}" ${k === key ? 'selected' : ''}>${v}</option>`)}</optgroup>`;
  show(html`${head('Catat kek siap')}<form id="bake"><label>Kek <select name="key" required><option value="">Pilih kek</option>${part('Kek', 'p')}${part('Perisa set kombo', 's')}</select></label>
    <p>Ada sekarang: <b data-out="have"></b></p><label>Baru siap dibakar (biji) <input name="n" inputmode="numeric" value="${n}"></label><button class="btn big">Tambah</button></form>
    <details><summary>Betulkan jumlah yang ada</summary><form id="fixbake"><p class="muted">Guna jika tersilap, atau jika ada kek yang rosak atau dijual di luar sistem.</p><div class="two"><label>Biji <input name="whole" inputmode="numeric"></label><label>Loaf <input name="loaf" inputmode="numeric"></label></div><button class="btn ghost">Simpan jumlah</button></form></details>`);
  showHave();
}
function showHave() {
  const n = db.baked[$('#bake [name=key]').value] ?? 0, f = $('#fixbake').elements;
  $('[data-out=have]').textContent = amountOf(n); f.whole.value = Math.floor(n / LOAVES); f.loaf.value = n % LOAVES;
}
const count = (v, label) => { const n = Number(v.trim() || 0); if (!Number.isInteger(n) || n < 0) throw new Error(`${label}: masukkan nombor bulat, contohnya 4.`); return n; };

// ---------- cakes ----------
const editKey = (p, v, field) => JSON.stringify([p.id, v.name, field]);
const priceInput = (p, v, field, label, value) => { const k = editKey(p, v, field);
  return html`<label>${label} <input data-edit="${k}" inputmode="${field === 'price' ? 'decimal' : 'numeric'}" aria-label="${label} ${p.name} ${v.name}" value="${edits.get(k)?.value ?? value}" ${field === 'stock' ? html`placeholder="–"` : ''} class="${edits.has(k) ? 'changed' : ''}"></label>`; };
function stockTotals() {
  const t = new Map();
  for (const p of db.products) for (const v of p.variants) if (v.stock != null) t.set(v.name, (t.get(v.name) ?? 0) + v.stock);
  return t.size > 0 && html`<div class="stats">${[...t].map(([n, q]) => html`<div><small>Stok ${n}</small><b>${q}</b></div>`)}</div>`;
}
const cakes = () => html`<div class="head"><h1>Kek, harga & stok</h1><span class="row"><button class="btn" data-a="cake">Tambah kek</button><button class="btn ghost" data-a="cat">Tambah kategori</button></span></div>
  <p class="muted">Taip harga atau stok baharu bagi setiap kek, kemudian tekan Simpan. Kosongkan stok jika kek dibuat ikut tempahan. Stok ditolak sendiri bila pelanggan menempah, dan 0 bermaksud habis. Kek yang ditanda Tiada tidak dipaparkan kepada pelanggan.</p>
  ${stockTotals()}
  ${db.categories.map(c => html`<section><div class="head"><h2>${c.name}</h2><button class="link" data-a="cat" data-id="${c.id}">Edit kategori</button></div>
    <div class="cakelist">${db.products.filter(p => p.category_id === c.id).map(p => html`<div>${p.image ? html`<img src="${p.image}" alt="">` : html`<span class="noimg"></span>`}<span><b>${p.name}</b></span>
      <select class="pick avail-${p.available ? 'yes' : 'no'}" data-avail="${p.id}" aria-label="Ada atau tiada: ${p.name}"><option value="1">Ada</option><option value="" ${p.available ? '' : 'selected'}>Tiada (sembunyi)</option></select>
      <button class="btn ghost" data-a="cake" data-id="${p.id}">Edit</button><button class="link danger" data-a="delcake" data-id="${p.id}" aria-label="Padam ${p.name}">Padam</button>
      <div class="prices">${p.variants.map(v => html`<div><b>${v.name}</b>${priceInput(p, v, 'price', 'Harga (RM)', money(v.price))}${priceInput(p, v, 'stock', 'Stok', v.stock ?? '')}</div>`)}</div></div>`)}</div></section>`)}
  <p id="savebar" ${edits.size ? '' : 'hidden'}><button class="link" data-a="undoprices">Batal</button><button class="btn" data-a="saveprices">Simpan harga dan stok (<span>${edits.size}</span>)</button></p>`;
const sizeRow = (v = { name: '', price: '' }) => html`<div class="pair" data-stock="${v.stock ?? ''}"><input name="vn" aria-label="Saiz" placeholder="Saiz, contoh: Whole" value="${v.name}" maxlength="40"><input name="vp" aria-label="Harga RM" inputmode="decimal" placeholder="0.00" value="${v.price === '' ? '' : money(v.price)}"><button type="button" class="x" data-a="rmrow" aria-label="Buang">×</button></div>`;
function editCake(id) {
  const p = db.products.find(x => x.id === id) ?? { name: '', flavour: '', image: '', variants: [{ name: 'Whole', price: '' }, { name: 'Loaf', price: '' }], pick_count: 0, pick_options: [], available: true };
  show(html`${head(id ? 'Edit kek' : 'Tambah kek')}<form id="cake" data-id="${id ?? ''}">
    <label>Nama kek <input name="name" required maxlength="100" value="${p.name}"></label><label>Perisa atau keterangan <textarea name="flavour" rows="2" maxlength="300">${p.flavour}</textarea></label>
    <label>Kategori <select name="category_id">${db.categories.map(c => html`<option value="${c.id}" ${c.id === p.category_id ? 'selected' : ''}>${c.name}</option>`)}</select></label>
    <div class="lab">Saiz dan harga (RM)</div><div id="sizes">${p.variants.map(v => sizeRow(v))}</div><p><button type="button" class="btn ghost" data-a="addsize">Tambah saiz</button></p>
    <label>Gambar ${p.image && html`<img class="thumb" src="${p.image}" alt="Gambar sekarang">`}<input name="photo" type="file" accept="image/*"></label>
    <details ${p.pick_count ? 'open' : ''}><summary>Ini set kombo</summary><label>Berapa perisa yang pelanggan pilih <input name="pick_count" type="number" min="0" max="50" value="${p.pick_count}"><small>Guna 0 untuk kek biasa</small></label>
      <label>Pilihan perisa, satu setiap baris <textarea name="pick_options" rows="8">${p.pick_options.join('\n')}</textarea></label></details>
    <button class="btn">Simpan kek</button></form>`);
}
function editCat(id) {
  const c = db.categories.find(x => x.id === id) ?? { name: '', note: '' };
  show(html`${head(id ? 'Edit kategori' : 'Tambah kategori')}<form id="cat" data-id="${id ?? ''}"><label>Nama <input name="name" required maxlength="80" value="${c.name}"></label>
    <label>Keterangan <textarea name="note" rows="3" maxlength="500">${c.note}</textarea></label><p class="row"><button class="btn">Simpan kategori</button>${id && html`<button type="button" class="link danger" data-a="delcat" data-id="${id}">Padam kategori</button>`}</p></form>`);
}

// ---------- recipes ----------
const recipes = () => html`<div class="head"><h1>Resipi</h1><span class="row"><button class="btn" data-a="pdf">Tambah dari PDF</button><button class="btn ghost" data-a="editrecipe">Taip resipi</button></span></div><p class="muted">Simpanan peribadi anda. Pelanggan tidak dapat melihatnya.</p>
  ${db.recipes.length ? html`<div class="cakelist">${db.recipes.map(r => { const p = db.products.find(x => x.id === r.product_id);
    return html`<div>${p?.image ? html`<img src="${p.image}" alt="">` : html`<span class="noimg"></span>`}<span><b>${r.name}</b>${p && p.name !== r.name && html`<small>${p.name}</small>`}</span><button class="btn ghost" data-a="recipe" data-id="${r.id}">Buka</button></div>`; })}</div>`
    : html`<p class="empty">Belum ada resipi. Tambah dari PDF, atau taip sendiri.</p>`}`;
function openRecipe(id) {
  const r = db.recipes.find(x => x.id === id), part = (t, v) => v && html`<h3>${t}</h3><p>${v}</p>`;
  show(html`${head(r.name)}${part('Bahan', r.ingredients)}${part('Cara buat', r.steps)}${part('Nota', r.note)}
    <p class="row">${r.ingredients && html`<button class="btn" data-a="fromrecipe" data-id="${id}">Kira kos resipi ini</button>`}<button class="btn ghost" data-a="editrecipe" data-id="${id}">Edit</button>${r.file && html`<button class="btn ghost" data-a="openpdf" data-file="${r.file}">Buka PDF asal</button>`}<button class="link danger" data-a="delrecipe" data-id="${id}">Padam resipi</button></p>`);
}
let pdf = null; // the PDF being added: { file, path, found }
function addPdf() {
  pdf = null;
  show(html`${head('Tambah resipi dari PDF')}<p>Pilih fail PDF. Sistem akan baca nama kek, bahan dan cara buat. Satu fail boleh mengandungi banyak resipi.</p>
    <label>Fail PDF <input type="file" id="pdffile" accept="application/pdf,.pdf"><small>PDF itu juga disimpan, dan hanya anda boleh membukanya.</small></label><div id="found" aria-live="polite"></div>`);
}
async function readPdf(file) {
  if (file.size > 20e6) throw new Error('PDF ini terlalu besar. Maksimum 20 MB.');
  put($('#found'), html`<p class="muted">Membaca PDF…</p>`);
  let found;
  try { found = await (await import('./pdfrecipe.js')).readRecipes(file); } catch (e) { put($('#found'), ''); throw e; }
  if (!$('#pdffile')) return; // closed meanwhile
  pdf = { file, found };
  if (found.length < 2) return editRecipe(undefined, found[0] ?? { name: file.name.replace(/\.pdf$/i, ''), ingredients: '', steps: '', note: '' }, found.length
    ? 'Semak dahulu sebelum simpan. Pembahagian bahan dan cara buat mungkin perlu dibetulkan.' : 'PDF ini ialah gambar atau scan, jadi tulisannya tidak dapat dibaca. Anda masih boleh simpan PDF ini, dan taip bahan jika perlu.');
  put($('#found'), html`<form id="many"><h3>${found.length} resipi dijumpai</h3><p class="muted">Buang tanda pada resipi yang tidak mahu disimpan. Tekan nama untuk melihat isinya.</p>
    ${found.map((r, i) => html`<div class="found"><input type="checkbox" name="pick" value="${i}" checked aria-label="Simpan ${r.name}"><details><summary>${r.name}</summary><h3>Bahan</h3><p>${r.ingredients || '(tidak dijumpai)'}</p><h3>Cara buat</h3><p>${r.steps || '(tidak dijumpai)'}</p>${r.note && html`<h3>Nota</h3><p>${r.note}</p>`}</details></div>`)}
    <button class="btn big">Simpan resipi yang ditanda</button></form>`);
}
/** Stores the chosen PDF once, even if saving the recipe has to be tried again. */
const pdfPath = async () => (pdf ? (pdf.path ??= await uploadPdf(pdf.file)) : undefined);
function editRecipe(id, start, message) {
  if (!start) pdf = null;
  const r = db.recipes.find(x => x.id === id) ?? start ?? { name: '', ingredients: '', steps: '', note: '' };
  show(html`${head(id ? 'Edit resipi' : 'Tambah resipi')}${message && html`<p class="notice">${message}</p>`}<form id="recipe" data-id="${id ?? ''}"><label>Nama resipi <input name="name" required maxlength="100" value="${r.name}"></label>
    <label>Untuk kek (jika ada) <select name="product_id">${productOptions(r.product_id)}</select></label>
    <label>Bahan <textarea name="ingredients" rows="9" maxlength="10000" placeholder="Satu bahan setiap baris">${r.ingredients}</textarea></label><label>Cara buat <textarea name="steps" rows="9" maxlength="20000">${r.steps}</textarea></label>
    <label>Nota <textarea name="note" rows="3" maxlength="5000" placeholder="Contoh: suhu oven, masa, tip">${r.note}</textarea></label><button class="btn">Simpan resipi</button></form>`);
}

// ---------- report ----------
let ryear = null, range = null; // the year shown, and the dates of a season: { name, from, to }
const MONTHS = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];
const monthName = m => `${MONTHS[+m.slice(5) - 1]} ${m.slice(0, 4)}`;
const COLS = [['orders', 'Tempahan'], ['cakes', 'Jualan kek'], ['postage', 'Pos'], ['charges', 'Caj lain'], ['discounts', 'Diskaun'], ['total', 'Jumlah'], ['paid', 'Sudah dibayar'], ['balance', 'Belum dibayar'], ['cost', 'Anggaran kos kek'], ['profit', 'Anggaran untung']];
const cell = (k, v) => (k === 'orders' ? v : rm(v));
const costNote = t => t.uncosted > 0 && html`<p class="notice">${rm(t.uncosted)} jualan kek belum ada kiraan kos di <a href="#costs">Kira kos</a>, jadi untung sebenar lebih rendah daripada anggaran ini.</p>`;
function report() {
  const costOf = costBook(db), ys = years(db.orders);
  if (!ys.includes(ryear)) ryear = ys[0];
  const rows = byMonth(db.orders, costOf, ryear), year = totals(db.orders, costOf, d => d.startsWith(ryear));
  const season = range && totals(db.orders, costOf, d => d >= range.from && d <= range.to);
  return html`<div class="head"><h1>Laporan</h1><label class="inline">Tahun <select id="ryear">${ys.map(y => html`<option ${y === ryear ? 'selected' : ''}>${y}</option>`)}</select></label></div>
    <p class="muted">Tempahan dikira ikut bulan ia dibuat, dan tempahan batal tidak dikira. Diskaun dan caj lain datang daripada ruangan "Caj lain atau diskaun" dalam setiap tempahan. Untung = jumlah − pos − anggaran kos kek, kerana pos dibayar kepada kurier.</p>
    <div class="stats">${[['total', `Jumlah jualan ${ryear}`], ['paid', 'Sudah dibayar'], ['balance', 'Belum dibayar'], ['profit', 'Anggaran untung']].map(([k, l]) => html`<div><small>${l}</small><b>${rm(year[k])}</b></div>`)}</div>${costNote(year)}
    ${rows.length ? html`<div class="scroll"><table class="report"><thead><tr><th>Bulan</th>${COLS.map(([, l]) => html`<th>${l}</th>`)}</tr></thead><tbody>
      ${rows.map(m => html`<tr><td>${monthName(m.month)}</td>${COLS.map(([k]) => html`<td>${cell(k, m[k])}</td>`)}</tr>`)}
      <tr class="sum"><td>Jumlah ${ryear}</td>${COLS.map(([k]) => html`<td>${cell(k, year[k])}</td>`)}</tr></tbody></table></div>`
      : html`<p class="empty">Belum ada tempahan pada ${ryear}.</p>`}
    <h2>Ikut musim</h2><p class="muted">Pilih tarikh mula dan akhir musim, contohnya tempahan Aidilfitri.</p>
    <form id="range" class="row filters"><label>Nama <input name="name" maxlength="60" placeholder="Contoh: Aidilfitri 2027" value="${range?.name ?? ''}"></label><label>Dari <input name="from" type="date" required value="${range?.from ?? ''}"></label><label>Hingga <input name="to" type="date" required value="${range?.to ?? ''}"></label><button class="btn">Kira</button></form>
    ${season && html`<section class="panel"><h3>${range.name || `${date(range.from)} hingga ${date(range.to)}`}</h3>${season.orders
      ? html`<ul class="lines">${COLS.map(([k, l]) => html`<li><span>${l}</span><span>${cell(k, season[k])}</span></li>`)}</ul>${costNote(season)}`
      : html`<p class="empty">Tiada tempahan dalam tempoh ini.</p>`}</section>`}`;
}

// ---------- costs ----------
const ingredient = id => db.ingredients.find(i => i.id === id);
const lineCost = (id, qty) => { const i = ingredient(id); return i && qty > 0 ? i.price * qty / i.size : 0; };
const itemsCost = items => Math.round(items.reduce((s, x) => s + lineCost(x.ingredient_id, x.qty), 0));
const percent = (profit, cost) => +(profit / cost * 100).toFixed(1);
const priced = (cost, markup) => Math.round(cost * (1 + markup / 100));
const isBase = id => !!ingredient(id)?.base;
const unpriced = items => [...new Set(items.map(x => ingredient(x.ingredient_id)).filter(i => i && !i.price).map(i => i.name))].join(', ');
/** What a handy amount costs, such as "100 g = RM0.36". */
const example = (price, size, unit) => { const n = ['g', 'ml'].includes(unit) ? 100 : 1; return `${n} ${unit} = ${rm(Math.round(price * n / size))}`; };
function costs() {
  return html`<div class="head"><h1>Kira kos</h1><button class="btn" data-a="costing" ${db.ingredients.length ? '' : 'disabled'}>Kira kos kek</button></div><p class="muted">Bahan + upah + utiliti = kos. Kos + peratus keuntungan = harga jualan. Pelanggan tidak dapat melihatnya.</p>
    ${db.costings.length ? html`<div class="grid costgrid">${db.costings.map(c => { const b = itemsCost(c.items), t = b + c.labour + c.utility, price = c.markup == null ? c.price : priced(t, c.markup), u = price - t, base = itemsCost(c.items.filter(x => isBase(x.ingredient_id)));
      return html`<article class="panel"><h3>${c.name}</h3><ul class="lines"><li><span>1. Bahan<small>Asas ${rm(base)} + khas ${rm(b - base)}</small></span><span>${rm(b)}</span></li><li><span>2. Upah</span><span>${rm(c.labour)}</span></li><li><span>3. Utiliti</span><span>${rm(c.utility)}</span></li><li><b>Jumlah kos</b><b>${rm(t)}</b></li>
        <li class="${u < 0 ? 'loss' : 'gain'}"><span>${u < 0 ? 'Rugi' : `Keuntungan${t ? ` ${percent(u, t)}%` : ''}`}</span><b>${rm(Math.abs(u))}</b></li></ul>${unpriced(c.items) && html`<p class="danger">Harga belum diisi: ${unpriced(c.items)}</p>`}<p class="total"><span>Harga jualan</span><strong>${rm(price)}</strong></p>
        <p class="row"><button class="btn ghost" data-a="costing" data-id="${c.id}">Edit</button><button class="btn ghost" data-a="costing" data-copy="${c.id}">Salin</button><button class="link danger" data-a="delcosting" data-id="${c.id}">Padam</button></p></article>`; })}</div>`
      : html`<p class="empty">${db.ingredients.length ? 'Belum ada kiraan. Tekan “Kira kos kek”, atau buka resipi dan tekan “Kira kos resipi ini”.' : 'Mula dengan memasukkan bahan dan harganya di bawah.'}</p>`}
    <form id="defaults" class="panel"><h2>Nilai biasa</h2><p class="muted">Isi sekali sahaja. Nilai ini masuk sendiri dalam setiap kiraan baharu, dan boleh diubah untuk kek tertentu.</p>
      <div class="three">${[['labour', 'Upah (RM)', money(db.defaults.labour)], ['utility', 'Utiliti (RM)', money(db.defaults.utility)], ['markup', 'Keuntungan (%)', db.defaults.markup]].map(([n, l, v]) => html`<label>${l} <input name="${n}" inputmode="decimal" value="${+v ? v : ''}" placeholder="0"></label>`)}</div><button class="btn ghost">Simpan nilai biasa</button></form>
    <div class="head"><h2>Senarai bahan</h2><button class="btn ${db.ingredients.length ? 'ghost' : ''}" data-a="ingredient">Tambah bahan</button></div>
    <p class="muted">Bila harga bahan berubah, tukar di sini sekali sahaja. Semua kiraan akan dikemas kini.</p>
    ${db.ingredients.length > 0 && html`<div class="cakelist">${db.ingredients.map(i => html`<div><span class="grow"><b>${i.name}</b><small>${i.price ? `${rm(i.price)} untuk ${i.size} ${i.unit} · ${example(i.price, i.size, i.unit)}` : html`<span class="danger">Harga belum diisi</span>`}${i.base && ` · Bahan asas${i.base_qty > 0 ? `, biasanya ${i.base_qty} ${i.unit}` : ''}`}</small></span><button class="btn ghost" data-a="ingredient" data-id="${i.id}">Edit</button></div>`)}</div>`}`;
}
function editIngredient(id) {
  const i = ingredient(id) ?? { name: '', price: '', size: '', unit: 'g', base: false, base_qty: 0 };
  show(html`${head(id ? 'Edit bahan' : 'Tambah bahan')}<form id="ingredient" data-id="${id ?? ''}"><label>Nama bahan <input name="name" required maxlength="80" value="${i.name}" placeholder="Contoh: Butter, telur, kotak kek"></label>
    <div class="three"><label>Harga beli (RM) <input name="price" required inputmode="decimal" value="${i.price === '' ? '' : money(i.price)}"></label><label>Untuk berapa banyak <input name="size" required inputmode="decimal" value="${i.size}"></label>
      <label>Unit <select name="unit">${UNIT_NAMES.map(u => html`<option ${u === i.unit ? 'selected' : ''}>${u}</option>`)}</select></label></div><p class="muted">Contoh: gula sekilo ialah 1 kg. Telur sepapan ialah 30 biji.</p><p data-out="unit"></p>
    <label class="check"><input type="checkbox" name="base" ${i.base ? 'checked' : ''}> Bahan asas (ada dalam semua kek)</label>
    <label>Kuantiti biasa untuk sebiji kek (g, ml atau biji) <input name="base_qty" inputmode="decimal" value="${i.base_qty || ''}"><small>Kosongkan jika kuantitinya lain untuk setiap kek, contohnya telur. Anda isi semasa mengira kos kek itu.</small></label>
    <p class="row"><button class="btn">Simpan bahan</button>${id && html`<button type="button" class="link danger" data-a="delingredient" data-id="${id}">Padam bahan</button>`}</p></form>`);
  unitCost();
}
/** Reads the ingredient form; kilograms and litres are stored as grams and millilitres. */
function pack(f) {
  const u = f.elements.unit.value, big = { kg: 'g', liter: 'ml' }[u];
  return { size: quantity(f.elements.size.value) * (big ? 1000 : 1), unit: big ?? u };
}
function unitCost() { const f = $('#ingredient'), { size, unit } = pack(f), price = safe(f.elements.price.value); $('[data-out=unit]', f).textContent = price && size > 0 ? `Jadi ${example(price, size, unit)}.` : ''; }
const UNIT_NAMES = ['g', 'kg', 'ml', 'liter', 'biji', 'keping', 'paket', 'sudu'];
/** Recipe to cost, step 1: match every recipe line to an ingredient. New ingredients can be priced on the spot. */
function fromRecipe(id) {
  const r = db.recipes.find(x => x.id === id), lines = r.ingredients.split('\n').map(readLine).filter(Boolean);
  const row = l => { const found = findIngredient(l.name, db.ingredients), pick = found && worthCounting(l) ? found.id : worthCounting(l) ? 'new' : '', unit = l.unit;
    return html`<div class="match" data-line="${JSON.stringify(l)}"><b>${l.text}</b><div class="pair"><select name="mi" aria-label="Bahan untuk ${l.text}"><option value="">Jangan kira</option><option value="new" ${pick === 'new' ? 'selected' : ''}>+ Bahan baharu</option>${db.ingredients.map(i => html`<option value="${i.id}" ${i.id === pick ? 'selected' : ''}>${i.name}</option>`)}</select>
      <input name="mq" aria-label="Kuantiti ${l.text}" inputmode="decimal"><span class="unit"></span><button type="button" class="x" data-a="rmmatch" aria-label="Buang ${l.text}">×</button></div><small data-out="mnote"></small><small class="asks" data-out="mdup"></small>
      <div class="newitem"><label>Nama bahan <input name="mname" maxlength="80" value="${l.name}"></label><div class="three"><label>Harga beli (RM) <input name="mprice" inputmode="decimal" placeholder="0.00"></label><label>Untuk berapa banyak <input name="msize" inputmode="decimal" value="${['g', 'ml'].includes(unit) ? '' : 1}"></label><label>Unit <select name="munit">${UNIT_NAMES.map(u => html`<option ${u === unit ? 'selected' : ''}>${u}</option>`)}</select></label></div></div></div>`; };
  const all = lines.map(l => [l, findIngredient(l.name, db.ingredients)]), counted = all.filter(([l]) => worthCounting(l)), place = new Map(counted.map(([, i], n) => [i, n]).reverse());
  // A name with no amount is only a caption when the same ingredient is listed properly elsewhere. Repeats sit next to each other.
  const rows = all.filter(([l, i]) => worthCounting(l) || !i || !place.has(i)).sort((a, b) => (place.get(a[1]) ?? 0) - (place.get(b[1]) ?? 0)), group = (title, hint, list) => list.length > 0 && html`<h3>${title}</h3><p class="muted">${hint}</p>${list.map(([l]) => row(l))}`;
  const same = db.costings.find(c => c.name === r.name);
  show(html`${head('Kira kos dari resipi')}<p><b>${r.name}</b></p>${same && html`<p class="notice">Kiraan “${same.name}” sudah ada. Bahannya akan diganti dengan bahan resipi ini. Upah, utiliti dan keuntungan dikekalkan.</p>`}
    <form id="match" data-id="${id}" novalidate>${group('Belum ada dalam Senarai bahan', 'Isi harga beli sekali sahaja. Boleh juga dikosongkan dahulu, atau pilih bahan yang sudah ada.', rows.filter(([l, i]) => !i && worthCounting(l)))}
    ${group('Sudah dikenali', 'Semak bahan dan kuantitinya.', rows.filter(([l, i]) => i && worthCounting(l)))}
    ${group('Tidak dikira', 'Tiada kuantiti, atau kosnya kecil seperti pewarna. Pilih bahan jika mahu dikira.', rows.filter(([l]) => !worthCounting(l)))}
    ${lines.length ? html`<button class="btn big">Teruskan ke kiraan kos</button>` : html`<p class="empty">Tiada bahan dalam resipi ini.</p>`}</form>`);
  $$('.match').forEach(m => rematch(m, true));
}
/** Points out an ingredient that appears more than once, since some recipes repeat a line as an explanation. */
function markRepeats() {
  const first = new Map();
  for (const m of $$('.match')) {
    const v = $('[name=mi]', m).value, name = v === 'new' ? $('[name=mname]', m).value.trim() : ingredient(+v)?.name, key = name?.toLowerCase(), above = first.get(key);
    $('[data-out=mdup]', m).textContent = key && above ? `${name} sudah ada di atas (${$('[name=mq]', above).value || '?'} ${$('.unit', above).textContent}). Tekan × jika berulang. Jika tidak, kuantitinya dicampur.` : '';
    if (key && !above) first.set(key, m);
  }
}
/** Refreshes one recipe line after its ingredient is chosen. */
function rematch(m, fill) {
  const l = JSON.parse(m.dataset.line), v = $('[name=mi]', m).value, i = ingredient(+v), unit = i?.unit ?? { kg: 'g', liter: 'ml' }[$('[name=munit]', m).value] ?? $('[name=munit]', m).value, qty = amountIn(l, unit);
  $('.newitem', m).hidden = v !== 'new'; $('[name=mq]', m).hidden = !v; $('.unit', m).textContent = v ? unit : '';
  if (fill) $('[name=mq]', m).value = qty ?? '';
  $('[data-out=mnote]', m).textContent = !v ? '' : l.qty && qty == null ? `Resipi tulis ${l.qty} ${l.unit}. Isi berapa ${unit}.` : l.note ? `Anggaran: ${l.note}. Betulkan jika perlu.` : '';
  markRepeats();
}
/** Step 2: save the new ingredients, then open the cost form with everything filled in. */
async function useMatches(f) {
  const r = db.recipes.find(x => x.id === +f.dataset.id), used = $$('.match', f).filter(m => $('[name=mi]', m).value), val = (m, n) => $(`[name=${n}]`, m).value, total = new Map();
  if (!used.length) throw new Error('Pilih sekurang-kurangnya satu bahan.');
  const stop = (m, n, msg) => { $(`[name=${n}]`, m).focus(); throw new Error(msg); };
  for (const m of used) { // check everything first, so nothing is half saved
    const name = val(m, 'mi') === 'new' ? val(m, 'mname').trim() : ingredient(+val(m, 'mi')).name;
    if (!name) stop(m, 'mname', 'Isi nama bahan.');
    if (!(quantity(val(m, 'mq')) > 0)) stop(m, 'mq', `Isi kuantiti untuk ${name}, atau pilih “Jangan kira”.`);
    if (val(m, 'mi') === 'new' && amount(val(m, 'mprice'), name) > 0 && !(quantity(val(m, 'msize')) > 0)) stop(m, 'msize', `Harga ${name} itu untuk berapa banyak? Contohnya 1 kg.`);
  }
  for (const m of used) {
    let id = +val(m, 'mi');
    if (!id) {
      const name = val(m, 'mname').trim(), u = val(m, 'munit'), big = { kg: 'g', liter: 'ml' }[u], unit = big ?? u, old = new Set(db.ingredients.map(i => i.id));
      const twin = db.ingredients.find(i => i.name.toLowerCase() === name.toLowerCase() && i.unit === unit); // the same new ingredient twice in one recipe
      if (twin) id = twin.id;
      else { setData(await call('admin_save_ingredient', { id: null, name, unit, price: amount(val(m, 'mprice'), name), size: (quantity(val(m, 'msize')) || 1) * (big ? 1000 : 1), base: false, base_qty: 0 })); id = db.ingredients.find(i => !old.has(i.id)).id; }
      const s = $('[name=mi]', m); s.add(new Option(name, id)); s.value = id; rematch(m); // if a later one fails, this one is not added again
    }
    total.set(id, (total.get(id) ?? 0) + quantity(val(m, 'mq')));
  }
  const same = db.costings.find(c => c.name === r.name);
  editCosting(same?.id, undefined, { name: r.name, product_id: r.product_id ?? same?.product_id ?? null, items: [...total].map(([ingredient_id, qty]) => ({ ingredient_id, qty: +qty.toFixed(2) })) });
}
const itemRow = (base, x = { ingredient_id: null, qty: '' }) => html`<div class="pair item"><select name="ii" aria-label="Bahan"><option value="">Pilih bahan</option>${db.ingredients.filter(i => isBase(i.id) === base).map(i => html`<option value="${i.id}" ${i.id === x.ingredient_id ? 'selected' : ''}>${i.name}</option>`)}</select>
  <input name="iq" aria-label="Kuantiti" inputmode="decimal" value="${x.qty}"><span class="unit"></span><output></output><button type="button" class="x" data-a="rmrow" aria-label="Buang">×</button></div>`;
function editCosting(id, copy, recipe) {
  const from = db.costings.find(x => x.id === (id ?? copy));
  const c = from ? { ...from, name: id ? from.name : `${from.name} (salinan)` } : { name: '', product_id: null, ...db.defaults, price: 0, items: db.ingredients.filter(i => i.base).map(i => ({ ingredient_id: i.id, qty: i.base_qty || '' })) };
  if (recipe) Object.assign(c, recipe);
  const rmField = (n, l, v) => html`<label>${l} <input name="${n}" inputmode="decimal" value="${v ? money(v) : ''}" placeholder="0.00"></label>`;
  show(html`${head(id ? 'Edit kiraan kos' : 'Kira kos kek')}<form id="costing" data-id="${id ?? ''}" data-by="${c.markup == null ? 'price' : 'markup'}">
    ${!from && !recipe && db.recipes.some(r => r.ingredients) && html`<label>Ambil bahan dari resipi (jika ada) <select id="pickrecipe"><option value="">Isi sendiri</option>${db.recipes.filter(r => r.ingredients).map(r => html`<option value="${r.id}">${r.name}</option>`)}</select></label>`}
    <div class="two"><label>Kek <select name="product_id">${productOptions(c.product_id)}</select></label><label>Nama kiraan <input name="name" required maxlength="100" value="${c.name}" placeholder="Contoh: Sicily Whole"></label></div>
    <h3>1. Bahan</h3>${[[true, 'Bahan asas', 'Sama untuk semua kek. Ubah kuantiti jika perlu.'], [false, 'Bahan khas', 'Hanya untuk kek ini.']].map(([base, title, hint]) => html`<div class="lab">${title} <small>${hint}</small></div>
      <div id="items-${base ? 'base' : 'own'}">${c.items.filter(x => isBase(x.ingredient_id) === base).map(x => itemRow(base, x))}</div>
      ${db.ingredients.some(i => isBase(i.id) === base) ? html`<p><button type="button" class="btn ghost" data-a="additem" data-base="${base ? 1 : ''}">Tambah ${title.toLowerCase()}</button></p>` : html`<p class="muted">Belum ada ${title.toLowerCase()} dalam Senarai bahan.</p>`}`)}<p class="total sub"><span>Jumlah bahan</span><b data-out="items"></b></p><p class="danger" data-out="warn"></p>
    <div class="two"><div><h3>2. Upah</h3>${rmField('labour', 'Upah (RM)', c.labour)}</div><div><h3>3. Utiliti</h3>${rmField('utility', 'Elektrik, gas, air (RM)', c.utility)}</div></div>
    <p class="total"><span>Jumlah kos</span><strong data-out="cost"></strong></p>
    <h3>Keuntungan dan harga jualan</h3><p class="muted">Taip peratus keuntungan dan harga jualan dikira sendiri. Atau taip harga jualan untuk lihat peratusnya.</p>
    <div class="two"><label>Keuntungan (%) <input name="markup" inputmode="decimal" value="${c.markup || ''}" placeholder="0"></label>${rmField('price', 'Harga jualan (RM)', c.price)}</div><p data-out="profit"></p><p class="muted" data-out="shop"></p>
    <button class="btn big">Simpan kiraan</button></form>`);
  recount();
}
const safe = v => toSen(v || '0') || 0;
const items = () => $$('.item').map(r => ({ ingredient_id: +$('[name=ii]', r).value || null, qty: quantity($('[name=iq]', r).value) }));
/** Recalculates the open cost form. Whichever of percentage or price was typed last stays fixed. */
function recount() {
  const f = $('#costing'), e = f.elements, out = (k, v) => { $(`[data-out=${k}]`, f).textContent = v; }, all = items();
  $$('.item').forEach((r, n) => { $('.unit', r).textContent = ingredient(all[n].ingredient_id)?.unit ?? ''; $('output', r).textContent = rm(Math.round(lineCost(all[n].ingredient_id, all[n].qty))); });
  const b = itemsCost(all), cost = b + safe(e.labour.value) + safe(e.utility.value);
  if (f.dataset.by === 'price') e.markup.value = safe(e.price.value) && cost ? percent(safe(e.price.value) - cost, cost) : '';
  else e.price.value = money(priced(cost, quantity(e.markup.value) || 0));
  const profit = safe(e.price.value) - cost, p = db.products.find(x => x.id === +e.product_id.value);
  out('warn', unpriced(all) && `Harga belum diisi dalam Senarai bahan: ${unpriced(all)}.`); out('items', rm(b)); out('cost', rm(cost)); out('profit', profit < 0 ? `Rugi ${rm(-profit)}. Harga jualan lebih rendah daripada kos.` : `Untung ${rm(profit)}.`);
  out('shop', p ? `Harga di kedai sekarang: ${p.variants.map(v => `${v.name} ${rm(v.price)}`).join(', ')}.` : '');
  $('[data-out=profit]', f).classList.toggle('danger', profit < 0);
}

// ---------- settings ----------
const methodRow = (m = { name: '', address: true }) => html`<div class="pair"><input name="mn" aria-label="Kaedah" value="${m.name}" maxlength="100" placeholder="Contoh: Pos: J&T"><label class="check"><input type="checkbox" name="ma" ${m.address ? 'checked' : ''}> Perlu alamat</label><button type="button" class="x" data-a="rmrow" aria-label="Buang">×</button></div>`;
function settings() {
  const s = db.settings, f = (n, l, extra = '') => html`<label>${l} <input name="${n}" value="${s[n] ?? ''}" ${extra}></label>`;
  return html`<h1>Tetapan</h1><form id="settings"><section class="panel"><h2>Tempahan</h2><label class="check"><input type="checkbox" name="open" ${s.open ? 'checked' : ''}> Kedai dibuka untuk tempahan</label>
    <label>Hari terakhir menempah (jika ada) <input type="date" name="closes_on" value="${s.closes_on}"></label>${f('title', 'Tajuk, contohnya Tempahan Aidilfitri 2027')}
    <label>Pengumuman untuk pelanggan, contohnya tarikh pos <textarea name="notice" rows="5">${s.notice}</textarea></label>
    <div class="lab">Kaedah penghantaran dan ambil sendiri</div><div id="methods">${s.methods.map(m => methodRow(m))}</div><button type="button" class="btn ghost" data-a="addmethod">Tambah kaedah</button></section>
    <section class="panel"><h2>Maklumat invois dan resit</h2>${f('business', 'Nama perniagaan', 'required')}${f('phone', 'No. WhatsApp', 'required')}${f('email', 'Emel (jika ada)')}
    <label>Alamat perniagaan (jika ada) <textarea name="address" rows="2">${s.address}</textarea></label>
    ${f('invoice_note', 'Ayat penutup')}</section>
    <section class="panel"><h2>Bayaran</h2><p class="muted">Dipaparkan pada invois dan halaman tempahan pelanggan, selagi belum dibayar penuh.</p>
      <div class="two">${f('bank_name', 'Nama bank', 'maxlength="60" placeholder="Contoh: Maybank"')}${f('bank_no', 'Nombor akaun', 'maxlength="40" inputmode="numeric"')}</div>${f('bank_holder', 'Nama pemegang akaun', 'maxlength="100"')}
      <label>Gambar QR <input type="file" name="qrfile" accept="image/*"><small>Potong gambar supaya QR sahaja kelihatan. Semak nama pada QR selepas simpan.</small></label>
      ${s.qr && html`<img class="qr" src="${s.qr}" alt="QR sekarang"><label class="check"><input type="checkbox" name="noqr"> Buang QR ini</label>`}
      <label>Nota bayaran (jika ada) <textarea name="bank" rows="2" maxlength="500" placeholder="Contoh: Hantar resit di WhatsApp selepas bayar">${s.bank}</textarea></label></section>
    <button class="btn big">Simpan tetapan</button></form>`;
}

// ---------- events ----------
const rows = (root, a, b) => $$('.pair', root).map(r => [$(`[name=${a}]`, r), $(`[name=${b}]`, r)]).filter(([x, y]) => x.value.trim() || (y.type !== 'checkbox' && y.value.trim()));
const append = (sel, row) => $(sel).insertAdjacentHTML('beforeend', row);
const idOf = b => (b.dataset.id ? +b.dataset.id : undefined);
const remove = (fn, question, done) => async b => { if (!confirm(question)) return; setData(await call(fn, { id: idOf(b) })); dlg.close(); toast(done); };
const actions = {
  forgot: async () => {
    const email = $('#login [name=email]');
    if (!email.reportValidity()) return;
    await sendAdminReset(email.value); toast('Jika emel itu berdaftar, pautan akan sampai sebentar lagi. Semak Spam juga.');
  },
  resetlink: async b => {
    const c = db.customers.find(x => x.email === b.dataset.email), url = await resetLink(c.email);
    const subject = `Kata laluan baharu: ${db.settings.business}`, msg = `Salam ${c.name}, ini pautan untuk tetapkan kata laluan baharu akaun ${db.settings.business} anda:\n${url}\n\nPautan ini sah selama 1 jam dan boleh digunakan sekali sahaja.`;
    c.reset_at = null; render();
    show(html`${head('Hantar pautan reset')}<p>Mesej sudah siap. Hantar kepada <b>${c.name}</b> sahaja:</p>
      <p class="row"><a class="btn" target="_blank" rel="noreferrer" href="${whatsapp(c.phone, msg)}">WhatsApp ${c.phone}</a><a class="btn ghost" href="mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(msg)}">Emel ${c.email}</a></p>
      <p class="pre notice" id="resetmsg">${msg}</p><button class="link" data-a="copyreset">Salin mesej</button>`);
  },
  copyreset: async () => { try { await navigator.clipboard.writeText($('#resetmsg').textContent); } catch { throw new Error('Tidak dapat disalin. Tekan lama pada mesej itu.'); } toast('Mesej disalin'); },
  close: () => dlg.close(), signout: async () => { await signOut(); location.reload(); },
  reload: () => start(),
  ordersof: b => { const c = db.customers.find(x => x.email === b.dataset.email); search = c.name; only = c.order_ids; filter = 'all'; location.hash = 'orders'; },
  rmmatch: b => { b.closest('.match').remove(); markRepeats(); },
  rmrow: b => { const f = b.form; b.closest('.pair').remove(); if ($('#costing')) recount(); if (f?.id === 'charges') unsaved(); },
  addrow: () => append('#extras', extraRow()), addsize: () => append('#sizes', sizeRow()), addmethod: () => append('#methods', methodRow()), additem: b => { const base = !!b.dataset.base; append(base ? '#items-base' : '#items-own', itemRow(base)); recount(); },
  void: async b => { if (!confirm('Batalkan resit ini? Jumlahnya akan dikira belum dibayar semula. Nombor resit kekal dalam rekod.')) return; const o = await call('admin_void_payment', { payment_id: idOf(b) }); setOrder(o); openOrder(o.id); },
  undoprices: () => { edits.clear(); render(); },
  saveprices: async () => {
    const changes = [...edits].map(([k, { value, was }]) => { const [product_id, variant, field] = JSON.parse(k), name = `${db.products.find(p => p.id === product_id)?.name} (${variant})`;
      if (field === 'price') { if (!value.trim()) throw new Error(`Masukkan harga untuk ${name}.`); return { product_id, variant, price: amount(value, name) }; }
      if (!/^\d{0,4}$/.test(value.trim())) throw new Error(`Stok ${name}: masukkan nombor bulat seperti 5, atau kosongkan.`);
      return { product_id, variant, stock: value.trim() === '' ? null : +value, was }; });
    try { const next = await call('admin_save_prices', { changes }); edits.clear(); setData(next); toast('Harga dan stok disimpan'); }
    catch (e) { // show the latest stock next to what was typed, so it can be checked and saved again
      db = await call('admin_load').catch(() => db);
      for (const [k, x] of edits) { const [id, variant, field] = JSON.parse(k), v = db.products.find(p => p.id === id)?.variants.find(y => y.name === variant); if (!v) edits.delete(k); else if (field === 'stock' && (v.stock ?? null) !== x.was) edits.delete(k); }
      render(); throw e;
    }
  },
  cake: b => editCake(idOf(b)), cat: b => editCat(idOf(b)), recipe: b => openRecipe(idOf(b)), editrecipe: b => editRecipe(idOf(b)), ingredient: b => editIngredient(idOf(b)),
  bake: b => openBake(b.dataset.key, b.dataset.n),
  fromrecipe: b => fromRecipe(idOf(b)),
  costing: b => editCosting(idOf(b), b.dataset.copy && +b.dataset.copy),
  delcake: b => remove('admin_delete_product', `Padam ${db.products.find(p => p.id === idOf(b)).name} dari kedai? Tempahan lama, resipi dan kiraan kos tidak terjejas.`, 'Kek telah dipadam')(b),
  delcat: remove('admin_delete_category', 'Padam kategori ini?', 'Kategori telah dipadam'),
  pdf: () => addPdf(),
  openpdf: async b => { const w = open('', '_blank'); try { const url = await pdfUrl(b.dataset.file); if (w) w.location = url; else location.href = url; } catch (e) { w?.close(); throw e; } }, // opened first, or phones block it
  delrecipe: async b => {
    const { file } = db.recipes.find(r => r.id === idOf(b));
    await remove('admin_delete_recipe', 'Padam resipi ini? Resipi yang dipadam tidak boleh dikembalikan.', 'Resipi telah dipadam')(b);
    if (file && !db.recipes.some(r => r.file === file)) await removePdf(file); // the last recipe from that PDF
  },
  delingredient: remove('admin_delete_ingredient', 'Padam bahan ini?', 'Bahan telah dipadam'),
  delcosting: remove('admin_delete_costing', 'Padam kiraan ini?', 'Kiraan telah dipadam'),
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (b) return busy(b, async () => actions[b.dataset.a](b));
  const row = e.target.closest('[data-open]');
  if (row && !e.target.closest('select')) openOrder(+row.dataset.open);
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'pdffile' && t.files[0]) busy(t, () => readPdf(t.files[0]));
  if (t.id === 'pickrecipe') { if (t.value) fromRecipe(+t.value); return; }
  if (t.name === 'mi' || t.name === 'munit') rematch(t.closest('.match'), true);
  if (t.form?.id === 'bake' && t.name === 'key') showHave();
  if (t.id === 'filter') { filter = t.value; list(); }
  if (t.id === 'ryear') { ryear = t.value; render(); }
  if (t.dataset.set) busy(t, async () => { const id = +t.dataset.id; try { setOrder(await call('admin_update_order', { id, [t.dataset.set]: t.value })); db = await call('admin_load'); render(); /* stock and baked cakes may have changed */ toast(t.dataset.set === 'status' ? 'Status disimpan' : 'Penghantaran disimpan'); } catch (err) { render(); throw err; } finally { if (dlg.open) openOrder(id); } });
  if (t.dataset.avail) busy(t, async () => { const p = db.products.find(x => x.id === +t.dataset.avail); try { setData(await call('admin_save_product', { ...p, available: !!t.value })); toast(`${p.name}: ${t.value ? 'Ada' : 'Tiada'}`); } catch (err) { render(); throw err; } });
  if (t.form?.id === 'costing' && t.name === 'product_id') { // start from the shop's own name
    const p = db.products.find(x => x.id === +t.value), e2 = t.form.elements;
    if (p && !e2.name.value.trim()) e2.name.value = `${p.name} ${p.variants[0].name}`;
    recount();
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.edit) {
    const [id, variant, field] = JSON.parse(t.dataset.edit), v = db.products.find(p => p.id === id).variants.find(x => x.name === variant);
    if (t.value === (field === 'price' ? money(v.price) : String(v.stock ?? ''))) edits.delete(t.dataset.edit); else edits.set(t.dataset.edit, { value: t.value, was: edits.get(t.dataset.edit)?.was ?? v.stock ?? null });
    t.classList.toggle('changed', edits.has(t.dataset.edit)); $('#savebar').hidden = !edits.size; $('#savebar span').textContent = edits.size;
  }
  if (t.form?.id === 'charges') unsaved();
  if (t.id === 'search') { search = t.value; only = null; list(); }
  if (t.form?.id === 'match') markRepeats();
  if (t.form?.id === 'ingredient') unitCost();
  if (t.form?.id === 'costing') { if (['markup', 'price'].includes(t.name)) t.form.dataset.by = t.name; recount(); }
});
const text = (f, ...names) => Object.fromEntries(names.map(n => [n, f.elements[n].value.trim()]));
const formId = f => (f.dataset.id ? +f.dataset.id : null);
const forms = {
  range: f => { const e = f.elements; if (e.from.value > e.to.value) throw new Error('Tarikh "Dari" mesti sebelum tarikh "Hingga".'); range = { name: e.name.value.trim(), from: e.from.value, to: e.to.value }; render(); },
  login: async f => { await signIn(f.elements.email.value, f.elements.password.value); await start(); },
  charges: async (f, by) => {
    if (by?.name === 'issue' && f.elements.tracking && !toSen(f.elements.postage.value) && !confirm('Kos pos dan packaging masih RM0. Buat invois juga?')) return;
    let o = await call('admin_update_order', { id: +f.dataset.id, ship_date: f.elements.ship_date.value, ...(f.elements.tracking ? text(f, 'tracking') : {}), postage: amount(f.elements.postage.value, 'Pos'),
      extras: rows(f, 'xl', 'xa').map(([l, a]) => ({ label: l.value, amount: amount(a.value, l.value || 'Caj') })) });
    setOrder(o);
    if (by?.name === 'issue') { o = await call('admin_issue_invoice', { id: o.id }); setOrder(o); }
    openOrder(o.id); toast(by?.name === 'issue' ? `Invois ${o.invoice_no} telah dibuat` : 'Disimpan');
  },
  bake: async f => {
    const key = f.elements.key.value, n = count(f.elements.n.value, 'Bilangan'); if (!key) throw new Error('Pilih kek dahulu.'); if (!n) throw new Error('Isi berapa biji yang siap dibakar.');
    setData({ baked: await call('admin_bake', { key, add: n * LOAVES }) }); dlg.close(); toast(`${n} biji ${bakeable().get(key)} dicatat`);
  },
  fixbake: async f => {
    const key = $('#bake [name=key]').value; if (!key) throw new Error('Pilih kek dahulu.');
    setData({ baked: await call('admin_bake', { key, loaves: count(f.elements.whole.value, 'Biji') * LOAVES + count(f.elements.loaf.value, 'Loaf') }) }); dlg.close(); toast('Jumlah dibetulkan');
  },
  pay: async f => { const o = await call('admin_add_payment', { id: +f.dataset.id, amount: amount(f.elements.amount.value, 'Jumlah'), method: f.elements.method.value, paid_on: f.elements.paid_on.value }); setOrder(o); openOrder(o.id); toast(`Resit ${o.payments.at(-1).receipt_no} telah dibuat`); },
  cake: async f => {
    const e = f.elements, id = formId(f), old = db.products.find(p => p.id === id);
    const p = { id, name: e.name.value, flavour: e.flavour.value, category_id: +e.category_id.value, available: old?.available ?? true, image: old?.image ?? '',
      variants: rows($('#sizes'), 'vn', 'vp').map(([n, v]) => { if (!v.value.trim()) throw new Error(`Masukkan harga untuk ${n.value || 'setiap saiz'}.`); const { stock } = n.closest('.pair').dataset; return { name: n.value.trim(), price: amount(v.value, n.value), stock: stock ? +stock : null }; }),
      pick_count: +e.pick_count.value, pick_options: [...new Set(e.pick_options.value.split('\n').map(x => x.trim()).filter(Boolean))] };
    if (e.photo.files[0]) p.image = await uploadPhoto(e.photo.files[0]);
    setData(await call('admin_save_product', p)); dlg.close(); toast('Kek disimpan');
  },
  cat: async f => { setData(await call('admin_save_category', { id: formId(f), ...text(f, 'name', 'note') })); dlg.close(); toast('Kategori disimpan'); },
  many: async f => {
    const picked = $$('[name=pick]:checked', f).map(x => pdf.found[x.value]);
    if (!picked.length) throw new Error('Tandakan sekurang-kurangnya satu resipi.');
    const file = await pdfPath();
    setData(await call('admin_add_recipes', { recipes: picked.map(r => ({ ...r, name: r.name || 'Resipi tanpa nama', file })) })); dlg.close(); toast(`${picked.length} resipi disimpan`);
  },
  recipe: async f => { const file = await pdfPath(); setData(await call('admin_save_recipe', { file, id: formId(f), product_id: +f.elements.product_id.value || null, ...text(f, 'name', 'ingredients', 'steps', 'note') })); dlg.close(); toast('Resipi disimpan'); },
  ingredient: async f => {
    const e = f.elements, { size, unit } = pack(f), base_qty = quantity(e.base_qty.value);
    if (!(size > 0)) throw new Error('Untuk berapa banyak: masukkan nombor seperti 1.');
    if (!(base_qty >= 0)) throw new Error('Kuantiti biasa: masukkan nombor seperti 250, atau kosongkan.');
    setData(await call('admin_save_ingredient', { id: formId(f), ...text(f, 'name'), price: amount(e.price.value, 'Harga'), size, unit, base: e.base.checked, base_qty })); dlg.close(); toast('Bahan disimpan');
  },
  defaults: async f => {
    const markup = quantity(f.elements.markup.value); if (!(markup >= 0)) throw new Error('Keuntungan: masukkan nombor seperti 40.');
    setData(await call('admin_save_defaults', { labour: amount(f.elements.labour.value, 'Upah'), utility: amount(f.elements.utility.value, 'Utiliti'), markup })); toast('Nilai biasa disimpan');
  },
  match: f => useMatches(f),
  costing: async f => {
    const e = f.elements, used = $$('.item').map((r, n) => [r, items()[n]]).filter(([r, x]) => x.ingredient_id || $('[name=iq]', r).value.trim()).map(([, x]) => x);
    for (const x of used) { if (!x.ingredient_id) throw new Error('Pilih bahan untuk setiap baris.'); if (!(x.qty > 0)) throw new Error(`Masukkan kuantiti untuk ${ingredient(x.ingredient_id).name}, atau buang baris itu.`); }
    const markup = f.dataset.by === 'price' ? null : quantity(e.markup.value);
    if (markup != null && !(markup >= 0)) throw new Error('Peratus keuntungan: masukkan nombor seperti 40.');
    setData(await call('admin_save_costing', { markup, id: formId(f), product_id: +e.product_id.value || null, ...text(f, 'name'), items: used, labour: amount(e.labour.value, 'Upah'), utility: amount(e.utility.value, 'Utiliti'), price: amount(e.price.value, 'Harga jualan') }));
    dlg.close(); toast('Kiraan disimpan'); if (tab() !== 'costs') location.hash = 'costs';
  },
  settings: async f => { const d = Object.fromEntries(new FormData(f)); delete d.mn; delete d.ma; delete d.qrfile; delete d.noqr;
    const photo = f.elements.qrfile.files[0]; if (photo) d.qr = await uploadPhoto(photo, 1600); else if (f.elements.noqr?.checked) d.qr = '';
    setData(await call('admin_save_settings', { ...db.settings, ...d, open: f.elements.open.checked, methods: rows($('#methods'), 'mn', 'ma').map(([n, a]) => ({ name: n.value.trim(), address: a.checked })) })); toast('Tetapan disimpan'); },
};
document.addEventListener('submit', e => { e.preventDefault(); busy(e.submitter, () => forms[e.target.id](e.target, e.submitter)); });
addEventListener('hashchange', () => { if (db) render(); });
// Look for new orders each minute, unless something is being edited.
setInterval(async () => {
  if (!db || dlg.open || ['settings', 'costs'].includes(tab()) || document.hidden) return;
  try { const next = await call('admin_load'); if (dlg.open || ['settings', 'costs'].includes(tab()) || ['SELECT', 'INPUT'].includes(document.activeElement?.tagName)) return;
    db = next; render(); if (db.orders.length > known) toast('Ada tempahan baharu'); known = db.orders.length; } catch { /* try again next minute */ }
}, 60000);
start();
