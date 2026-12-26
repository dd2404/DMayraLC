// The customer's login: forms shared by the order page and the account page.
import { call, signIn, signUp } from './store.js';
import { html, whatsapp } from './common.js';

/** Log in or register. mode: 'login' | 'register' */
export const authPanel = (mode, phone) => (mode === 'register' ? html`<form id="register"><h2 id="borang">Daftar akaun</h2>
    <p class="muted">Sekali sahaja. Selepas ini nama, telefon dan alamat anda sudah tersimpan.</p>
    ${profileFields()}
    <div class="two"><label>Emel <input name="email" type="email" required autocomplete="email"></label>
    <label>Kata laluan <input name="password" type="password" required minlength="8" autocomplete="new-password"><small>Sekurang-kurangnya 8 aksara</small></label></div>
    <p class="muted">Maklumat anda digunakan untuk urusan tempahan dan penghantaran sahaja.</p>
    <button class="btn big">Daftar</button><p class="swap">Sudah ada akaun? <button type="button" class="link" data-mode="login">Log masuk</button></p></form>`
  : html`<form id="login"><h2 id="borang">Log masuk untuk menempah</h2>
    <div class="two"><label>Emel <input name="email" type="email" required autocomplete="username"></label>
    <label>Kata laluan <input name="password" type="password" required autocomplete="current-password"></label></div>
    <button class="btn big">Log masuk</button><p class="swap">Pelanggan baharu? <button type="button" class="link" data-mode="register">Daftar akaun</button></p>
    <p class="swap"><a href="${whatsapp(phone, 'Salam, saya terlupa kata laluan akaun tempahan saya.')}">Lupa kata laluan? WhatsApp kami</a></p></form>`);
const profileFields = (p = {}) => html`<div class="two"><label>Nama <input name="name" required maxlength="100" autocomplete="name" value="${p.name}"></label>
  <label>No. telefon (WhatsApp) <input name="phone" type="tel" required maxlength="30" autocomplete="tel" value="${p.phone}"></label></div>`;
export const profileForm = p => html`<form id="profile"><h2 id="borang">${p ? 'Maklumat saya' : 'Lengkapkan maklumat anda'}</h2>${profileFields(p ?? {})}<button class="btn">Simpan</button></form>`;
export const recipientFields = (r = {}, prefix = '') => html`<label>Simpan sebagai <input name="label" required maxlength="40" placeholder="Contoh: Rumah saya, Rumah mak" value="${r.label}"></label>
  <div class="two"><label>Nama penerima <input name="${prefix}name" required maxlength="100" value="${r.name}"></label>
  <label>No. telefon penerima <input name="${prefix}phone" type="tel" required maxlength="30" value="${r.phone}"></label></div>
  <label>Alamat penghantaran <textarea name="address" rows="3" required maxlength="500">${r.address}</textarea></label>`;

/** Each returns the customer's account after the form is saved. */
export const accountForms = {
  login: async f => { await signIn(f.email.trim(), f.password); return call('my_account'); },
  register: async f => { await signUp(f.email.trim(), f.password); return call('save_profile', { name: f.name, phone: f.phone }); },
  profile: f => call('save_profile', f),
};
