// Starting catalogue, taken from the Aidiladha 2026 order form. Prices are in sen.
// Used by demo mode; supabase/schema.sql carries the same data for the real database.
const both = (whole, loaf) => [{ name: 'Whole', price: whole * 100 }, { name: 'Loaf', price: loaf * 100 }];
const cake = (id, category_id, name, flavour, whole, loaf, image) => ({
  id, category_id, name, flavour, image: `images/${image}.jpg`, variants: both(whole, loaf), pick_count: 0, pick_options: [], available: true });

export const SEED = {
  // Names only: prices and amounts are private and are filled in on the admin page.
  ingredients: [['Butter', 1000, 'g'], ['Tepung pau', 1000, 'g'], ['Horlick', 1000, 'g'], ['Gula caster', 1000, 'g'], ['Telur', 30, 'biji']]
    .map(([name, size, unit], i) => ({ id: i + 1, name, price: 0, size, unit, base: true, base_qty: 0 })),
  defaults: { labour: 0, utility: 0, markup: 0 },
  categories: [
    { id: 1, name: 'Budget Layer Cakes', note: 'Dijual secara Set Kombo sahaja. Satu set mengandungi 5 jenis kek lapis. Menggunakan marjerin (cth: Buttercup / Planta / Puteri).' },
    { id: 2, name: 'Classic Layer Cakes', note: 'Kek lapis klasik yang mendapat tempat di hati pelanggan. Menggunakan pure butter (cth: Golden Churn, Anchor, Lurpak, Farm Fresh).' },
    { id: 3, name: 'Cadbury Layer Cakes', note: 'Kek lapis berasaskan coklat. Menggunakan pure butter (cth: Golden Churn, Anchor, Lurpak, Farm Fresh).' },
    { id: 4, name: 'Trendy Layer Cakes', note: 'Kek lapis trend semasa. Menggunakan pure butter (cth: Golden Churn, Anchor, Lurpak, Farm Fresh).' },
  ],
  products: [
    { id: 1, category_id: 1, name: 'Set Kombo Budget', flavour: 'Pilih 5 jenis kek lapis', image: 'images/combo.jpg', variants: [{ name: 'Set', price: 12000 }], pick_count: 5,
      pick_options: ['Coffee Cheese', 'Crush CremeO Cheese', 'Strawberry Blueberry Cheese', 'Strawberry Masam Manis', 'Chocolate Cadbury', 'Chocolate Cheese', 'Mango Cheese', 'Red Velvet'], available: true },
    cake(2, 2, 'Masam Manis', 'Jam based and hawflakes', 160, 40, 'masam-manis'),
    cake(3, 2, 'Sisik Ikan', 'Horlicks and hawflakes', 170, 40, 'sisik-ikan'),
    cake(4, 3, 'Cadbury Original', 'Cadbury and Horlicks', 180, 40, 'cadbury-original'),
    cake(5, 3, 'Cadbury Cheese', 'Milk, cheese and Cadbury', 190, 45, 'cadbury-cheese'),
    cake(6, 4, 'Cranberry Cheese', 'Strawberry, cranberry, cheese, red velvet', 260, 55, 'cranberry-cheese'),
    cake(7, 4, 'Sicily', 'Fruity, nutty and chocolate', 260, 55, 'sicily'),
    cake(8, 4, 'Chocoful Cheezy', 'Chocolate and cheese', 260, 55, 'chocoful-cheezy'),
    cake(9, 4, 'Espresso Cheese', 'Espresso, chocolate and cheese', 240, 50, 'espresso-cheese'),
    cake(10, 4, 'Chocolate Cheese Almond', 'Chocolate, almond nibs and cheese', 160, 40, 'chocolate-cheese-almond'),
    cake(11, 4, 'Durian Cheese', 'Durian Udang Merah / Musang King (ikut stok) dan cheese', 350, 65, 'durian-cheese'),
    cake(12, 4, 'Durilicious (tanpa cheese)', 'Durian Udang Merah / Musang King (ikut stok)', 350, 65, 'durilicious'),
  ],
  settings: {
    business: "D'Mayra Layer Cake", phone: '017-2920367', email: '', address: '', title: 'Tempahan Kek Lapis',
    notice: '', open: true, closes_on: '', bank: '',
    invoice_note: 'Terima kasih atas sokongan anda.',
    methods: [
      { name: 'Pos: J&T', address: true }, { name: 'Pos: CityLink', address: true }, { name: 'Pos: Pos Laju', address: true },
      { name: 'Lalamove (rujuk seller dahulu)', address: true }, { name: 'Ambil sendiri: PBU', address: false },
    ],
  },
};
