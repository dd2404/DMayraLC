// The only place that talks to the database. Everything goes through call(functionName, data).
const cfg = window.SHOP_CONFIG ?? {};
export const isDemo = !cfg.supabaseUrl || !cfg.supabaseKey;
const client = isDemo ? null : window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
const demo = isDemo ? await import('./demo.js') : null;

export async function call(fn, p) {
  if (demo) return demo.call(fn, structuredClone(p ?? {}));
  let res;
  try { res = await client.rpc(fn, p === undefined ? undefined : { p }); } catch { res = { error: {} }; }
  if (!res.error) return res.data;
  if (res.error.code === 'P0001') throw new Error(res.error.message); // a message written for people, from schema.sql
  console.error(res.error);
  throw new Error('Tidak dapat berhubung dengan sistem. Semak internet anda dan cuba lagi. (Could not reach the system.)');
}
export const session = async () => isDemo || !!(await client.auth.getSession()).data.session;
export async function signIn(email, password) {
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.status === 400 ? 'That email and password do not match.' : 'Could not sign in. Check your internet and try again.');
}
export const signOut = () => client?.auth.signOut();

/** Shrinks a photo to a small JPEG, stores it, and returns its address. */
export async function uploadPhoto(file) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error('That file could not be opened as a photo. Use a JPG or PNG.'); }
  const scale = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * scale), height: Math.round(bmp.height * scale) });
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  if (isDemo) return c.toDataURL('image/jpeg', 0.7);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
  const path = `${crypto.randomUUID()}.jpg`;
  const { error } = await client.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' });
  if (error) { console.error(error); throw new Error('The photo could not be uploaded. Try again.'); }
  return client.storage.from('photos').getPublicUrl(path).data.publicUrl;
}
