// The only place that talks to the database. Everything goes through call(functionName, data).
const link = new URLSearchParams(location.hash.slice(1)); // what an emailed link brought back; createClient clears it
/** True when the customer arrived from a "reset password" email. */
export const recovering = link.get('type') === 'recovery', linkFailed = link.has('error_code');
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
/** Emails a link that opens the account page. from: 'admin' brings the owner back to the admin page afterwards. */
export async function sendReset(email, from) {
  const { error } = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo: new URL(from ? `akaun.html?ke=${from}` : 'akaun.html', location.href).href });
  if (!error) return;
  console.error(error);
  if (/rate_limit/.test(error.code)) throw new Error('Emel baru sahaja diminta. Tunggu sebentar, kemudian cuba lagi.');
  throw new Error(['email_address_invalid', 'validation_failed'].includes(error.code) ? 'Sila semak alamat emel anda.' : 'Emel tidak dapat dihantar sekarang. Sila hubungi kami di WhatsApp.');
}
export async function setPassword(password) {
  const { error } = await client.auth.updateUser({ password });
  if (!error) return;
  console.error(error);
  if (error.code === 'same_password') throw new Error('Kata laluan ini sama dengan yang lama. Pilih yang lain.');
  throw new Error(error.code === 'weak_password' ? SIGNUP.weak_password : 'Kata laluan tidak dapat ditukar. Minta pautan baharu dan cuba lagi.');
}
export const signOut = () => client.auth.signOut({ scope: 'local' });

/** Shrinks a photo to a small JPEG, stores it, and returns its address. */
export async function uploadPhoto(file, max = 900) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error('Fail itu tidak dapat dibuka sebagai gambar. Guna JPG atau PNG.'); }
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * scale), height: Math.round(bmp.height * scale) });
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
  const path = `${crypto.randomUUID()}.jpg`;
  const { error } = await client.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' });
  if (error) { console.error(error); throw new Error('Gambar tidak dapat dimuat naik. Cuba lagi.'); }
  return client.storage.from('photos').getPublicUrl(path).data.publicUrl;
}

/** Recipe PDFs are private, so they open through a link that stops working after five minutes. */
export async function uploadPdf(file) {
  const path = `${crypto.randomUUID()}.pdf`;
  const { error } = await client.storage.from('recipes').upload(path, file, { contentType: 'application/pdf' });
  if (error) { console.error(error); throw new Error('PDF tidak dapat disimpan. Cuba lagi.'); }
  return path;
}
export async function pdfUrl(path) {
  const { data, error } = await client.storage.from('recipes').createSignedUrl(path, 300);
  if (error) { console.error(error); throw new Error('PDF tidak dapat dibuka. Cuba lagi.'); }
  return data.signedUrl;
}
export const removePdf = path => client.storage.from('recipes').remove([path]);
