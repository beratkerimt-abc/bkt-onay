// İstek sekmesi: Berat senaryosunu yazar, dosya ekler ya da Malzeme'den seçer.
//   "Sıraya ekle": Stratejist ve Yazar bir sonraki çalışmada ele alır (eski akış).
//   "Şimdi üret": bilgisayardaki dinleyici (araclar/uretici) hemen kurgular; durum kartta görünür.
// Yeni dosyalar önce Malzeme'ye (özel "malzeme" deposu + tablo) yüklenir, istek kimlikleriyle bağlanır.
import { el, toast, tarihYaz, zamanYaz, durum } from './ortak.js';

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
const BICIMLER = [['sistem', 'Sistem seçsin'], ['reels', 'Reels'], ['carousel', 'Carousel']];
const BICIM_AD = Object.fromEntries(BICIMLER);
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

export async function istekSekmesi(kok, db) {
  const gosterge = el('p', { id: 'uretici-durum', sinif: 'uretici-durum', role: 'status' }, 'Bilgisayar durumu alınıyor…');
  const metin = el('textarea', { id: 'istek-metin', rows: '6', maxlength: String(MAX),
    placeholder: 'Ör. Logo sol altta dursun. Ekran kaydı telefonda oynasın; yanında müşteri ekranı aynı anda değişsin. Sonunda "Randevunuz WhatsApp\'a düşsün" yazsın.' });
  const sayac = el('span', {}, `0 / ${MAX}`);
  const bicimler = BICIMLER.map(([v, ad], i) => {
    const r = el('input', { type: 'radio', name: 'istek-bicim', value: v, id: `istek-bicim-${v}`, checked: i === 0 });
    return el('label', { sinif: 'secim', for: `istek-bicim-${v}` }, r, ad);
  });
  const tarih = el('input', { type: 'date', id: 'istek-tarih' });
  const dosya = el('input', { type: 'file', id: 'istek-dosya', multiple: true, accept: MIME.join(',') });
  const malzemeListesi = el('div', { id: 'istek-malzeme-liste', sinif: 'istek-malzeme-liste', hidden: true });
  const malzemeDugme = el('button', { type: 'button', sinif: 'dugme ikincil kucuk' }, "Malzeme'den seç");
  const izin = el('input', { type: 'checkbox', id: 'istek-izin' });
  const hataSatiri = el('p', { sinif: 'istek-hata', role: 'alert' });
  const sira = el('button', { type: 'button', sinif: 'dugme ikincil', disabled: true }, 'Sıraya ekle');
  const simdi = el('button', { type: 'button', sinif: 'dugme ana', disabled: true }, 'Şimdi üret');

  let gecerliDosyalar = []; let dosyaHatali = false;
  const uzunluk = () => [...metin.value.trim()].length;
  const secilenMalzemeler = () => [...malzemeListesi.querySelectorAll('input[data-id]:checked')].map((c) => c.dataset.id);
  function denetle() {
    const n = uzunluk();
    sayac.textContent = `${n} / ${MAX}`;
    const kapali = n < MIN || n > MAX || dosyaHatali || (gecerliDosyalar.length > 0 && !izin.checked);
    sira.disabled = kapali; simdi.disabled = kapali;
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
      : [el('p', { sinif: 'kucuk-metin' }, 'Malzeme yok; Malzeme sekmesinden yükleyebilir ya da buradan dosya ekleyebilirsin.')]));
  });

  async function gonder(hemen) {
    sira.disabled = true; simdi.disabled = true;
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
      const bicim = (kok.querySelector('input[name=istek-bicim]:checked') || {}).value || 'sistem';
      const { error } = await db.from('istek').insert({
        metin: metin.value.trim(), istenen_tarih: tarih.value || null, bicim, hemen, malzeme_idler: idler,
      });
      if (error) throw error;
      toast(hemen ? 'Üretim sırasına alındı; bilgisayar açıksa birkaç dakikada başlar.' : 'İstek alındı. Stratejist ve Yazar bir sonraki çalışmada ele alır.');
      await istekSekmesi(kok, db);
    } catch (e) {
      denetle();
      toast('İstek gönderilemedi: ' + ((e && e.message) || e), true);
    }
  }
  sira.addEventListener('click', () => gonder(false));
  simdi.addEventListener('click', () => gonder(true));

  const form = el('section', { sinif: 'kart istek-form' },
    gosterge,
    el('h2', {}, 'Yeni istek'),
    el('p', { sinif: 'kucuk-metin' }, 'Ne paylaşılsın, nasıl kurgulansın? Yerleşimi yazabilirsin: "logo sol altta", "ekran kaydı telefonda", "iki ekran yan yana aynı anda".'),
    el('label', { for: 'istek-metin' }, 'Senaryo'), metin,
    el('div', { sinif: 'metin-alt' }, el('span'), sayac),
    el('fieldset', { sinif: 'istek-bicim' }, el('legend', {}, 'Biçim'), ...bicimler),
    el('label', { for: 'istek-tarih' }, 'İstenen gün (isteğe bağlı)'), tarih,
    el('label', { for: 'istek-dosya', sinif: 'ust-bosluk' }, 'Dosyalar (görsel ya da video, her biri en fazla 50 MB)'), dosya,
    el('div', { sinif: 'istek-malzeme' }, malzemeDugme, malzemeListesi),
    el('label', { sinif: 'kutu-satir', for: 'istek-izin' }, izin, 'Kişisel veri yok, göstermeye iznim var'),
    hataSatiri,
    el('div', { sinif: 'istek-dugmeler' }, sira, simdi));

  const liste = el('div', { sinif: 'istek-liste' }, el('p', { sinif: 'yukleniyor' }, 'İstekler yükleniyor…'));
  kok.replaceChildren(form, liste);

  const [istekler, nabiz] = await Promise.all([
    db.from('istek').select('*').order('olusturma', { ascending: false }).limit(30),
    db.from('uretici_nabiz').select('*').eq('id', 'pc').maybeSingle(),
  ]);
  if (durum.sekme !== 'istek') return; // geç gelen yanıt başka sekmeyi ezmesin
  gostergeYaz(gosterge, nabiz);
  const { data, error } = istekler;
  if (error) { liste.replaceChildren(el('div', { sinif: 'bos' }, el('b', {}, 'İstekler alınamadı'), error.message)); return; }
  const yeniden = () => istekSekmesi(kok, db);
  liste.replaceChildren(...(data && data.length ? data.map((i) => istekKarti(i, db, yeniden))
    : [el('div', { sinif: 'bos' }, el('b', {}, 'Henüz istek yok'), 'Gönderdiğin istekler burada durumu ile görünür.')]));
}

