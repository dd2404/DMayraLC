// Demo mode: a small copy of the database functions that keeps everything in this browser.
// For trying the system out only. The real rules live in supabase/schema.sql.
import { SEED } from './seed.js';
const KEY = 'dmayra-demo';
const load = () => JSON.parse(localStorage.getItem(KEY)) ?? { ...structuredClone(SEED), orders: [], payments: [], n: { order: 0, INV: 0, RES: 0 } };
const save = db => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { throw new Error('Demo storage is full. Clear this site’s data to start again.'); } };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
const no = (db, kind) => `${kind}-${today().slice(0, 4)}-${String(++db.n[kind]).padStart(4, '0')}`;
const fail = m => { throw new Error(m); };
const view = (db, o) => { const payments = db.payments.filter(p => p.order_id === o.id);
  return { ...o, payments, paid: payments.filter(p => !p.voided).reduce((s, p) => s + p.amount, 0) }; };
const cat = db => ({ settings: db.settings, categories: db.categories, products: db.products });
const upsert = (list, row) => { const i = list.findIndex(x => x.id === row.id); if (i >= 0) list[i] = { ...list[i], ...row }; else list.push({ ...row, id: Math.max(0, ...list.map(x => x.id)) + 1 }); };
const find = (db, id) => db.orders.find(o => o.id === id) ?? fail('Order not found.');

const fns = {
  catalog: cat,
  place_order(db, p) {
    const old = db.orders.find(o => o.token === p.token);
    if (old) return old;
    const items = p.lines.map(l => { const pr = db.products.find(x => x.id === l.product_id) ?? fail('Satu kek tidak lagi ditawarkan.');
      return { name: pr.name, variant: l.variant, price: pr.variants.find(v => v.name === l.variant).price, qty: l.qty, picks: l.picks ?? [] }; });
    const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
    if (subtotal !== p.expected_total) fail('Harga telah berubah. Sila semak jumlah baharu dan hantar semula.');
    const o = { id: ++db.n.order, token: p.token, name: p.name, phone: p.phone, address: p.address, method: p.method, custom: p.custom, note: p.note,
      items, subtotal, postage: 0, extras: [], total: subtotal, status: 'new', invoice_no: null, invoice_date: null, created_at: new Date().toISOString() };
    db.orders.unshift(o);
    return o;
  },
  view_order: (db, p) => ({ order: view(db, db.orders.find(o => o.token === p.token) ?? fail('Tempahan tidak dijumpai.')), settings: db.settings }),
  admin_load: db => ({ ...cat(db), orders: db.orders.map(o => view(db, o)) }),
  admin_update_order(db, p) {
    const o = find(db, p.id), next = { ...o, ...p };
    next.total = next.subtotal + next.postage + next.extras.reduce((s, x) => s + x.amount, 0);
    if (next.total < 0) fail('The total cannot be below zero.');
    if (next.total < view(db, o).paid) fail('The total cannot be less than what the customer has already paid.');
    return view(db, Object.assign(o, next));
  },
  admin_issue_invoice(db, p) {
    const o = find(db, p.id);
    if (!o.total) fail('Add the price first. The total is still RM0.00.');
    if (!o.invoice_no) { o.invoice_no = no(db, 'INV'); o.invoice_date = today(); }
    return view(db, o);
  },
  admin_add_payment(db, p) {
    const o = find(db, p.id), due = o.total - view(db, o).paid;
    if (!(p.amount > 0)) fail('Enter the amount received.');
    if (p.amount > due) fail('That is more than the balance owed.');
    db.payments.push({ id: db.payments.length + 1, order_id: o.id, receipt_no: no(db, 'RES'), amount: p.amount, method: p.method, paid_on: p.paid_on, order_total: o.total, balance: due - p.amount, voided: false });
    return view(db, o);
  },
  admin_void_payment(db, p) { const x = db.payments.find(y => y.id === p.payment_id); x.voided = true; return view(db, find(db, x.order_id)); },
  admin_save_category(db, p) { upsert(db.categories, p); return cat(db); },
  admin_delete_category(db, p) { if (db.products.some(x => x.category_id === p.id)) fail('Move or delete the cakes in this category first.'); db.categories = db.categories.filter(x => x.id !== p.id); return cat(db); },
  admin_save_product(db, p) { upsert(db.products, p); return cat(db); },
  admin_delete_product(db, p) { db.products = db.products.filter(x => x.id !== p.id); return cat(db); },
  admin_save_settings(db, p) { db.settings = p; return cat(db); },
};
export async function call(fn, p) { const db = load(), out = structuredClone(fns[fn](db, p)); save(db); return out; }
