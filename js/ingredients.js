// Reads one line of a recipe, such as "500 gm mentega berkualiti", and finds it in the owner's ingredient list.
const FRACTION = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3' };
const UNITS = [ // recipe word, unit, how many of it, words for the owner when it is an estimate
  [/^(kg|kilo(gram)?)$/, 'g', 1000], [/^(g|gm|grm|gr|gram|grams)$/, 'g', 1], [/^(l|liter|litre)$/, 'ml', 1000], [/^(ml|mili)$/, 'ml', 1],
  [/^(biji|bj|ulas)$/, 'biji', 1], [/^(keping|kpg)$/, 'keping', 1], [/^(paket|pkt|pek|pack|packet|bungkus|bks|botol|tin)$/, 'paket', 1],
  [/^(sb|sm|sdm|tbsp|tbs|sudu besar|sudu makan|susu makan)$/, 'g', 15, '1 sudu besar = 15 g'], [/^(sk|sdk|sdt|tsp|st|sudu kecil|sudu teh)$/, 'g', 5, '1 sudu kecil = 5 g'], [/^(cup|cups|cawan)$/, 'g', 240, '1 cawan = 240 g'],
];
const WORDS = 'kilogram|kilo|kg|grams|gram|grm|gm|gr|g|liter|litre|l|ml|mili|biji|bj|ulas|keping|kpg|paket|pkt|pek|packet|pack|bungkus|bks|botol|tin|sudu besar|sudu makan|susu makan|sudu kecil|sudu teh|sb|sm|sdm|sdk|sdt|sk|st|tbsp|tbs|tsp|cups|cup|cawan';
const NUMBER = '(?:\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:[.,]\\d+)?)';
const FIRST = new RegExp(`^(${NUMBER})(?:\\s*[-–~]\\s*(${NUMBER}))?\\s*(?:(${WORDS})\\b\\.?)?\\s*(.*)$`, 'i'), ANYWHERE = new RegExp(`(${NUMBER})\\s*(${WORDS})\\b`, 'i');

/** Different names for the same thing. Order matters: "tepung susu" is milk powder, not flour. */
const SAME = [
  ['skip', /^guna\b|pewarna|colou?ring|\bair\b|\bwater\b|\blapis(an)?\b|\badunan\b/], ['icecream', /(ais ?krim|ice ?cream)/], ['milkpowder', /susu tepung|tepung susu|serbuk susu|milk powder/], ['condensed', /susu (pekat|manis)|condensed/],
  ['creamcheese', /cream ?cheese|krim keju/], ['whipping', /whipping|whip cream/], ['creamer', /coffee ?mate|cofe+mate|creamer/], ['vanilla', /(es+en\w*|extract|perisa|creamm?y) vanil+a|vanil+a (es+en\w*|extract)/],
  ['milk', /full ?cream|susu segar|fresh milk/], ['blackcocoa', /(black|hitam).*(koko|cocoa|coco)\b|\b(koko|cocoa|coco)\b.*(black|hitam)/], ['cocoa', /\b(koko|cocoa|coco)\b/], ['egg', /\btel[uo]r\b|\beggs?\b/],
  ['nutella', /nutella/], ['horlick', /horlick/], ['ovalette', /\bov[ae]l+et+e?\b/], ['caster', /gula (castor|caster|kastor|kaster)|caster sugar/], ['flour', /tepung (premium )?(pau|hong ?kong|hk|superfine)|hong ?kong flour/],
  ['butter', /(?<!(peanut|kacang) )\b(butter|mentega)\b(?! kacang)/],
];
const plain = s => s.toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\d]+/gu, ' ').trim();
const kind = s => SAME.find(([, re]) => re.test(s))?.[0];
const number = s => { const n = s.trim().split(/\s+/).reduce((t, x) => { const [a, b] = x.replace(',', '.').split('/').map(Number); return t + (b ? a / b : a); }, 0); return Number.isFinite(n) ? n : 0; };

/** Returns { text, name, qty, unit, note }, or null for a heading. qty is null when the recipe does not say. */
export function readLine(line) {
  const text = line.trim(), t = text.replace(/[½¼¾⅓⅔]/g, c => ` ${FRACTION[c]}`).replace(/^[^\p{L}\d]+/u, '').trim();
  if (!t || /:\W*$/.test(t) || (!/\d/.test(t) && /^(bahan|bahagian|ingredients?|adunan)\b/i.test(t))) return null;
  let m = FIRST.exec(t), rest = m?.[4], qty = m ? number(m[2] ?? m[1]) : 0, word = m?.[3];
  if (!m && (m = ANYWHERE.exec(t))) { qty = number(m[1]); word = m[2]; rest = t.replace(m[0], ' '); }
  rest = (rest ?? t).trim();
  const name = rest.replace(/\s*([(/+=@,]|\b(dicairkan|dilembutkan|cair|dengan|bersama|atau|yang|yg)\b).*$/i, '').replace(/^[^\p{L}]+|[^\p{L}\d]+$/gu, '').trim() || rest;
  const u = UNITS.find(([re]) => re.test((word ?? '').toLowerCase())), eggs = /(\d+)\s*(biji|bj)\b/i.exec(rest);
  const base = { text, name: name.charAt(0).toUpperCase() + name.slice(1, 80), note: '' };
  if (!qty) return { ...base, qty: null, unit: 'g' };
  if (kind(plain(name)) === 'egg' && u?.[1] === 'g') return eggs ? { ...base, qty: +eggs[1], unit: 'biji' } : { ...base, qty: Math.round(qty * u[2] / 60), unit: 'biji', note: '1 biji telur = 60 g' };
  if (!u) return { ...base, qty, unit: 'biji' };
  if (kind(plain(name)) === 'ovalette' && u[2] === 15) return { ...base, qty: qty * 30, unit: 'g', note: '1 sudu besar ovalette = 30 g' };
  return { ...base, qty: +(qty * u[2]).toFixed(2), unit: u[1], note: u[3] ?? '' };
}

/** The owner's ingredient for a recipe line, if there is one. */
export function findIngredient(name, list) {
  const n = plain(name), k = kind(n);
  if (k === 'skip') return undefined;
  const words = new Set(n.split(' '));
  return list.find(i => plain(i.name) === n) ?? list.find(i => { const p = plain(i.name), own = kind(p); return own || k ? own === k : p.split(' ').every(w => words.has(w)); });
}
export const worthCounting = line => !!line.qty && kind(plain(line.name)) !== 'skip';
/** The amount in the unit the owner buys it in, or null when that cannot be worked out. */
export function amountIn(line, unit) {
  const weight = u => ['g', 'ml'].includes(u);
  return line.qty && (line.unit === unit || (weight(line.unit) && weight(unit))) ? line.qty : null;
}