function gostergeYaz(g, { data, error }) {
  if (error) { g.textContent = 'Bilgisayar durumu alınamadı'; g.className = 'uretici-durum'; return; }
  const acik = data && Date.now() - new Date(data.son_gorulme).getTime() <= NABIZ_SN * 1000;
  g.textContent = acik ? 'Bilgisayar açık' : 'Bilgisayar kapalı — açılınca üretilecek';
  g.className = 'uretici-durum ' + (acik ? 'acik' : 'kapali');
}

function istekKarti(i, db, yeniden) {
  const uretim = i.hemen && URETIM[i.uretim_durum];
  const [ad, ton] = DURUM_I[i.durum] || [i.durum, ''];
  const sayi = (i.malzeme_idler || []).length + (i.malzeme_id ? 1 : 0);
  const eylemler = [];
  if (i.hemen && i.uretim_durum === 'hazir' && i.icerik_id) {
    eylemler.push(el('button', {
      type: 'button', sinif: 'dugme ikincil kucuk',
      onclick: () => { const s = document.getElementById('sekme-bekleyen'); if (s) s.click(); },
    }, "Bekleyen'de gör"));
  }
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
      i.hemen && i.bicim && i.bicim !== 'sistem' && el('span', { sinif: 'etiket' }, BICIM_AD[i.bicim]),
      i.istenen_tarih && el('span', { sinif: 'etiket' }, tarihYaz(i.istenen_tarih)),
      sayi > 0 && el('span', { sinif: 'etiket' }, `${sayi} malzeme`),
      i.ek_yolu && el('span', { sinif: 'etiket' }, 'Görsel ekli')),
    el('p', { sinif: 'istek-metni' }, i.metin),
    i.hemen && i.uretim_durum === 'hata' && i.uretim_notu && el('div', { sinif: 'not-kutu' }, el('b', {}, 'Neden'), i.uretim_notu),
    i.yanit && el('div', { sinif: 'not-kutu' }, el('b', {}, 'Yanıt'), i.yanit),
    el('p', { sinif: 'kucuk-metin' }, 'Gönderildi: ' + zamanYaz(i.olusturma)
      + (i.hemen && i.uretim_guncelleme && i.uretim_durum !== 'sirada' ? ' · Durum: ' + zamanYaz(i.uretim_guncelleme) : '')),
    eylemler.length > 0 && el('div', { sinif: 'paylasim' }, ...eylemler));
}
