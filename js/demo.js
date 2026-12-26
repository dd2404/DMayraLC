// Demo mode: a small copy of the database functions that keeps everything in this browser.
// For trying the system out only. The real rules live in supabase/schema.sql.
import { SEED } from './seed.js';
const KEY = 'dmayra-demo';
const load = () => {
  const saved = JSON.parse(localStorage.getItem(KEY));
  const db = { ...structuredClone(SEED), orders: [], payments: [], recipes: [], costings: [], n: { order: 0, INV: 0, RES: 0 }, ...saved };
  if (saved && !saved.defaults) db.ingredients = saved.ingredients?.length ? saved.ingredients.map(i => ({ base: i.base_qty > 0, ...i })) : structuredClone(SEED.ingredients);
  db.orders = db.orders.map(o => ({ delivery: 'pending', tracking: '', ...o, status: o.status === 'ready' ? 'confirmed' : o.status })); // orders saved by an earlier version
  return db;
};
const save = db => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { throw new Error('Ruang demo telah penuh. Padam data laman ini untuk mula semula.'); } };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
const no = (db, kind) => `${kind}-${today().slice(0, 4)}-${String(++db.n[kind]).padStart(4, '0')}`;
const fail = m => { throw new Error(m); };
const view = (db, o) => { const payments = db.payments.filter(p => p.order_id === o.id);
  return { ...o, payments, paid: payments.filter(p => !p.voided).reduce((s, p) => s + p.amount, 0) }; };
const cat = db => ({ settings: db.settings, categories: db.categories, products: db.products });
const byName = l => [...l].sort((a, b) => a.name.localeCompare(b.name));
const kitchen = db => ({ defaults: db.defaults, recipes: byName(db.recipes), ingredients: byName(db.ingredients), costings: byName(db.costings) });
const upsert = (list, row) => { const i = list.findIndex(x => x.id === row.id); if (i >= 0) list[i] = { ...list[i], ...row }; else list.push({ ...row, id: Math.max(0, ...list.map(x => x.id)) + 1 }); };
const addStock = (db, id, variant, delta) => {
  const pr = db.products.find(x => x.id === id), v = pr?.variants.find(x => x.name === variant);
  if (v?.stock == null) return false;
  if (v.stock + delta < 0) fail(v.stock ? `Stok ${pr.name} (${variant}) tidak mencukupi. Tinggal ${v.stock} sahaja.` : `${pr.name} (${variant}) telah habis.`);
  v.stock += delta; return true;
};
const find = (db, id) => db.orders.find(o => o.id === id) ?? fail('Tempahan tidak dijumpai.');

