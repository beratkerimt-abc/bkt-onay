// Yeni içerik formu ve istek kartı (İşler akışında). Berat senaryosunu yazar, dosya ekler ya da Malzeme'den seçer.
//   "Gönder": bilgisayardaki dinleyici (araclar/uretici) önce plan hazırlar (Berat notla düzeltir ya da "Üret" der),
//   sonra videoyu kurgular. Biçimi ajan seçer (her zaman 'sistem'); Berat isterse senaryoya yazar.
//   "Acele değil, haftalık plana ekle": Stratejist ve Yazar bir sonraki çalışmada ele alır.
// Yeni dosyalar önce Malzeme'ye (özel "malzeme" deposu + tablo) yüklenir, istek kimlikleriyle bağlanır.
import { el, toast, tarihYaz, zamanYaz } from './ortak.js';
import { planGorunumu } from './plan-kart.js';

const DURUM_I = {
  yeni: ['Yeni', 'vurgu'],
  takvimde: ['Takvimde', 'vurgu'],
  yapildi: ['Yapıldı', 'yesil'],
  reddedildi: ['Reddedildi', 'kirmizi'],
};
const URETIM = {
  sirada: ['Sırada', 'vurgu'],
  uretiliyor: ['Üretiliyor', 'sari'],
  hazir: ['Hazır', 'yesil'],
  hata: ['Hata', 'kirmizi'],
};
const PLAN_URETIM = {
  sirada: ['Plan sırada', 'vurgu'],
  uretiliyor: ['Plan hazırlanıyor', 'sari'],
  hazir: ['Plan hazır', 'yesil'],
  hata: ['Hata', 'kirmizi'],
};
const MARKA_AD = { bkt: 'BKT Yazılım' };
const NOT_MIN = 3; const NOT_MAX = 1000;
const BICIM_AD = { reels: 'Reels', carousel: 'Carousel' }; // eski isteklerde Berat'ın seçtiği biçim
const MIN = 3; const MAX = 4000;
const MIME = ['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm'];
const DOSYA_MAX = 50 * 1024 * 1024;
const NABIZ_SN = 120; // dinleyici 60 sn'de bir yazar; 2 kaçırılırsa kapalı sayılır

