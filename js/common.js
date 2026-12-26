const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const part = v => (v instanceof Raw ? v.s : Array.isArray(v) ? v.map(part).join('') : v === false || v == null ? '' : esc(v));
/** Template tag that escapes every inserted value, so customer text can never become HTML. */
export const html = (s, ...v) => new Raw(s.reduce((out, x, i) => out + part(v[i - 1]) + x));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const put = (el, content) => { el.innerHTML = part(content); };

export const rm = sen => `${sen < 0 ? '−' : ''}RM${(Math.abs(sen) / 100).toLocaleString('en-MY', { minimumFractionDigits: 2 })}`;
export const toSen = v => { const n = Number(String(v).replace(/[,\sRMrm]/g, '')); return Number.isFinite(n) ? Math.round(n * 100) : NaN; };
export const date = v => (v ? new Date(v.length === 10 ? `${v}T00:00:00+08:00` : v).toLocaleDateString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
export const orderNo = id => `#${String(id).padStart(4, '0')}`;
export const STATUS = { new: 'Belum diproses', confirmed: 'Sedang diproses', done: 'Selesai', cancelled: 'Batal' };
/** Delivery stages for an order. Self-pickup orders have no address and skip the "sent" stage. */
export const deliveryStages = o => (o.address ? { pending: 'Belum dihantar', sent: 'Sudah dihantar', received: 'Sudah diterima' } : { pending: 'Belum diambil', received: 'Sudah diambil' });

/** Who and where the cake goes, one per line. */
export const deliverTo = o => [o.to_name, o.to_phone, o.address].filter(Boolean).join('\n');

/** Courier, date and tracking number, as [label, value] pairs. The courier is the way of receiving that the customer chose. */
export const shipping = o => (o.address ? [['Courier', o.method.replace(/^Pos:\s*/i, '').replace(/\s*\(.*\)$/, '')], ['Tarikh pos', date(o.ship_date)], ['No. tracking', o.tracking]]
  : [['Penerimaan', o.method], ['Tarikh ambil', date(o.ship_date)]]).filter(([, v]) => v);

const PAY = [['bank_name', 'Bank'], ['bank_no', 'No. akaun'], ['bank_holder', 'Nama pemegang akaun']];
/** How to pay: bank account and QR, or nothing when the owner has not filled them in. */
export const payInfo = s => (PAY.some(([k]) => s[k]) || s.qr || s.bank) && html`<div class="howpay"><div><b>Cara bayaran</b>
  <dl>${PAY.filter(([k]) => s[k]).map(([k, label]) => html`<dt>${label}</dt><dd>${s[k]}${k === 'bank_no' && html` <button type="button" class="link" data-copy="${s[k].replace(/[^\dA-Za-z]/g, '')}">Salin</button>`}</dd>`)}</dl>${s.bank && html`<p class="pre">${s.bank}</p>`}</div>
  ${s.qr && html`<a href="${s.qr}" target="_blank" rel="noopener"><img src="${s.qr}" alt="Kod QR untuk bayaran"><small>Tekan QR untuk besarkan atau simpan</small></a>`}</div>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-copy]'); if (b) busy(b, async () => { try { await navigator.clipboard.writeText(b.dataset.copy); } catch { throw new Error('Tidak dapat disalin. Tekan lama pada nombor itu.'); } toast('No. akaun disalin'); }); });

export function whatsapp(phone, text) {
  let n = String(phone).replace(/\D/g, '');
  if (n.startsWith('0')) n = `6${n}`;
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}
export const pageUrl = (page, query) => new URL(`${page}?${new URLSearchParams(query)}`, location.href).href;

let timer;
export function toast(message, bad = false) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  ($('dialog[open]') ?? document.body).append(t); // dialogs cover the page, so show it inside
  t.textContent = message; t.className = bad ? 'show bad' : 'show';
  clearTimeout(timer); timer = setTimeout(() => { t.className = ''; }, bad ? 7000 : 3000);
}
/** Disables the button while work runs, and shows any error. */
export async function busy(btn, fn) {
  if (btn) btn.disabled = true;
  try { return await fn(); } catch (e) { toast(e.message, true); return undefined; } finally { if (btn) btn.disabled = false; }
}