const fns = {
  catalog: cat,
  place_order(db, p) {
    const old = db.orders.find(o => o.token === p.token);
    if (old) return old;
    const items = p.lines.map(l => { const pr = db.products.find(x => x.id === l.product_id) ?? fail('Satu kek tidak lagi ditawarkan.');
      return { product_id: pr.id, stocked: addStock(db, pr.id, l.variant, -l.qty), name: pr.name, variant: l.variant, price: pr.variants.find(v => v.name === l.variant).price, qty: l.qty, picks: l.picks ?? [] }; });
    const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
    if (subtotal !== p.expected_total) fail('Harga telah berubah. Sila semak jumlah baharu dan hantar semula.');
    const o = { id: ++db.n.order, token: p.token, name: p.name, phone: p.phone, address: p.address, method: p.method, custom: p.custom, note: p.note,
      items, subtotal, postage: 0, extras: [], total: subtotal, status: 'new', delivery: 'pending', tracking: '', invoice_no: null, invoice_date: null, created_at: new Date().toISOString() };
    db.orders.unshift(o);
    return o;
  },
  view_order: (db, p) => ({ order: view(db, db.orders.find(o => o.token === p.token) ?? fail('Tempahan tidak dijumpai.')), settings: db.settings }),
  admin_load: db => ({ ...cat(db), ...kitchen(db), orders: db.orders.map(o => view(db, o)) }),
  admin_update_order(db, p) {
    const o = find(db, p.id), next = { ...o, ...p };
    next.total = next.subtotal + next.postage + next.extras.reduce((s, x) => s + x.amount, 0);
    if (next.total < 0) fail('Jumlah tidak boleh kurang daripada RM0.');
    if (next.total < view(db, o).paid) fail('Jumlah tidak boleh kurang daripada bayaran yang telah diterima.');
    if ((next.status === 'cancelled') !== (o.status === 'cancelled')) for (const i of o.items) if (i.stocked) addStock(db, i.product_id, i.variant, o.status === 'cancelled' ? -i.qty : i.qty);
    return view(db, Object.assign(o, next));
  },
  admin_issue_invoice(db, p) {
    const o = find(db, p.id);
    if (!o.total) fail('Masukkan harga dahulu. Jumlah masih RM0.00.');
    if (!o.invoice_no) { o.invoice_no = no(db, 'INV'); o.invoice_date = today(); }
    return view(db, o);
  },
  admin_add_payment(db, p) {
    const o = find(db, p.id), due = o.total - view(db, o).paid;
    if (!(p.amount > 0)) fail('Masukkan jumlah yang diterima.');
    if (p.amount > due) fail('Jumlah itu melebihi baki yang perlu dibayar.');
    db.payments.push({ id: db.payments.length + 1, order_id: o.id, receipt_no: no(db, 'RES'), amount: p.amount, method: p.method, paid_on: p.paid_on, order_total: o.total, balance: due - p.amount, voided: false });
    return view(db, o);
  },
  admin_void_payment(db, p) { const x = db.payments.find(y => y.id === p.payment_id); x.voided = true; return view(db, find(db, x.order_id)); },
  admin_save_category(db, p) { upsert(db.categories, p); return cat(db); },
  admin_delete_category(db, p) { if (db.products.some(x => x.category_id === p.id)) fail('Pindahkan atau padam kek dalam kategori ini dahulu.'); db.categories = db.categories.filter(x => x.id !== p.id); return cat(db); },
  admin_save_product(db, p) { upsert(db.products, p); return cat(db); },
  admin_save_prices(db, p) {
    for (const { product_id, variant, was, ...change } of p.changes) {
      const pr = db.products.find(x => x.id === product_id), v = pr?.variants.find(x => x.name === variant) ?? fail('Satu kek atau saiz telah berubah. Muat semula halaman ini.');
      if ('stock' in change && (v.stock ?? null) !== was) fail(`Stok ${pr.name} (${variant}) baru berubah kerana tempahan. Semak semula, kemudian simpan.`);
      Object.assign(v, change);
    }
    return cat(db);
  },
  admin_delete_product(db, p) { db.products = db.products.filter(x => x.id !== p.id); return cat(db); },
  admin_save_recipe(db, p) { upsert(db.recipes, p); return kitchen(db); },
  admin_delete_recipe(db, p) { db.recipes = db.recipes.filter(x => x.id !== p.id); return kitchen(db); },
  admin_save_ingredient(db, p) { if (!(p.size > 0)) fail('Isi kandungan satu pek, contohnya 1000 untuk 1 kg.'); upsert(db.ingredients, p); return kitchen(db); },
  admin_delete_ingredient(db, p) {
    const used = db.costings.filter(c => c.items.some(i => i.ingredient_id === p.id)).map(c => c.name).join(', ');
    if (used) fail(`Bahan ini masih digunakan dalam kiraan: ${used}. Buang dari situ dahulu.`);
    db.ingredients = db.ingredients.filter(x => x.id !== p.id); return kitchen(db);
  },
  admin_save_defaults(db, p) { db.defaults = p; return kitchen(db); },
  admin_save_costing(db, p) { if (p.items.some(i => !(i.qty > 0))) fail('Isi kuantiti untuk setiap bahan.'); upsert(db.costings, p); return kitchen(db); },
  admin_delete_costing(db, p) { db.costings = db.costings.filter(x => x.id !== p.id); return kitchen(db); },
  admin_save_settings(db, p) { db.settings = p; return cat(db); },
};
export async function call(fn, p) { const db = load(), out = structuredClone(fns[fn](db, p)); save(db); return out; }
