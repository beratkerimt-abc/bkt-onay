// Başlangıç: oturum, alt menü (İşler · Malzeme · Ayarlar), demo modu.
import { $, el, durum, baglanti, toast, goster, AYAR, DEMO } from './ortak.js';
import { yukle, ciz } from './isler.js';
import { takvimSekmesi } from './takvim.js';
import { kanitSekmesi } from './kanit.js';
import { malzemeSekmesi } from './malzeme.js';
import { markaSekmesi } from './marka.js';
import { demoIstemci, demoVerisi } from './demo.js';

function girisHatasi(e) {
  const m = (e && e.message) || '';
  if (/invalid login credentials/i.test(m)) return 'E-posta ya da şifre hatalı.';
  if (/email not confirmed/i.test(m)) return 'E-posta adresi doğrulanmamış.';
  if (e && e.status === 429) return 'Çok fazla deneme. Birkaç dakika sonra tekrar dene.';
  if (/fetch|network/i.test(m)) return 'Bağlantı kurulamadı. İnterneti kontrol et.';
  return 'Giriş yapılamadı: ' + m;
}

async function oturumuAc() {
  const { data, error } = await baglanti.db.from('yetkili').select('ad, rol').maybeSingle();
  if (error) {
    toast('Bağlantı hatası: ' + error.message, true);
    goster('giris');
    return;
  }
  if (!data) { goster('yetkisiz'); return; }
  goster('liste');
  await yukle();
}

// Ayarlar: Marka · Takvim · Kanıt alt şeridi; seçim durum.sekme'ye yazılır (modüllerin geç-yanıt korumaları aynen çalışır)
const AYARLAR = [['marka', 'Marka', markaSekmesi], ['takvim', 'Takvim', takvimSekmesi], ['kanit', 'Kanıt', kanitSekmesi]];
let sonAyar = 'marka';
function ayarlarCiz() {
  const icerik = el('div', { id: 'ayar-icerik' });
  const serit = el('div', { sinif: 'ayar-serit', role: 'tablist' }, ...AYARLAR.map(([k, ad]) => el('button', {
    type: 'button', sinif: 'ayar-alt', role: 'tab', id: `ayar-${k}`, 'aria-selected': String(k === durum.sekme),
    onclick: () => { durum.sekme = k; sonAyar = k; sekmeCiz(); },
  }, ad)));
  $('#kartlar').replaceChildren(serit, icerik);
  AYARLAR.find(([k]) => k === durum.sekme)[2](icerik, baglanti.db);
}

function sekmeCiz() {
  ciz(); // sayaç + alt menü seçimi; İşler'deyse akış
  if (durum.sekme === 'malzeme') malzemeSekmesi($('#kartlar'), baglanti.db);
  if (AYARLAR.some(([k]) => k === durum.sekme)) ayarlarCiz();
}
for (const b of document.querySelectorAll('.sekme')) {
  b.addEventListener('click', () => {
    durum.sekme = b.dataset.sekme === 'ayarlar' ? sonAyar : b.dataset.sekme;
    sekmeCiz();
    window.scrollTo({ top: 0 });
    if (durum.sekme === 'isler') yukle(); // İşler'e dokunmak listeyi tazeler
  });
}
$('#yenile').addEventListener('click', async () => { await yukle(); sekmeCiz(); });

async function basla() {
  if (DEMO) {
    $('#demo-serit').hidden = false;
    baglanti.db = demoIstemci(demoVerisi());
    await oturumuAc();
    return;
  }
  if (!window.supabase || !window.supabase.createClient) {
    goster('giris');
    $('#giris-hata').textContent = 'Supabase kütüphanesi yüklenemedi. Sayfayı yenile.';
    $('#giris-dugme').disabled = true;
    return;
  }
  const sb = window.supabase.createClient(AYAR.url, AYAR.anahtar, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  baglanti.db = sb;
  sb.auth.onAuthStateChange((olay) => {
    if (olay === 'SIGNED_OUT') {
      durum.icerikler = [];
      durum.istekler = [];
      $('#kartlar').replaceChildren();
      goster('giris');
    }
  });

  $('#giris-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const eposta = $('#eposta').value.trim();
    const sifre = $('#sifre').value;
    const hata = $('#giris-hata');
    if (!eposta || !sifre) { hata.textContent = 'E-posta ve şifre gerekli.'; return; }
    hata.textContent = '';
    $('#giris-dugme').disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: eposta, password: sifre });
    $('#giris-dugme').disabled = false;
    if (error) { hata.textContent = girisHatasi(error); return; }
    $('#sifre').value = '';
    await oturumuAc();
  });
  $('#cikis').addEventListener('click', () => sb.auth.signOut());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !$('#liste').hidden && Date.now() - durum.sonYukleme > 60e3) yukle();
  });

  const { data } = await sb.auth.getSession();
  if (data && data.session) await oturumuAc();
  else goster('giris');
}

basla();
