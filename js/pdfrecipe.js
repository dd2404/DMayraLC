// Reads recipes out of a PDF, in the browser. Works on PDFs that contain text, not on scans or photos.
const BULLET = /^[\s\uE000-\uF8FF•▪◦●■➢➤✓·*\p{Extended_Pictographic}\uFE0F]+|^[-–]\s+/u;
const clean = s => s.replace(BULLET, '').replace(/[\uE000-\uF8FF\0]/g, '').replace(/\s+/g, ' ').trim();
const QTY_ONLY = /^[\d½¼¾⅓⅔][\d\s./½¼¾~-]*\s*(g|gm|gram|grm|kg|ml|l|biji|bj|tbsp|tsp|sb|sk|sdm|sdk|sdt|sm|cup|cawan|paket|pkt|keping|sudu \w+)?\.?$/i;
const START = /^(?:[A-Z] ?[.)]|\d+ ?[.)]|[\d½¼¾])/;
const INGREDIENTS = /^(bahan|ingredients?\b)/i, STEPS = /^(cara\b|langkah|method|penyediaan|prosedur|directions?\b|steps?\b|arahan)/i, NOTES = /^(nota|notes?|tips?)\b.{0,20}$/i;
const NUMBERED = /^res[ei]pi\s*(\d+)\s*[:.\-–]\s*(.+)/i;

/** Turns one page's text pieces into lines, in reading order. */
function pageLines({ items, height }) {
  const cells = [];
  let c = null;
  for (const i of items) {
    if (!i.str.trim()) continue;
    const x = i.transform[4], y = i.transform[5], h = i.height || 10;
    const gap = c ? x - c.end : 0, same = c && Math.abs(y - c.y) < h * 0.5 && gap > -h;
    // Pieces far apart on one line are separate columns, unless the first is a bullet or just an amount such as "500g".
    if (same && (gap < h * 1.3 || !clean(c.text) || QTY_ONLY.test(clean(c.text)))) { if (!clean(c.text)) c.textX = x; c.text += (gap > h * 0.15 ? ' ' : '') + i.str; c.end = x + i.width; }
    else cells.push(c = { x, textX: x, y, h, end: x + i.width, text: i.str, row: same });
  }
  const width = Math.max(...cells.map(l => l.end - l.x), 0), out = [];
  let heads = [], last = null;
  const push = l => { out.push(l); last = l; };
  const flush = () => { heads.filter(x => !x.used).forEach(push); heads = []; };
  for (let n = 0; n < cells.length; n++) {
    const l = { ...cells[n], bullet: clean(cells[n].text) !== cells[n].text.trim(), text: clean(cells[n].text) };
    if (!l.text || /^[\d\s]+$/.test(l.text) || /^[-_=.…\s]+$/.test(l.text)) continue;
    // Titles side by side (a table's top row): hold them, then print each one above its own column.
    let end = n; while (cells[end + 1]?.row) end++;
    const row = cells.slice(n, end + 1);
    if (row.length > 1 && !NUMBERED.test(l.text) && row.every(r => !BULLET.test(r.text) && !START.test(clean(r.text)) && clean(r.text).length < 45)) { flush(); heads = row.map(r => ({ ...r, text: clean(r.text), head: true })); n = end; last = null; continue; }
    if (heads.length) {
      const own = heads.reduce((a, b) => (Math.abs(b.x - l.x) < Math.abs(a.x - l.x) ? b : a));
      if ((INGREDIENTS.test(l.text) || STEPS.test(l.text)) && l.text.length < 45 && !l.bullet) flush();
      else if (!own.used) { own.used = true; push(own); }
    }
    // The rest of a sentence that ran on to the next line.
    const below = last && !last.head && !l.bullet && l.y < last.y && last.y - l.y < l.h * 2.2 && Math.abs(l.textX - last.textX) < 4;
    if (below && (last.bullet || (last.end - last.x > Math.max(width * 0.8, 200) && !START.test(l.text) && !/[:]$/.test(last.text)))) { last.text += ` ${l.text}`; last.y = l.y; last.end = l.end; } else push(l);
  }
  flush();
  for (const l of out) l.edge = l.y > height * 0.92 || l.y < height * 0.08;
  return out;
}

