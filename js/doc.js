// Prints an invoice (?t=token) or a receipt (?t=token&r=payment id).
import { call } from './store.js';
import { html, $, put, rm, date, deliverTo, payInfo, shipping } from './common.js';
const q = new URLSearchParams(location.search);
try {
  const { order: o, settings: s } = await call('view_order', { token: q.get('t') });
  const pay = q.has('r') ? o.payments.find(p => p.id === Number(q.get('r'))) : null;
  if (q.has('r') && !pay) throw new Error('Resit tidak dijumpai.');
  if (!pay && !o.invoice_no) throw new Error('Invois belum dikeluarkan.');
  const no = pay ? pay.receipt_no : o.invoice_no;
  document.title = `${no} ${o.name}`;
  put($('#app'), html`<div class="tools"><button class="btn" id="print">Cetak / Simpan PDF</button></div><article class="doc">
    <div class="layers" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
    <header><div><img class="brand" src="images/logo-dark.svg" alt=""><p>${[s.business, s.address, s.phone, s.email].filter(Boolean).join('\n')}</p></div>
      <div class="right"><h1>${pay ? 'RESIT' : 'INVOIS'}</h1><p><b>${no}</b>\n${date(pay ? pay.paid_on : o.invoice_date)}${no !== o.code && `\nTempahan ${o.code}`}</p></div></header>
    ${pay?.voided && html`<p class="stamp">DIBATALKAN</p>`}${o.status === 'cancelled' && !pay && html`<p class="stamp">TEMPAHAN DIBATALKAN</p>`}
    <p class="to"><small>${pay ? 'Diterima daripada' : 'Kepada'}</small><b>${o.name}</b>${`\n${o.phone}${o.address && !o.to_name ? `\n${o.address}` : ''}`}</p>${!pay && o.to_name && html`<p class="to"><small>Dihantar kepada</small>${deliverTo(o)}</p>`}
    ${!pay && html`<dl class="ship">${shipping(o).map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>`}
    ${pay ? html`<table><tbody><tr><td>Jumlah tempahan</td><td>${rm(pay.order_total)}</td></tr>${pay.order_total - pay.balance - pay.amount > 0 && html`<tr><td>Bayaran terdahulu</td><td>${rm(pay.order_total - pay.balance - pay.amount)}</td></tr>`}
        <tr><td>Cara bayaran</td><td>${pay.method}</td></tr></tbody>
        <tfoot><tr class="grand"><td>Bayaran diterima</td><td>${rm(pay.amount)}</td></tr><tr><td>Baki</td><td>${rm(pay.balance)}</td></tr></tfoot></table>
        <p>Untuk: ${o.items.map(i => `${i.qty} × ${i.name} (${i.variant})`).concat(o.extras.filter(x => x.amount > 0).map(x => x.label)).join(', ')}</p>`
      : html`<table class="items"><thead><tr><th>Perkara</th><th>Harga</th><th>Kuantiti</th><th>Jumlah</th></tr></thead>
        <tbody>${o.items.map(i => html`<tr><td><b>${i.name}</b> ${i.variant}${i.picks.length > 0 && html`<small>${i.picks.join(', ')}</small>`}</td><td>${rm(i.price)}</td><td>${i.qty}</td><td>${rm(i.price * i.qty)}</td></tr>`)}
          ${o.extras.map(x => html`<tr><td>${x.label}</td><td></td><td></td><td>${rm(x.amount)}</td></tr>`)}
          ${o.postage > 0 && html`<tr><td>Pos dan packaging</td><td></td><td></td><td>${rm(o.postage)}</td></tr>`}</tbody>
        <tfoot><tr class="grand"><td colspan="3">Jumlah</td><td>${rm(o.total)}</td></tr>
          ${o.paid > 0 && html`<tr><td colspan="3">Telah dibayar</td><td>${rm(o.paid)}</td></tr><tr><td colspan="3"><b>Baki perlu dibayar</b></td><td><b>${rm(o.total - o.paid)}</b></td></tr>`}</tfoot></table>
        ${o.total > o.paid && payInfo(s)}`}
    <p class="thanks">${s.invoice_note}</p></article>`);
  $('#print').addEventListener('click', () => window.print());
} catch (e) { put($('#app'), html`<section class="panel"><h1>Dokumen tidak dapat dibuka</h1><p>${e.message}</p></section>`); }
