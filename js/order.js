import { call, myAccount, signOut } from './store.js';
import { html, $, $$, put, rm, date, today, toast, busy, pageUrl, whatsapp } from './common.js';
import { authPanel, profileForm, recipientFields, accountForms } from './account.js';

const DRAFT = 'dmayra-draft';
const app = $('#app');
let cat, me = null, mode = 'login', draft = { qty: {}, combos: [], other: [], form: {} }, picks = {}, attempt = null;
try { draft = { ...draft, ...JSON.parse(localStorage.getItem(DRAFT)) }; } catch { /* start fresh */ }
const remember = () => { try { localStorage.setItem(DRAFT, JSON.stringify(draft)); } catch { /* private mode */ } };
const product = id => cat.products.find(p => p.id === id);
const key = (p, v) => `${p.id}|${v.name}`;

/** The basket, checked against the current menu. */
function lines() {
  const out = [];
  for (const p of cat.products.filter(p => p.available && !p.pick_count))
    for (const v of p.variants) if (draft.qty[key(p, v)]) out.push({ p, v, qty: draft.qty[key(p, v)], picks: [] });
  draft.combos.forEach((c, i) => {
    const p = product(c.id), v = p?.variants.find(v => v.name === c.variant);
    if (p?.available && v && c.picks.length === p.pick_count && c.picks.every(x => p.pick_options.includes(x))) out.push({ p, v, qty: c.qty, picks: c.picks, combo: i });
  });
  return out;
}
/** How many more of this size can be added. Sizes without a stock number are made to order. */
const inBasket = (p, v) => (p.pick_count ? draft.combos.filter(c => c.id === p.id && c.variant === v.name).reduce((s, c) => s + c.qty, 0) : draft.qty[key(p, v)] ?? 0);
const left = (p, v) => (v.stock ?? 9999) - inBasket(p, v);
/** Trims a saved basket that asks for more than is left. */
function fitStock() {
  for (const p of cat.products) for (const v of p.variants) {
    let over = -left(p, v);
    if (over <= 0) continue;
    if (!p.pick_count) draft.qty[key(p, v)] -= over;
    else for (const c of draft.combos.filter(c => c.id === p.id && c.variant === v.name).reverse()) { const cut = Math.min(over, c.qty); c.qty -= cut; over -= cut; }
  }
  draft.combos = draft.combos.filter(c => c.qty > 0);
}
/** Cakes asked for that are not on the menu: whole or half only, priced later by the owner. */
const OTHER_SIZES = ['Whole', 'Half'], MAX_OTHER = 5;
const others = () => draft.other.filter(x => x.name.trim());
const otherText = () => others().map(x => `${x.qty} × ${x.name.trim()} (${x.size})`).join(', ');
function renderOther() {
  const rows = draft.other.length ? draft.other : [{ name: '', size: '', qty: 1 }];
  put($('#other'), html`<h2>Kek lain</h2><p class="lead">Nak kek yang tiada dalam senarai di atas? Tulis di sini. Saiz Whole atau Half sahaja, dan harganya akan kami maklumkan.</p>
    ${rows.map((x, i) => html`<div class="otherrow" data-i="${i}"><label class="name">Nama kek <input name="oname" maxlength="60" placeholder="Contoh: Lapis Evergreen" value="${x.name}"></label>
      <label>Saiz <select name="osize"><option value="">Pilih</option>${OTHER_SIZES.map(s => html`<option ${s === x.size ? 'selected' : ''}>${s}</option>`)}</select></label>
      <label>Kuantiti <input name="oqty" type="number" inputmode="numeric" min="1" max="99" value="${x.qty}"></label>
      <button type="button" class="x" data-other="drop" aria-label="Buang ${x.name || 'baris ini'}">×</button></div>`)}
    ${rows.length < MAX_OTHER && html`<button type="button" class="btn ghost" data-other="add">Tambah satu lagi</button>`}`);
}
const readOther = () => {
  const val = (r, n) => r.querySelector(`[name=${n}]`).value;
  draft.other = $$('.otherrow').map(r => ({ name: val(r, 'oname'), size: val(r, 'osize'), qty: Math.min(99, Math.max(1, parseInt(val(r, 'oqty'), 10) || 1)) }));
  remember();
};
const stockNote = v => (v.stock === 0 ? html`<small class="soldout">Habis</small>` : v.stock <= 5 && v.stock != null && html`<small>Tinggal ${v.stock}</small>`);
const total = () => lines().reduce((s, l) => s + l.v.price * l.qty, 0);
const stepper = (attrs, qty, label, more) => html`<span class="step"><button type="button" data-d="-1" ${attrs} aria-label="Kurangkan ${label}" ${qty ? '' : 'disabled'}>−</button><output>${qty}</output><button type="button" data-d="1" ${attrs} aria-label="Tambah ${label}" ${more > 0 ? '' : 'disabled'}>+</button></span>`;
const raw = s => html([s]);

