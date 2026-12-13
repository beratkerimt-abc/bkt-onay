// Başlangıç: oturum, sekmeler, demo modu.
import { $, durum, baglanti, toast, goster, AYAR, DEMO } from './ortak.js';
import { yukle, ciz } from './onay.js';
import { takvimSekmesi } from './takvim.js';
import { istekSekmesi } from './istek.js';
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

// Onay sekmeleri onay.js'te; diğerleri kendi modülünde çizilir
function sekmeCiz() {
  ciz();
  if (durum.sekme === 'takvim') takvimSekmesi($('#kartlar'), baglanti.db);
  if (durum.sekme === 'istek') istekSekmesi($('#kartlar'), baglanti.db);
  if (durum.sekme === 'kanit') kanitSekmesi($('#kartlar'), baglanti.db);
  if (durum.sekme === 'malzeme') malzemeSekmesi($('#kartlar'), baglanti.db);
  if (durum.sekme === 'marka') markaSekmesi($('#kartlar'), baglanti.db);
}
for (const b of document.querySelectorAll('.sekme')) {
  b.addEventListener('click', () => {
    durum.sekme = b.dataset.sekme;
    sekmeCiz();
    window.scrollTo({ top: 0 });
    b.scrollIntoView({ inline: 'nearest', block: 'nearest' }); // telefonda şerit dışındaki sekme görünür alana gelsin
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
      durum.bekleyen = [];
      durum.gecmis = [];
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