function oneRecipe(lines, title) {
  const part = { note: [], ingredients: [], steps: [] };
  let name = title, now = 'note';
  for (const { text, head } of lines) {
    const m = /^nama (?:kek|resepi|resipi)\s*:?\s*(.+)/i.exec(text), short = text.length < 60, heading = head || text.length < 45 || /:$/.test(text);
    if (m) { name ??= m[1]; continue; }
    if (now !== 'ingredients' && INGREDIENTS.test(text) && short && (now === 'note' || /[:]\W*$/.test(text) || text === text.toUpperCase())) { now = 'ingredients'; if (/^(bahan\W*bahan|ingredients?)\W*$/i.test(text)) continue; }
    else if (now !== 'steps' && STEPS.test(text) && heading) { now = 'steps'; if (/^(cara (mem|meng)\S+( nya)?|method|langkah\S*|steps?)\W*$/i.test(text)) continue; }
    else if (now === 'ingredients' && NOTES.test(text)) now = 'note';
    part[now].push((head || /:$/.test(text)) && part[now].length ? `\n${text}` : text);
  }
  const join = (l, max) => l.join('\n').trim().slice(0, max);
  const r = { name: (name ?? '').replace(/^res[ei]pi\s*:?\s*/i, '').replace(/^[^\p{L}\d]+|[\s:]+$/gu, '').slice(0, 100), ingredients: join(part.ingredients, 10000), steps: join(part.steps, 20000), note: join(part.note, 5000) };
  if (!r.ingredients && !r.steps) { r.steps = r.note; r.note = ''; } // no headings recognised: keep every word for the owner to sort out
  return r;
}

/** pages: for each page, its height and the text pieces from pdf.js. Returns [{name, ingredients, steps, note}]. */
export function parseRecipes(pages, fileName = '') {
  const all = pages.map(pageLines), seen = new Map();
  for (const p of all) for (const t of new Set(p.filter(l => l.edge).map(l => l.text))) seen.set(t, (seen.get(t) ?? 0) + 1);
  // The same line at the very top or bottom of most pages is a header or footer.
  const lines = all.flat().filter(l => !(l.edge && pages.length > 1 && seen.get(l.text) >= pages.length * 0.5));
  if (lines.reduce((n, l) => n + l.text.length, 0) < 40) return [];
  const starts = lines.flatMap((l, i) => (NUMBERED.test(l.text) ? [i] : []));
  if (starts.length > 1) return starts.map((s, i) => oneRecipe(lines.slice(s + 1, starts[i + 1]), NUMBERED.exec(lines[s].text)[2]));
  const sizes = lines.map(l => l.h).sort((a, b) => a - b), mid = sizes[sizes.length >> 1], first = lines.slice(0, 15);
  const big = first.reduce((a, b) => (b.h > a.h ? b : a)), named = first.some(l => /^nama (kek|res)/i.test(l.text));
  const title = named ? undefined : big.h > mid * 1.25 ? big : first[0].text.length < 90 ? first[0] : undefined;
  const r = oneRecipe(lines.filter(l => l !== title), title?.text);
  return [{ ...r, name: r.name || fileName.replace(/\.pdf$/i, '').slice(0, 100) }];
}

export async function readRecipes(file) {
  const pdf = await import('./vendor/pdf.min.js');
  pdf.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.js', import.meta.url).href;
  let doc;
  try { doc = await pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()), verbosity: 0 }).promise; }
  catch (e) { console.error(e); throw new Error(e.name === 'PasswordException' ? 'PDF ini dikunci dengan kata laluan. Simpan semula tanpa kata laluan, kemudian cuba lagi.' : 'Fail ini tidak dapat dibuka sebagai PDF.'); }
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) { const p = await doc.getPage(n); pages.push({ height: p.getViewport({ scale: 1 }).height, items: (await p.getTextContent()).items }); }
  return parseRecipes(pages, file.name);
}
