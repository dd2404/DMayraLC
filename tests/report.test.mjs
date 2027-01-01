import { costBook, totals, byMonth, dayOf } from '../js/report.js'; import assert from 'node:assert/strict'; import { test } from 'node:test';
const ingredients = [{ id: 1, price: 1390, size: 250 }, { id: 2, price: 250, size: 1000 }];
const products = [{ id: 10, name: 'Cadbury Cheese', flavour: 'Cadbury Cheese' }, { id: 11, name: 'Red Velvet', flavour: 'Red Velvet Cheese' }, { id: 12, name: 'Set 5 jenis' }];
// Cadbury Cheese: 500 g butter (2780) + 100 g sugar (25) + labour 3000 + utility 3500 = 9305 per whole cake
const costings = [{ product_id: 10, items: [{ ingredient_id: 1, qty: 500 }, { ingredient_id: 2, qty: 100 }], labour: 3000, utility: 3500 }, { product_id: 11, items: [], labour: 5000, utility: 0 }];
const costOf = costBook({ costings, ingredients, products });
test('cost of a line', () => {
  assert.equal(costOf({ product_id: 10, variant: 'Whole', qty: 2, picks: [] }), 18610);
  assert.equal(costOf({ product_id: 10, variant: 'Loaf', qty: 1, picks: [] }), 1861);
  assert.equal(costOf({ product_id: 99, variant: 'Whole', qty: 1, picks: [] }), null);
  assert.equal(costOf({ product_id: 10, variant: 'Besar', qty: 1, picks: [] }), null);
  assert.equal(costOf({ product_id: 12, variant: 'Set', qty: 1, picks: ['Cadbury Cheese', 'Red Velvet Cheese'] }), Math.round(9305 / 5 + 5000 / 5));
  assert.equal(costOf({ product_id: 12, variant: 'Set', qty: 1, picks: ['Cadbury Cheese', 'Mango'] }), null);
});
const o = (id, at, extra) => ({ id, status: 'new', created_at: at, subtotal: 21000, postage: 0, extras: [], total: 21000, paid: 0, items: [{ product_id: 10, variant: 'Whole', qty: 1, price: 21000, picks: [] }], ...extra });
const orders = [
  o(1, '2026-12-31T17:30:00Z'), // 1 Jan 2027 in Malaysia
  o(2, '2027-01-05T03:00:00Z', { postage: 1200, extras: [{ label: 'Diskaun', amount: -1000 }, { label: 'Kotak', amount: 500 }], total: 21700, paid: 10000 }),
  o(3, '2027-01-06T03:00:00Z', { status: 'cancelled' }),
  o(4, '2027-02-01T03:00:00Z', { items: [{ product_id: 99, variant: 'Whole', qty: 1, price: 21000, picks: [] }], paid: 21000 }),
];
test('month follows Malaysia time', () => assert.equal(dayOf('2026-12-31T17:30:00Z'), '2027-01-01'));
test('totals for a month', () => {
  const [feb, jan] = byMonth(orders, costOf, 2027);
  assert.equal(jan.month, '2027-01'); assert.equal(feb.month, '2027-02');
  assert.deepEqual({ ...jan }, { month: '2027-01', orders: 2, cakes: 42000, postage: 1200, charges: 500, discounts: -1000, total: 42700, paid: 10000, balance: 32700, cost: 18610, uncosted: 0, profit: 42700 - 1200 - 18610 });
  assert.equal(feb.uncosted, 21000); assert.equal(feb.cost, 0); assert.equal(feb.balance, 0);
});
test('a date range, such as a season', () => {
  const t = totals(orders, costOf, d => d >= '2027-01-02' && d <= '2027-02-28');
  assert.equal(t.orders, 2); assert.equal(t.total, 42700); assert.equal(t.paid, 31000);
});
test('empty', () => { assert.deepEqual(byMonth([], costOf, 2027), []); assert.equal(totals([], costOf).orders, 0); });
