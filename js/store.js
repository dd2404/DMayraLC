// The only place that talks to the database. Everything goes through call(functionName, data).
const client = window.supabase.createClient(window.SHOP_CONFIG.supabaseUrl, window.SHOP_CONFIG.supabaseKey);

export async function call(fn, p) {
  let res;
  try { res = await client.rpc(fn, p === undefined ? undefined : { p }); } catch { res = { error: {} }; }
  if (!res.error) return res.data;
  if (res.error.code === 'P0001') throw new Error(res.error.message); // a message written for people, from schema.sql
  console.error(res.error);
  throw new Error('Tidak dapat berhubung dengan sistem. Semak internet anda dan cuba lagi.');
}
export const session = async () => !!(await client.auth.getSession()).data.session;
export async function signIn(email, password) {
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error?.code === 'email_not_confirmed') throw new Error('Emel ini belum disahkan. Tekan pautan dalam emel yang kami hantar, kemudian log masuk.');
  if (error) throw new Error(error.status === 400 ? 'Emel atau kata laluan tidak betul.' : 'Tidak dapat log masuk. Semak internet anda dan cuba lagi.');
}
const SIGNUP = {
  user_already_exists: 'Emel ini sudah berdaftar. Sila log masuk.', email_exists: 'Emel ini sudah berdaftar. Sila log masuk.',
  weak_password: 'Kata laluan terlalu mudah. Guna sekurang-kurangnya 8 aksara, campuran huruf dan nombor.',
  email_address_invalid: 'Sila semak alamat emel anda.', validation_failed: 'Sila semak alamat emel anda.',
  over_request_rate_limit: 'Terlalu banyak cubaan. Sila cuba sebentar lagi.',
};
export async function signUp(email, password) {
  const { data, error } = await client.auth.signUp({ email, password });
  if (error) { console.error(error); throw new Error(SIGNUP[error.code] ?? 'Akaun tidak dapat didaftarkan. Sila cuba lagi atau hubungi kami.'); }
  if (!data.session) throw new Error('Semak emel anda dan tekan pautan pengesahan, kemudian log masuk.');
}
export const signOut = () => client.auth.signOut({ scope: 'local' });

/** Shrinks a photo to a small JPEG, stores it, and returns its address. */
export async function uploadPhoto(file) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error('Fail itu tidak dapat dibuka sebagai gambar. Guna JPG atau PNG.'); }
  const scale = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * scale), height: Math.round(bmp.height * scale) });
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
  const path = `${crypto.randomUUID()}.jpg`;
  const { error } = await client.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' });
  if (error) { console.error(error); throw new Error('Gambar tidak dapat dimuat naik. Cuba lagi.'); }
  return client.storage.from('photos').getPublicUrl(path).data.publicUrl;
}