function guvenliAd(ad) {
  const m = /\.([a-z0-9]{1,5})$/i.exec(ad);
  const uzanti = m ? m[1].toLowerCase() : 'bin';
  const kok = ad.replace(/\.[^.]*$/, '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'dosya';
  return `${kok}.${uzanti}`;
}
const turTahmini = (f) => (f.type.startsWith('video/') ? 'kayit' : 'ekran');

// sonra(): başarılı gönderimden sonra (İşler formu kapatır, listeyi yeniler). markalar: marka kodları (en az 'bkt');
// tek marka varsa marka satırı hiç görünmez.
export function istekFormu(db, { markalar = ['bkt'], sonra = () => {} } = {}) {
  const cokMarka = markalar.length > 1;
  const metin = el('textarea', { id: 'istek-metin', rows: '6', maxlength: String(MAX), 'aria-label': 'Senaryo',
    placeholder: 'Ne paylaşılsın, nasıl kurgulansın? Ör. Logo sol altta dursun. Ekran kaydı telefonda oynasın; yanında müşteri ekranı aynı anda değişsin. Carousel olsun, cuma paylaşılsın.' });
  const sayac = el('span', {}, `0 / ${MAX}`);
  const marka = cokMarka && el('select', { id: 'istek-marka' },
    ...markalar.map((k) => el('option', { value: k }, MARKA_AD[k] || k)));
  const dosya = el('input', { type: 'file', id: 'istek-dosya', multiple: true, accept: MIME.join(',') });
  const malzemeListesi = el('div', { id: 'istek-malzeme-liste', sinif: 'istek-malzeme-liste', hidden: true });
  const malzemeDugme = el('button', { type: 'button', sinif: 'dugme ikincil kucuk' }, "Malzeme'den seç");
  const izin = el('input', { type: 'checkbox', id: 'istek-izin' });
  const izinSatiri = el('label', { sinif: 'kutu-satir', for: 'istek-izin', hidden: true }, izin, 'Kişisel veri yok, göstermeye iznim var');
  const hataSatiri = el('p', { sinif: 'istek-hata', role: 'alert' });
  const gonderDugme = el('button', { type: 'button', sinif: 'dugme ana tam', disabled: true }, 'Gönder');
  const haftalik = el('button', { type: 'button', sinif: 'dugme ikincil kucuk', disabled: true }, 'Acele değil, haftalık plana ekle');

  let gecerliDosyalar = []; let dosyaHatali = false;
  const uzunluk = () => [...metin.value.trim()].length;
  const secilenMalzemeler = () => [...malzemeListesi.querySelectorAll('input[data-id]:checked')].map((c) => c.dataset.id);
  function denetle() {
    const n = uzunluk();
    sayac.textContent = `${n} / ${MAX}`;
    izinSatiri.hidden = gecerliDosyalar.length === 0; // izin yalnız yeni dosya yüklenirken sorulur
    const kapali = n < MIN || n > MAX || dosyaHatali || (gecerliDosyalar.length > 0 && !izin.checked);
    gonderDugme.disabled = kapali; haftalik.disabled = kapali;
  }
  metin.addEventListener('input', denetle);
  izin.addEventListener('change', denetle);
  dosya.addEventListener('change', () => {
    const hatalar = [];
    gecerliDosyalar = [...(dosya.files || [])].filter((f) => {
      if (!MIME.includes(f.type)) { hatalar.push(`${f.name} desteklenmeyen dosya türü.`); return false; }
      if (f.size > DOSYA_MAX) { hatalar.push(`${f.name} 50 MB'tan büyük.`); return false; }
      return true;
    });
    dosyaHatali = hatalar.length > 0;
    hataSatiri.textContent = hatalar.join(' ') + (dosyaHatali && hatalar.some((h) => h.includes('50 MB'))
      ? ' Büyük dosyayı bilgisayardaki BKT klasörüne koyup senaryoda yerel:<dosya-adı> diye anabilirsin.' : '');
    hataSatiri.textContent = hataSatiri.textContent.trim();
    denetle();
  });
  // Malzeme listesi ilk açılışta yüklenir (görsel ve video; tema/JSON kurguya girmez)
  malzemeDugme.addEventListener('click', async () => {
    malzemeListesi.hidden = !malzemeListesi.hidden;
    if (malzemeListesi.hidden || malzemeListesi.dataset.yuklendi) return;
    malzemeListesi.dataset.yuklendi = '1';
    malzemeListesi.replaceChildren(el('p', { sinif: 'kucuk-metin' }, 'Malzemeler yükleniyor…'));
    const { data, error } = await db.from('malzeme').select('*').order('olusturma', { ascending: false });
    if (error) { malzemeListesi.replaceChildren(el('p', { sinif: 'istek-hata' }, 'Malzemeler alınamadı: ' + error.message)); return; }
    const uygun = (data || []).filter((m) => m.mime && (m.mime.startsWith('image/') || m.mime.startsWith('video/')));
    malzemeListesi.replaceChildren(...(uygun.length ? uygun.map((m) => el('label', { sinif: 'kutu-satir' },
      el('input', { type: 'checkbox', 'data-id': m.id }), `${m.ad}${m.notu ? ' — ' + m.notu : ''}`))
      : [el('p', { sinif: 'kucuk-metin' }, 'Malzeme yok; alttaki Malzeme menüsünden yükleyebilir ya da buradan dosya ekleyebilirsin.')]));
  });

  async function gonder(hemen) {
    gonderDugme.disabled = true; haftalik.disabled = true;
    try {
      const idler = secilenMalzemeler();
      for (const f of gecerliDosyalar) {
        const yol = `${crypto.randomUUID()}/${guvenliAd(f.name)}`;
        const y = await db.storage.from('malzeme').upload(yol, f, { contentType: f.type });
        if (y.error) throw new Error(`${f.name} yüklenemedi: ${y.error.message}`);
        const { data, error } = await db.from('malzeme').insert({
          tur: turTahmini(f), dosya_yolu: yol, ad: f.name, mime: f.type, boyut: f.size, notu: null, proje_kodu: null, izin_onay: true,
        }).select('id').single();
        if (error) throw new Error(`${f.name} kaydedilemedi: ${error.message}`);
        idler.push(data.id);
      }
      const { error } = await db.from('istek').insert({
        metin: metin.value.trim(), bicim: 'sistem', hemen, malzeme_idler: idler, marka_kod: (marka && marka.value) || 'bkt',
      });
      if (error) throw error;
      toast(hemen ? 'Plan sırasına alındı; plan hazır olunca burada görünür.'
        : 'Haftalık plana eklendi; Stratejist bir sonraki çalışmada ele alır.');
      sifirla();
      await sonra();
    } catch (e) {
      denetle();
      toast('İstek gönderilemedi: ' + ((e && e.message) || e), true);
    }
  }
  function sifirla() {
    metin.value = ''; dosya.value = ''; izin.checked = false;
    gecerliDosyalar = []; dosyaHatali = false; hataSatiri.textContent = '';
    for (const c of malzemeListesi.querySelectorAll('input[data-id]:checked')) c.checked = false;
    denetle();
  }
  gonderDugme.addEventListener('click', () => gonder(true));
  haftalik.addEventListener('click', () => gonder(false));

  return el('section', { sinif: 'kart istek-form' },
    metin,
    el('div', { sinif: 'metin-alt' }, el('span'), sayac),
    cokMarka && el('label', { sinif: 'marka-satir', for: 'istek-marka' }, 'Marka', marka),
    el('div', { sinif: 'istek-malzeme' }, el('label', { for: 'istek-dosya', sinif: 'kucuk-metin' }, 'Dosya ekle (görsel ya da video, en fazla 50 MB)'), dosya, malzemeDugme, malzemeListesi),
    izinSatiri,
    hataSatiri,
    gonderDugme,
    el('div', { sinif: 'istek-ikincil' }, haftalik));
}

export function gostergeYaz(g, { data, error }) {
  if (error) { g.textContent = 'Bilgisayar durumu alınamadı'; g.className = 'uretici-durum'; return; }
  const acik = data && Date.now() - new Date(data.son_gorulme).getTime() <= NABIZ_SN * 1000;
  g.textContent = acik ? 'Bilgisayar açık' : 'Bilgisayar kapalı — açılınca üretilecek';
  g.className = 'uretici-durum ' + (acik ? 'acik' : 'kapali');
}

// Plan hazır: plan kartı + not + "Planı düzelt" / "Üret". Tıklanınca iki düğme de kilitlenir (çift basış tek RPC).
function planEylemleri(i, db, yeniden) {
  const not = el('textarea', { sinif: 'plan-not', rows: '3', maxlength: String(NOT_MAX), 'aria-label': 'Plan notu',
    placeholder: 'Değişmesini istediğin: ör. kanca soru olmasın, kapanışta WhatsApp yazsın.' });
  const duzelt = el('button', { type: 'button', sinif: 'dugme ikincil kucuk' }, 'Planı düzelt');
  const uret = el('button', { type: 'button', sinif: 'dugme ana kucuk' }, 'Üret');
  const kilit = (k) => { duzelt.disabled = k; uret.disabled = k; };
  duzelt.addEventListener('click', async () => {
    const n = [...not.value.trim()].length;
    if (n < NOT_MIN || n > NOT_MAX) { toast(`Plan notu ${NOT_MIN}–${NOT_MAX} karakter olmalı.`, true); return; }
    kilit(true);
    const { error } = await db.rpc('istek_plani_duzelt', { p_id: i.id, p_not: not.value.trim() });
    if (error) { kilit(false); toast('Plan düzeltilemedi: ' + error.message, true); return; }
    toast('Plan notunla yeniden hazırlanacak.');
    await yeniden();
  });
  uret.addEventListener('click', async () => {
    kilit(true);
    const { error } = await db.rpc('istek_uret', { p_id: i.id });
    if (error) { kilit(false); toast('Üretilemedi: ' + error.message, true); return; }
    toast('Video sırasına alındı; bilgisayar açıksa birkaç dakikada başlar.');
    await yeniden();
  });
  return [planGorunumu(i.plan), el('div', { sinif: 'plan-eylem' }, not, duzelt, uret)];
}

function ogrendimSatiri(d, db) {
  const sil = el('button', { type: 'button', sinif: 'dugme ikincil kucuk' }, 'Sil');
  const satir = el('div', { sinif: 'ogrendim' },
    el('span', {}, `Öğrendim: ${d.ders}`, d.marka_kod == null ? el('span', { sinif: 'ders-genel' }, 'genel') : null), sil);
  sil.addEventListener('click', async () => {
    sil.disabled = true;
    const { error } = await db.rpc('zevk_dersi_sil', { p_id: d.id });
    if (error) { sil.disabled = false; toast('Ders silinemedi: ' + error.message, true); return; }
    satir.remove();
    toast('Ders silindi; artık uygulanmaz.');
  });
  return satir;
}

export function istekKarti(i, db, yeniden, dersler = []) {
  const planAdimi = i.uretim_adim === 'plan';
  const uretim = i.hemen && (planAdimi ? PLAN_URETIM : URETIM)[i.uretim_durum];
  const [ad, ton] = DURUM_I[i.durum] || [i.durum, ''];
  const sayi = (i.malzeme_idler || []).length + (i.malzeme_id ? 1 : 0);
  const eylemler = [];
  if (i.hemen && i.uretim_durum === 'hata') {
    const dugme = el('button', { type: 'button', sinif: 'dugme ikincil kucuk' }, 'Yeniden dene');
    dugme.addEventListener('click', async () => {
      dugme.disabled = true;
      const { error } = await db.rpc('istek_yeniden_dene', { p_id: i.id });
      if (error) { dugme.disabled = false; toast('Yeniden denenemedi: ' + error.message, true); return; }
      toast('Yeniden sıraya alındı.');
      await yeniden();
    });
    eylemler.push(dugme);
  }
  return el('article', { sinif: 'kart istek', 'data-id': i.id },
    el('div', { sinif: 'etiketler' },
      uretim ? el('span', { sinif: 'etiket uretim-rozet ' + uretim[1] }, uretim[0]) : el('span', { sinif: 'etiket ' + ton }, ad),
      i.marka_kod && i.marka_kod !== 'bkt' && el('span', { sinif: 'etiket' }, MARKA_AD[i.marka_kod] || i.marka_kod),
      i.hemen && i.bicim && i.bicim !== 'sistem' && el('span', { sinif: 'etiket' }, BICIM_AD[i.bicim]),
      i.istenen_tarih && el('span', { sinif: 'etiket' }, tarihYaz(i.istenen_tarih)),
      sayi > 0 && el('span', { sinif: 'etiket' }, `${sayi} malzeme`),
      i.ek_yolu && el('span', { sinif: 'etiket' }, 'Görsel ekli')),
    el('p', { sinif: 'istek-metni' }, i.metin),
    i.hemen && planAdimi && i.uretim_durum === 'hazir' && i.plan && planEylemleri(i, db, yeniden),
    i.hemen && planAdimi && ['sirada', 'uretiliyor'].includes(i.uretim_durum) && i.plan_notu
      && el('div', { sinif: 'not-kutu' }, el('b', {}, 'Plan notun'), i.plan_notu),
    i.hemen && i.uretim_durum === 'hata' && i.uretim_notu && el('div', { sinif: 'not-kutu' }, el('b', {}, 'Neden'), i.uretim_notu),
    ...dersler.map((d) => ogrendimSatiri(d, db)),
    i.yanit && el('div', { sinif: 'not-kutu' }, el('b', {}, 'Yanıt'), i.yanit),
    el('p', { sinif: 'kucuk-metin' }, 'Gönderildi: ' + zamanYaz(i.olusturma)
      + (i.hemen && i.uretim_guncelleme && i.uretim_durum !== 'sirada' ? ' · Durum: ' + zamanYaz(i.uretim_guncelleme) : '')),
    eylemler.length > 0 && el('div', { sinif: 'paylasim' }, ...eylemler));
}
