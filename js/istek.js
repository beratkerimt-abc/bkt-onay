// İstek kutusu: Berat serbest metinle içerik ister ("Sare Tunca teslimini paylaşalım"); Stratejist takvime alır,
// Yazar yazar, durum ve kısa yanıt burada görünür. Ek görsel özel "istek" deposuna gider.
import { el, toast, tarihYaz, zamanYaz, durum } from './ortak.js';

const DURUM_I = {
  yeni: ['Yeni', 'vurgu'],
  takvimde: ['Takvimde', 'vurgu'],
  yapildi: ['Yapıldı', 'yesil'],
  reddedildi: ['Reddedildi', 'kirmizi'],
};
const MIN = 3; const MAX = 2000;
const GORSEL_TUR = ['image/png', 'image/jpeg', 'image/webp'];
const GORSEL_MAX = 10 * 1024 * 1024;

// Depo yolu için güvenli dosya adı
function guvenliAd(ad) {
  const uzanti = (/\.(png|jpe?g|webp)$/i.exec(ad) || ['', 'png'])[1].toLowerCase();
  const kok = ad.replace(/\.[^.]*$/, '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'gorsel';
  return `${kok}.${uzanti}`;
}

export async function istekSekmesi(kok, db) {
  const metin = el('textarea', { id: 'istek-metin', rows: '4', maxlength: String(MAX), placeholder: 'Ör. Sare Tunca\'nın sitesi teslim edildi, vitrin olarak paylaşalım.' });
  const sayac = el('span', {}, `0 / ${MAX}`);
  const tarih = el('input', { type: 'date', id: 'istek-tarih' });
  const gorsel = el('input', { type: 'file', id: 'istek-gorsel', accept: GORSEL_TUR.join(',') });
  const hataSatiri = el('p', { sinif: 'istek-hata', role: 'alert' });
  const gonder = el('button', { type: 'button', sinif: 'dugme ana tam', disabled: true }, 'Gönder');

  // Geçersiz görsel seçiliyken gönderim kapalı: ek sessizce düşmesin, kullanıcı görseli değiştirsin ya da kaldırsın
  let gorselGecersiz = false;
  const uzunluk = () => [...metin.value.trim()].length;
  const denetle = () => { const n = uzunluk(); sayac.textContent = `${n} / ${MAX}`; gonder.disabled = n < MIN || n > MAX || gorselGecersiz; };
  metin.addEventListener('input', denetle);
  gorsel.addEventListener('change', () => {
    hataSatiri.textContent = '';
    const f = gorsel.files && gorsel.files[0];
    if (f && !GORSEL_TUR.includes(f.type)) hataSatiri.textContent = 'Yalnızca PNG, JPEG ya da WebP görsel eklenebilir.';
    else if (f && f.size > GORSEL_MAX) hataSatiri.textContent = 'Görsel en fazla 10 MB olabilir.';
    gorselGecersiz = !!hataSatiri.textContent;
    denetle();
  });

  gonder.addEventListener('click', async () => {
    gonder.disabled = true;
    const f = gorsel.files && gorsel.files[0];
    let ekYolu = null;
    try {
      if (f) {
        ekYolu = `${crypto.randomUUID()}/${guvenliAd(f.name)}`;
        const y = await db.storage.from('istek').upload(ekYolu, f, { contentType: f.type });
        if (y.error) throw y.error;
      }
      const { error } = await db.from('istek').insert({ metin: metin.value.trim(), istenen_tarih: tarih.value || null, ek_yolu: ekYolu });
      if (error) throw error;
      toast('İstek alındı. Stratejist ve Yazar bir sonraki çalışmada ele alır.');
      await istekSekmesi(kok, db);
    } catch (e) {
      denetle();
      toast('İstek gönderilemedi: ' + ((e && e.message) || e), true);
    }
  });

  const form = el('section', { sinif: 'kart istek-form' },
    el('h2', {}, 'Yeni istek'),
    el('p', { sinif: 'kucuk-metin' }, 'Ne paylaşılsın? Tarih ve görsel isteğe bağlı.'),
    el('label', { for: 'istek-metin' }, 'İstek'), metin,
    el('div', { sinif: 'metin-alt' }, el('span'), sayac),
    el('label', { for: 'istek-tarih' }, 'İstenen gün (isteğe bağlı)'), tarih,
    el('label', { for: 'istek-gorsel', sinif: 'ust-bosluk' }, 'Görsel (isteğe bağlı, en fazla 10 MB)'), gorsel,
    hataSatiri, gonder);

  const liste = el('div', { sinif: 'istek-liste' }, el('p', { sinif: 'yukleniyor' }, 'İstekler yükleniyor…'));
  kok.replaceChildren(form, liste);

  const { data, error } = await db.from('istek').select('*').order('olusturma', { ascending: false }).limit(30);
  if (durum.sekme !== 'istek') return;
  if (error) { liste.replaceChildren(el('div', { sinif: 'bos' }, el('b', {}, 'İstekler alınamadı'), error.message)); return; }
  liste.replaceChildren(...(data && data.length ? data.map(istekKarti)
    : [el('div', { sinif: 'bos' }, el('b', {}, 'Henüz istek yok'), 'Gönderdiğin istekler burada durumu ile görünür.')]));
}

function istekKarti(i) {
  const [ad, ton] = DURUM_I[i.durum] || [i.durum, ''];
  return el('article', { sinif: 'kart istek', 'data-id': i.id },
    el('div', { sinif: 'etiketler' },
      el('span', { sinif: 'etiket ' + ton }, ad),
      i.istenen_tarih && el('span', { sinif: 'etiket' }, tarihYaz(i.istenen_tarih)),
      i.ek_yolu && el('span', { sinif: 'etiket' }, 'Görsel ekli')),
    el('p', { sinif: 'istek-metni' }, i.metin),
    i.yanit && el('div', { sinif: 'not-kutu' }, el('b', {}, 'Yanıt'), i.yanit),
    el('p', { sinif: 'kucuk-metin' }, 'Gönderildi: ' + zamanYaz(i.olusturma)));
}
