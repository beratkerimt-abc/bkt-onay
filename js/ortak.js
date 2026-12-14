// Ortak sabitler, durum ve yardımcılar. Ajan/kullanıcı metni yalnızca textContent ile basılır (el()).

// Herkese açık (publishable) anahtar: tarayıcıda durması normaldir. Veriyi giriş + RLS korur;
// kararlar yalnızca veritabanı fonksiyonlarıyla verilir (supabase/migrations/).
export const AYAR = {
  url: 'https://oubltdgqrsqksltwwggs.supabase.co',
  anahtar: 'sb_publishable_e3v3raZd6EjhG0rEOwKj1Q_JOULh1xD',
};
export const DEMO = new URLSearchParams(location.search).has('demo');
export const ARSIV_SAAT = 48;
export const PLATFORMLAR = [['instagram', 'Instagram'], ['linkedin', 'LinkedIn'], ['threads', 'Threads'], ['x', 'X']];
export const SINIR = { instagram: 2200, linkedin: 3000, threads: 300, x: 280 };
export const AYAK = { vitrin: 'Proje vitrini', pratik: 'Pratik bilgi', surec: 'Süreç', teklif: 'Teklif' };
export const FORMAT = { reels: 'Reels', carousel: 'Carousel', story: 'Story', metin: 'Metin', video: 'Video' };
export const DURUM = {
  onaylandi: ['Onaylandı', 'vurgu'],
  planlandi: ['Planlandı', 'vurgu'],
  yayinlandi: ['Yayınlandı', 'yesil'],
  duzelt: ['Düzeltmede', 'sari'],
  reddedildi: ['Reddedildi', 'kirmizi'],
  arsiv: ['Süresi doldu', ''],
};
export const YER_TUTUCU = /\[BERAT:[^\]]*\]/;
export const YER_TUTUCU_BOL = /(\[BERAT:[^\]]*\])/;

export const $ = (s) => document.querySelector(s);
export const durum = {
  sekme: 'isler', icerikler: [], istekler: [], dersler: new Map(), markalar: ['bkt'], nabiz: null, sonYukleme: 0, yukleniyor: false,
};
// supabase-js istemcisi ya da ?demo modunda demoIstemci(); tüm modüller bunu kullanır
export const baglanti = { db: null };

export function el(etiket, ozellik = {}, ...cocuklar) {
  const d = document.createElement(etiket);
  for (const [k, v] of Object.entries(ozellik || {})) {
    if (v == null || v === false) continue;
    if (k === 'sinif') d.className = v;
    else if (k.startsWith('on') && typeof v === 'function') d.addEventListener(k.slice(2), v);
    else d.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of cocuklar.flat()) {
    if (c == null || c === false || c === '') continue;
    d.append(c instanceof Node ? c : String(c));
  }
  return d;
}

export function guvenliUrl(u) {
  if (typeof u !== 'string' || !u) return null;
  try {
    const a = new URL(u, location.href);
    if (a.protocol === 'https:' || a.origin === location.origin) return a.href;
  } catch (_) { /* geçersiz adres */ }
  return null;
}

const gunBicim = new Intl.DateTimeFormat('tr-TR', { weekday: 'short', day: 'numeric', month: 'short' });
const zamanBicim = new Intl.DateTimeFormat('tr-TR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export function tarihYaz(t) {
  if (!t) return '';
  const [y, a, g] = String(t).split('-').map(Number);
  // tr-TR "28 Kas Cmt" verir; "Cmt 28 Kas" sırasına çevir
  const p = Object.fromEntries(gunBicim.formatToParts(new Date(y, a - 1, g)).map((x) => [x.type, x.value]));
  return `${p.weekday} ${p.day} ${p.month}`;
}
export function zamanYaz(t) { return t ? zamanBicim.format(new Date(t)) : ''; }

let toastSaat = null;
export function toast(mesaj, hata = false) {
  const t = $('#toast');
  t.textContent = mesaj;
  t.className = 'toast' + (hata ? ' hata' : '');
  t.hidden = false;
  clearTimeout(toastSaat);
  toastSaat = setTimeout(() => { t.hidden = true; }, hata ? 6000 : 3200);
}

export function goster(bolum) {
  for (const id of ['yukleniyor', 'giris', 'yetkisiz', 'liste']) $('#' + id).hidden = id !== bolum;
  $('#yenile').hidden = bolum !== 'liste' || DEMO;
  $('#cikis').hidden = DEMO || !(bolum === 'liste' || bolum === 'yetkisiz');
}