const card = p => html`<article class="cake ${p.pick_count ? 'combo' : ''}">
  ${p.image ? html`<img src="${p.image}" alt="${p.name}" loading="lazy">` : html`<div class="noimg"></div>`}
  <div class="info"><h3>${p.name}</h3><p>${p.flavour}</p>
  ${p.pick_count ? comboForm(p) : p.variants.map(v => html`<div class="size">
    <span>${v.name}${stockNote(v)}</span><b>${rm(v.price)}</b>${stepper(raw(`data-q="${p.id}" data-v="${p.variants.indexOf(v)}"`), draft.qty[key(p, v)] ?? 0, `${p.name} ${v.name}`, left(p, v))}</div>`)}
  </div></article>`;

function comboForm(p) {
  const chosen = picks[p.id] ?? [], full = chosen.length === p.pick_count;
  return html`<fieldset><legend>Pilih ${p.pick_count} jenis <b>(${chosen.length}/${p.pick_count})</b></legend><div class="chips">
    ${p.pick_options.map((o, i) => html`<label><input type="checkbox" data-pick="${p.id}" value="${i}" ${chosen.includes(o) ? 'checked' : ''} ${full && !chosen.includes(o) ? 'disabled' : ''}><span>${o}</span></label>`)}</div></fieldset>
    ${p.variants.map((v, i) => html`<button type="button" class="btn" data-combo="${p.id}" data-v="${i}" ${left(p, v) > 0 ? '' : 'disabled'}>Tambah ${p.variants.length > 1 ? v.name : 'set'} · ${rm(v.price)}</button>${stockNote(v)}`)}
    ${chosen.length > 0 && html`<p class="picknote" role="status">${pickNote(p)} <button type="button" class="link" data-clear="${p.id}">Kosongkan pilihan</button></p>`}`;
}
/** What the customer still has to do before the chosen flavours become a set in the basket. */
function pickNote(p) {
  const n = (picks[p.id] ?? []).length;
  if (!p.variants.some(v => left(p, v) > 0)) return `Stok ${p.name} tidak cukup untuk set ini. Sila kosongkan pilihan.`;
  return n === p.pick_count ? `${n} jenis sudah dipilih. Tekan "Tambah" untuk masukkan ke tempahan.`
    : `${p.name} mesti ${p.pick_count} jenis. Anda baru pilih ${n}, sila pilih ${p.pick_count - n} lagi.`;
}

