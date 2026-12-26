import { isDemo } from './store.js';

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
if (isDemo) {
  const b = document.createElement('p');
  b.className = 'demo'; b.innerHTML = '<b>MOD DEMO.</b> Tempahan hanya disimpan dalam pelayar ini dan tidak dihantar kepada kedai.';
  document.body.prepend(b);
}
