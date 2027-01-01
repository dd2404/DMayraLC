// Sales report: totals per month or for any date range, worked out in the browser from what the admin page already loads.
// Money is in sen, like everywhere else. An order counts in the month it was placed (Malaysia time). Cancelled orders are left out.

export const LOAVES = 5; // one whole cake is cut into five loaves
const MY = { timeZone: 'Asia/Kuala_Lumpur' };
/** The day an order was placed, as YYYY-MM-DD in Malaysia time. */
export const dayOf = iso => new Date(iso).toLocaleDateString('en-CA', MY);

/** What one line of an order cost to make, from the cost calculations. null when it cannot be worked out. */
export function costBook({ costings = [], ingredients = [], products = [] }) {
  const ing = new Map(ingredients.map(i => [i.id, i]));
  const itemsCost = items => items.reduce((s, x) => { const i = ing.get(x.ingredient_id); return s + (i && x.qty > 0 && i.size > 0 ? i.price * x.qty / i.size : 0); }, 0);
  const whole = new Map(); // product id -> cost of one whole cake
  for (const c of costings) if (c.product_id != null && !whole.has(c.product_id)) whole.set(c.product_id, itemsCost(c.items ?? []) + (c.labour ?? 0) + (c.utility ?? 0));
  const byName = new Map(); // cake name or flavour -> cost of one whole cake, for the flavours picked in a combo set
  for (const p of products) if (whole.has(p.id)) for (const n of [p.name, p.flavour]) if (n?.trim()) byName.set(n.trim().toLowerCase(), whole.get(p.id));
  return i => {
    if (i.picks?.length) {
      const each = i.picks.map(p => byName.get(String(p).trim().toLowerCase()));
      return each.some(c => c == null) ? null : Math.round(each.reduce((s, c) => s + c / LOAVES, 0) * i.qty);
    }
    const w = whole.get(i.product_id);
    if (w == null) return null;
    if (i.variant === 'Whole') return Math.round(w * i.qty);
    if (i.variant === 'Loaf') return Math.round(w / LOAVES * i.qty);
    return null;
  };
}

/** Totals for the orders placed on days that pass the test. */
export function totals(orders, costOf, inRange = () => true) {
  const t = { orders: 0, cakes: 0, postage: 0, charges: 0, discounts: 0, total: 0, paid: 0, balance: 0, cost: 0, uncosted: 0, profit: 0 };
  for (const o of orders) {
    if (o.status === 'cancelled' || !inRange(dayOf(o.created_at))) continue;
    t.orders += 1; t.cakes += o.subtotal; t.postage += o.postage ?? 0; t.total += o.total; t.paid += o.paid ?? 0;
    for (const x of o.extras ?? []) if (x.amount < 0) t.discounts += x.amount; else t.charges += x.amount;
    for (const i of o.items ?? []) { const c = costOf(i); if (c == null) t.uncosted += i.price * i.qty; else t.cost += c; }
  }
  t.balance = t.total - t.paid;
  t.profit = t.total - t.postage - t.cost; // postage goes to the courier, so it is not profit
  return t;
}

/** One row of totals for each month of a year that has orders, newest first. */
export function byMonth(orders, costOf, year) {
  const months = [...new Set(orders.filter(o => o.status !== 'cancelled').map(o => dayOf(o.created_at).slice(0, 7)).filter(m => m.startsWith(String(year))))].sort().reverse();
  return months.map(m => ({ month: m, ...totals(orders, costOf, d => d.startsWith(m)) }));
}

/** Years that have orders, newest first, always including this year. */
export const years = orders => [...new Set([new Date().toLocaleDateString('en-CA', MY).slice(0, 4), ...orders.map(o => dayOf(o.created_at).slice(0, 4))])].sort().reverse();