function summary() {
  const ls = lines(), more = others();
  put($('#basket'), html`<h2>Tempahan anda</h2>
    ${ls.length || more.length ? html`<ul class="lines">${ls.map(l => html`<li><div><b>${l.p.name}</b> <span class="muted">${l.v.name}</span>${l.picks.length > 0 && html`<small>${l.picks.join(', ')}</small>`}</div>
      <span>${rm(l.v.price * l.qty)}</span>${stepper(raw(l.combo === undefined ? `data-q="${l.p.id}" data-v="${l.p.variants.indexOf(l.v)}"` : `data-c="${l.combo}"`), l.qty, l.p.name, left(l.p, l.v))}</li>`)}
      ${more.map(x => html`<li><div><b>${x.name}</b> <span class="muted">${x.size || 'pilih saiz'} × ${x.qty}</span></div><small>Harga akan dimaklumkan</small></li>`)}</ul>`
      : html`<p class="muted">Belum ada kek dipilih. Tekan + pada saiz kek yang anda mahu.</p>`}
    <p class="total"><span>Jumlah</span><strong>${rm(total())}</strong></p>
    <p class="muted">Kos pos dan packaging tidak termasuk. Kami akan maklumkan kemudian.</p>`);
  const n = ls.reduce((s, l) => s + l.qty, 0) + more.reduce((s, x) => s + x.qty, 0);
  put($('#bar'), html`<span>${n ? `${n} item` : 'Jumlah'} <strong>${rm(total())}</strong></span><a class="btn" href="#borang">Isi maklumat</a>`);
  if ($('#send')) $('#send').textContent = `Hantar tempahan · ${rm(total())}`;
}
function renderCakes() {
  put($('#cakes'), cat.categories.map(c => { const ps = cat.products.filter(p => p.category_id === c.id && p.available);
    return ps.length > 0 && html`<section><h2>${c.name}</h2><p class="lead">${c.note}</p><div class="grid">${ps.map(card)}</div></section>`; }));
}
function needAddress() {
  const m = cat.settings.methods.find(m => m.name === $('#f').elements.method.value);
  const fresh = $('#f').elements.to.value === 'new';
  // A disabled group is neither required nor sent.
  $('#addr').hidden = $('#addr').disabled = !m?.address;
  $('#newaddr').hidden = $('#newaddr').disabled = !fresh;
  const save = $('#f').elements.save.checked; $('#f').elements.label.disabled = !save; $('#f').elements.label.closest('label').hidden = !save;
}
/** The last part of the page: log in, or fill in the order. */
function renderForm() {
  const s = cat.settings;
  if (!me?.profile) return put($('#place'), me ? profileForm() : authPanel(mode, s.phone));
  const saved = me.recipients, first = saved.length ? {} : { ...me.profile, label: 'Rumah saya' };
  put($('#place'), html`<form id="f"><h2 id="borang">Maklumat tempahan</h2>
    <p>Pembeli: <b>${me.profile.name}</b>, ${me.profile.phone} · <a href="akaun.html">Tukar</a> · <button type="button" class="link" id="out">Log keluar</button></p>
    <label>Kaedah penerimaan <select name="method" required><option value="">Pilih satu</option>${s.methods.map(m => html`<option>${m.name}</option>`)}</select></label>
    <fieldset id="addr"><legend>Hantar kepada siapa?</legend><div class="people">${saved.map((r, i) => html`<label><input type="radio" name="to" value="${r.id}" ${i ? '' : 'checked'}><span><b>${r.label}</b><small>${`${r.name}, ${r.phone}\n${r.address}`}</small></span></label>`)}
      <label><input type="radio" name="to" value="new" ${saved.length ? '' : 'checked'}><span><b>Alamat baharu</b><small>Untuk diri sendiri, keluarga atau kawan</small></span></label></div>
      <fieldset id="newaddr">${recipientFields(first, 'to_')}<label class="check"><input type="checkbox" name="save" checked> Simpan untuk tempahan akan datang</label></fieldset>
      <small>Jika ada lebih daripada satu alamat, hantar satu tempahan bagi setiap alamat.</small></fieldset>
    <label>Catatan (jika ada) <textarea name="note" rows="2" maxlength="500" placeholder="Contoh: Whole kek tetapi potong 4"></textarea></label>
    <button class="btn big" id="send"></button></form>`);
  const e = $('#f').elements;
  for (const [k, v] of Object.entries(draft.form)) if (e[k] && k !== 'save' && (k !== 'to' || v === 'new' || saved.some(r => r.id === +v))) e[k].value = v;
  needAddress(); summary();
}
function refresh(focus) { // redraw, then put keyboard focus back where it was
  remember(); renderCakes(); summary();
  if (focus) { const el = $(focus); (el?.disabled ? $(focus.replace('"-1"', '"1"')) : el)?.focus({ preventScroll: true }); }
}

function render() {
  fitStock();
  const s = cat.settings, closed = !s.open || (s.closes_on && today() > s.closes_on);
  document.title = `${s.business}: ${s.title}`;
  put($('#head'), html`<p class="acct"><a href="akaun.html">${me ? 'Akaun saya' : 'Log masuk / Daftar'}</a></p><h1><img src="images/logo.svg" width="650" height="647" alt="${s.business}"></h1><p>${s.title}</p>${s.closes_on && !closed && html`<p class="closes">Tempahan ditutup pada ${date(s.closes_on)}</p>`}`);
  if (closed) return put(app, html`<section class="panel"><h2>Tempahan telah ditutup</h2><p>${s.notice}</p><p>Ada pertanyaan? <a href="${whatsapp(s.phone, 'Salam, saya ingin bertanya tentang kek lapis.')}">WhatsApp ${s.phone}</a></p></section>`);
  put(app, html`${s.notice && html`<section class="panel notice">${s.notice}</section>`}
    <section class="sizes"><figure><img src="images/saiz-whole.jpg" alt=""><figcaption><b>Whole</b> Sebiji kek penuh</figcaption></figure><figure><img src="images/saiz-loaf.jpg" alt=""><figcaption><b>Loaf</b> 1/5 daripada Whole</figcaption></figure></section>
    <div class="cols"><div><div id="cakes"></div><section id="other"></section></div><aside id="basket" class="panel" aria-live="polite"></aside></div>
    <section id="place" class="panel"></section>
    <footer class="muted">Pertanyaan: <a href="${whatsapp(s.phone, 'Salam, saya ingin bertanya tentang kek lapis.')}">WhatsApp ${s.phone}</a></footer><div id="bar"></div>`);
  renderCakes(); renderOther(); summary(); renderForm();
}

