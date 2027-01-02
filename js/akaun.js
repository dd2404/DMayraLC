import { call, session, myAccount, signOut, setPassword, resetCode, useResetCode, recovering, linkFailed } from './store.js';
import { html, $, put, rm, date, STATUS, toast, busy, pageUrl } from './common.js';
import { authPanel, profileForm, recipientFields, accountForms, newPasswordForm } from './account.js';

const app = $('#app');
let me = null, shop, verified = false, mode = linkFailed ? 'forgot' : 'login', editing = null; // editing: an address id, 'new', or null

function render() {
  if (!me) return put(app, html`<section class="panel">${authPanel(mode, shop.phone)}</section>`);
  if (!me.profile) return put(app, html`<section class="panel">${profileForm()}</section>`);
  const form = r => html`<form id="recipient" data-id="${r?.id}">${recipientFields(r)}<p class="row"><button class="btn">Simpan alamat</button><button type="button" class="link" data-a="cancel">Batal</button></p></form>`;
  put(app, html`<div class="head"><h1>Akaun saya</h1><span class="row"><a class="btn" href="index.html">Tempah kek</a><button class="link" data-a="signout">Log keluar</button></span></div>
    <section class="panel"><h2>Tempahan saya</h2>${me.orders.length ? html`<ul class="lines plain">${me.orders.map(o => html`<li><div><a href="${pageUrl('pesanan.html', { t: o.token })}"><b>Tempahan ${o.code}</b></a> <span class="muted">${date(o.created_at)}</span>
        <small>${o.items.map(i => `${i.qty} × ${i.name} ${i.variant}`).join(', ') || o.custom}</small>${o.to_name && html`<small>Untuk: ${o.to_name}</small>`}</div><div class="right">${rm(o.total)}<small>${STATUS[o.status]}</small></div></li>`)}</ul>` : html`<p class="muted">Belum ada tempahan.</p>`}</section>
    <section class="panel"><h2>Alamat simpanan</h2><p class="muted">Simpan alamat sendiri, keluarga atau kawan. Pilih sahaja semasa menempah.</p>
      <ul class="lines plain">${me.recipients.map(r => html`<li class="addr">${editing === r.id ? form(r) : html`<div><b>${r.label}</b><p>${`${r.name}, ${r.phone}\n${r.address}`}</p></div><span class="row"><button class="link" data-a="edit" data-id="${r.id}" aria-label="Edit ${r.label}">Edit</button><button class="link danger" data-a="delete" data-id="${r.id}" aria-label="Padam ${r.label}">Padam</button></span>`}</li>`)}</ul>
      ${editing === 'new' ? form(me.recipients.length ? undefined : { ...me.profile, label: 'Rumah saya' }) : html`<button class="btn ghost" data-a="new">Tambah alamat</button>`}</section>
    <section class="panel">${profileForm(me.profile)}</section>`);
}
const actions = {
  signout: async () => { await signOut(); localStorage.removeItem('dmayra-draft'); me = null; editing = null; render(); },
  new: () => { editing = 'new'; render(); $('#recipient [name=label]').focus(); },
  edit: b => { editing = +b.dataset.id; render(); $('#recipient [name=label]').focus(); },
  cancel: () => { editing = null; render(); },
  delete: async b => { if (!confirm('Padam alamat ini? Tempahan lama tidak terjejas.')) return; me = await call('delete_recipient', { id: +b.dataset.id }); render(); toast('Alamat dipadam'); },
};
app.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b?.dataset.mode) { mode = b.dataset.mode; render(); }
  if (b?.dataset.a) busy(b, async () => actions[b.dataset.a](b));
});
app.addEventListener('submit', e => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target)), id = e.target.id;
  busy(e.submitter, async () => {
    if (id === 'forgot') { await call('request_reset', { email: f.email }); mode = 'sent'; return render(); }
    if (id === 'newpassword') {
      if (f.password !== f.again) throw new Error('Dua kata laluan itu tidak sama. Taip semula.');
      if (resetCode && !verified) { await useResetCode(); verified = true; } // the code works once, so not again if the password is refused
      await setPassword(f.password);
      history.replaceState(null, '', location.pathname + location.search);
      if (new URLSearchParams(location.search).get('ke') === 'admin') { location.href = 'admin.html'; return undefined; }
      me = await call('my_account'); render(); return toast('Kata laluan telah ditukar');
    }
    if (id === 'recipient') { me = await call('save_recipient', { ...f, id: +e.target.dataset.id || null }); editing = null; toast('Alamat disimpan'); }
    else { me = await accountForms[id](f); if (id === 'profile') toast('Maklumat disimpan'); }
    return render();
  });
});
try { shop = (await call('catalog')).settings; const active = await session();
  if (resetCode || (recovering && active)) put(app, html`<section class="panel">${newPasswordForm()}</section>`);
  else { if (active) me = await myAccount(() => { mode = 'register'; }); render(); if (linkFailed && !me) toast('Pautan itu telah tamat atau sudah digunakan. Minta pautan baharu.', true); } }
catch (e) { put(app, html`<section class="panel"><h1>Akaun tidak dapat dibuka</h1><p>${e.message}</p></section>`); }
