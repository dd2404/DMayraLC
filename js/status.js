import { call } from './store.js';
import { html, $, put, rm, date, STATUS, deliveryStages, deliverTo, pageUrl, whatsapp, payInfo, shipping } from './common.js';
const q = new URLSearchParams(location.search), t = q.get('t');
const STEPS = ['new', 'confirmed', 'done'];
try {
  const { order: o, settings: s } = await call('view_order', { token: t });
  const due = o.total - o.paid;
  document.title = `Tempahan ${o.code}: ${s.business}`;
  const msg = `Salam ${s.business}, saya ${o.name}. Ini tempahan saya ${o.code}, jumlah ${rm(o.total)}.\n${pageUrl('pesanan.html', { t })}`;
  put($('#app'), html`<section class="panel">
    ${q.has('baru') && html`<p class="ok"><b>Terima kasih, ${o.name}!</b> Tempahan anda telah diterima. Simpan pautan halaman ini untuk menyemak status.</p>`}
    <h1>Tempahan ${o.code}</h1><p class="muted">${date(o.created_at)}</p>
    ${o.status === 'cancelled' ? html`<p class="soldout">Tempahan ini telah dibatalkan.</p>` : html`<ol class="steps">${STEPS.map((x, i) => html`<li class="${i <= STEPS.indexOf(o.status) ? 'on' : ''}">${STATUS[x]}</li>`)}</ol>`}
    <a class="btn big" href="${whatsapp(s.phone, msg)}">Hantar kepada kami di WhatsApp</a>
    <ul class="lines plain">${o.items.map(i => html`<li><div><b>${i.qty} × ${i.name}</b> <span class="muted">${i.variant}</span>${i.picks.length > 0 && html`<small>${i.picks.join(', ')}</small>`}</div><span>${rm(i.price * i.qty)}</span></li>`)}
      ${o.extras.map(x => html`<li><div>${x.label}</div><span>${rm(x.amount)}</span></li>`)}
      <li><div>Pos dan packaging</div><span>${o.postage ? rm(o.postage) : 'Akan dimaklumkan'}</span></li></ul>
    <p class="total"><span>Jumlah</span><strong>${rm(o.total)}</strong></p>
    ${o.paid > 0 && html`<p class="total sub"><span>Telah dibayar</span><span>${rm(o.paid)}</span></p><p class="total sub"><span>Baki</span><b>${rm(due)}</b></p>`}
    ${o.custom && html`<p><b>Kek lain:</b> ${o.custom}${!o.invoice_no && html` <span class="muted">(harga akan dimaklumkan)</span>`}</p>`}${o.note && html`<p><b>Catatan:</b> ${o.note}</p>`}
    ${shipping(o).map(([k, v]) => html`<p><b>${k}:</b> ${v}</p>`)}${o.address && html`<p class="pre"><b>Dihantar kepada:</b>\n${deliverTo(o)}</p>`}
    ${o.status !== 'cancelled' && html`<p><b>Status penghantaran:</b> ${deliveryStages(o)[o.delivery] ?? deliveryStages(o).pending}</p>`}
    ${due > 0 && o.status !== 'cancelled' && (o.invoice_no ? payInfo(s) : html`<p class="notice">Jangan bayar dahulu. Kami akan tambah kos pos dan packaging, kemudian hantar invois bersama cara bayaran.</p>`)}
    <p class="row">${o.invoice_no && html`<a class="btn ghost" href="${pageUrl('dokumen.html', { t })}">Invois ${o.invoice_no}</a>`}
      ${o.payments.filter(p => !p.voided).map(p => html`<a class="btn ghost" href="${pageUrl('dokumen.html', { t, r: p.id })}">Resit ${p.receipt_no}</a>`)}</p>
    <p class="row"><a href="index.html">Buat tempahan lain</a><a href="akaun.html">Akaun saya</a></p></section>`);
} catch (e) { put($('#app'), html`<section class="panel"><h1>Tempahan tidak dapat dibuka</h1><p>${e.message}</p><p><a href="index.html">Ke halaman tempahan</a></p></section>`); }