app.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = Number(b.dataset.d);
  if (b.dataset.mode) { mode = b.dataset.mode; renderForm(); }
  if (b.id === 'out') busy(b, async () => { await signOut(); me = null; draft.form = {}; remember(); render(); $('#place').scrollIntoView();
  });
  if (b.dataset.q) {
    const p = product(Number(b.dataset.q)), k = key(p, p.variants[b.dataset.v]);
    draft.qty[k] = Math.min(99, Math.max(0, (draft.qty[k] ?? 0) + d));
    refresh(`${b.closest('#basket') ? '#basket' : '#cakes'} [data-q="${p.id}"][data-v="${b.dataset.v}"][data-d="${d}"]`);
  } else if (b.dataset.c) {
    const c = draft.combos[b.dataset.c];
    c.qty = Math.min(99, c.qty + d);
    if (c.qty < 1) draft.combos.splice(b.dataset.c, 1);
    refresh(`#basket [data-c="${b.dataset.c}"][data-d="${d}"]`);
  } else if (b.dataset.combo) {
    const p = product(Number(b.dataset.combo));
    if ((picks[p.id] ?? []).length !== p.pick_count) return toast(pickNote(p), true);
    draft.combos.push({ id: p.id, variant: p.variants[b.dataset.v].name, picks: picks[p.id], qty: 1 });
    picks[p.id] = []; refresh(); toast('Set kombo ditambah');
  } else if (b.dataset.other) {
    readOther();
    if (b.dataset.other === 'add') draft.other.push({ name: '', size: '', qty: 1 });
    else draft.other.splice(b.closest('.otherrow').dataset.i, 1);
    remember(); renderOther(); summary(); $$('.otherrow [name=oname]').at(-1).focus();
  } else if (b.dataset.clear) {
    picks[b.dataset.clear] = []; refresh(`[data-pick="${b.dataset.clear}"]`);
  }
});
app.addEventListener('change', e => {
  if (e.target.dataset.pick) {
    const p = product(Number(e.target.dataset.pick)), o = p.pick_options[e.target.value], cur = picks[p.id] ?? [];
    picks[p.id] = e.target.checked ? [...cur, o] : cur.filter(x => x !== o);
    refresh(`[data-pick="${p.id}"][value="${e.target.value}"]`);
  } else if (['method', 'to', 'save'].includes(e.target.name)) needAddress();
});
app.addEventListener('input', e => { if (e.target.closest('.otherrow')) { readOther(); summary(); } else if (e.target.form?.id === 'f') { draft.form = { ...draft.form, ...Object.fromEntries(new FormData(e.target.form)) }; remember(); } });
app.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id !== 'f') return busy(e.submitter, async () => {
    const f = Object.fromEntries(new FormData(e.target));
    if (e.target.id === 'forgot') { await call('request_reset', { email: f.email }); mode = 'sent'; } else me = await accountForms[e.target.id](f);
    render(); $('#place').scrollIntoView();
  });
  busy($('#send'), async () => {
    const { to, ...f } = Object.fromEntries(new FormData(e.target)), ls = lines(), r = me.recipients.find(x => x.id === +to);
    // Flavours ticked but never added as a set would otherwise be left out of the order without a word.
    const waiting = cat.products.find(p => p.available && p.pick_count && picks[p.id]?.length);
    if (waiting) { $(`[data-combo="${waiting.id}"]`).scrollIntoView({ block: 'center' }); throw new Error(pickNote(waiting)); }
    if (r) Object.assign(f, { to_name: r.name, to_phone: r.phone, address: r.address });
    f.save = f.save === 'on';
    const bad = draft.other.findIndex(x => !x.name.trim() !== !x.size); // a name without a size, or a size without a name
    if (bad >= 0) {
      $$('.otherrow')[bad].scrollIntoView({ block: 'center' });
      throw new Error(draft.other[bad].size ? 'Tulis nama kek lain itu, atau buang barisnya.' : `Pilih saiz Whole atau Half untuk ${draft.other[bad].name.trim()}.`);
    }
    f.custom = otherText();
    if (!ls.length && !f.custom) throw new Error('Sila pilih sekurang-kurangnya satu kek.');
    const body = { ...f, expected_total: total(), lines: ls.map(l => ({ product_id: l.p.id, variant: l.v.name, qty: l.qty, picks: l.picks })) };
    // Sending the same order again reuses its token, so a shaky connection can't create two orders.
    const same = JSON.stringify(body);
    if (attempt?.same !== same) attempt = { same, token: crypto.randomUUID() };
    try {
      const r = await call('place_order', { ...body, token: attempt.token });
      localStorage.removeItem(DRAFT);
      location.href = pageUrl('pesanan.html', { t: r.token, baru: 1 });
    } catch (err) {
      try { cat = await call('catalog'); me = await myAccount(() => { mode = 'register'; }); render(); } catch { /* keep the current page */ }
      throw err;
    }
  });
});
try { cat = await call('catalog'); me = await myAccount(() => { mode = 'register'; }).catch(() => null); render(); }
catch (e) { put(app, html`<section class="panel"><h2>Maaf, senarai kek tidak dapat dimuatkan</h2><p>${e.message}</p></section>`); }
