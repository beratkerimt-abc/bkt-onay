// Malzeme sekmesi: Berat ekran görüntüsü, ekran kaydı, ürün fotoğrafı, logo ve Mockup Stüdyosu teması yükler;
// ajanlar içerikleri bu gerçek malzemeyle üretir. Dosyalar özel "malzeme" deposunda, kayıtlar malzeme tablosunda.
import { el, toast, zamanYaz, durum } from './ortak.js';

const TURLER = [['ekran', 'Ekran görüntüsü'], ['kayit', 'Ekran kaydı / video'], ['urun', 'Ürün fotoğrafı'], ['logo', 'Logo'], ['tema', 'Mockup teması']];
const TUR_AD = Object.fromEntries(TURLER);
const MIME = ['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm', 'application/json'];
const MAX = 50 * 1024 * 1024;
const KOTA = 1024 * 1024 * 1024; // ücretsiz katman depo sınırı
const PROJELER = ['bkt', 'studyopanel', 'saretunca', 'sibelkaya', 'blkhukuk', 'fztefekeremdereli', 'deryacevik', 'zehraakcan', 'genreklam'];

const mb = (b) => (b / 1024 / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
function turTahmini(f) {
  if (f.type.startsWith('video/')) return 'kayit';
  if (f.type === 'application/json') return 'tema';
  return 'ekran';
}
function guvenliAd(ad) {
  const m = /\.([a-z0-9]{1,5})$/i.exec(ad);
  const uzanti = m ? m[1].toLowerCase() : 'bin';
  const kok = ad.replace(/\.[^.]*$/, '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'dosya';
  return `${kok}.${uzanti}`;
}

export async function malzemeSekmesi(kok, db) {
  const dosya = el('input', { type: 'file', id: 'malzeme-dosya', multiple: true, accept: MIME.join(',') + ',.json' });
  const tur = el('select', { id: 'malzeme-tur', 'aria-label': 'Tür' }, ...TURLER.map(([k, ad]) => el('option', { value: k }, ad)));
  const notu = el('input', { type: 'text', id: 'malzeme-not', maxlength: '300', placeholder: 'Ör. StüdyoPanel randevu ekranı, yeni tasarım' });
  const proje = el('select', { id: 'malzeme-proje', 'aria-label': 'Proje' }, ...PROJELER.map((p) => el('option', { value: p }, p)));
  const izin = el('input', { type: 'checkbox', id: 'malzeme-izin' });
  const hataSatiri = el('p', { sinif: 'malzeme-hata', role: 'alert' });
  const yukle = el('button', { type: 'button', sinif: 'dugme ana tam', disabled: true }, 'Yükle');

  let gecerli = [];
  function denetle() {
    const secilen = [...(dosya.files || [])];
    const hatalar = [];
    gecerli = secilen.filter((f) => {
      if (!MIME.includes(f.type) && !/\.json$/i.test(f.name)) { hatalar.push(`${f.name} desteklenmeyen dosya türü.`); return false; }
      if (f.size > MAX) { hatalar.push(`${f.name} 50 MB'tan büyük.`); return false; }
      return true;
    });
    hataSatiri.textContent = hatalar.join(' ');
    yukle.disabled = !gecerli.length || hatalar.length > 0 || !izin.checked;
  }
  dosya.addEventListener('change', () => { if (dosya.files && dosya.files[0]) tur.value = turTahmini(dosya.files[0]); denetle(); });
  izin.addEventListener('change', denetle);

  yukle.addEventListener('click', async () => {
    yukle.disabled = true;
    let tamam = 0;
    for (const f of gecerli) {
      const yol = `${crypto.randomUUID()}/${guvenliAd(f.name)}`;
      const mime = f.type || 'application/json';
      const y = await db.storage.from('malzeme').upload(yol, f, { contentType: mime });
      if (y.error) { toast(`${f.name} yüklenemedi: ${y.error.message}`, true); continue; }
      const { error } = await db.from('malzeme').insert({
        tur: tur.value, dosya_yolu: yol, ad: f.name, mime, boyut: f.size,
        notu: notu.value.trim() || null, proje_kodu: proje.value || null, izin_onay: true,
      });
      if (error) { toast(`${f.name} kaydedilemedi: ${error.message}`, true); continue; }
      tamam += 1;
    }
    if (tamam) toast(`${tamam} malzeme yüklendi.`);
    await malzemeSekmesi(kok, db);
  });

  const kullanim = el('p', { sinif: 'kucuk-metin malzeme-kullanim' }, 'Depo hesaplanıyor…');
  const form = el('section', { sinif: 'kart malzeme-form' },
    el('h2', {}, 'Malzeme yükle'),
    el('p', { sinif: 'kucuk-metin' }, 'Ekran görüntüsü, ekran kaydı, ürün fotoğrafı, logo ya da Mockup Stüdyosu teması (preset dosyası). Dosya başına en fazla 50 MB.'),
    kullanim,
    el('label', { for: 'malzeme-dosya' }, 'Dosyalar'), dosya,
    el('label', { for: 'malzeme-tur' }, 'Tür'), tur,
    el('label', { for: 'malzeme-not' }, 'Not (isteğe bağlı)'), notu,
    el('label', { for: 'malzeme-proje' }, 'Proje'), proje,
    el('label', { sinif: 'kutu-satir', for: 'malzeme-izin' }, izin, 'Kişisel veri yok, göstermeye iznim var'),
    hataSatiri, yukle);
  const liste = el('div', { sinif: 'malzeme-liste' }, el('p', { sinif: 'yukleniyor' }, 'Malzemeler yükleniyor…'));
  kok.replaceChildren(form, liste);

  const { data, error } = await db.from('malzeme').select('*').order('olusturma', { ascending: false });
  if (durum.sekme !== 'malzeme') return; // geç gelen yanıt başka sekmeyi ezmesin
  if (error) { liste.replaceChildren(el('div', { sinif: 'bos' }, el('b', {}, 'Malzemeler alınamadı'), error.message)); return; }
  const toplam = (data || []).reduce((t, m) => t + (Number(m.boyut) || 0), 0);
  kullanim.textContent = `Depo: ${mb(toplam)} MB / 1024 MB` + (toplam > KOTA * 0.8 ? ' · dolmak üzere, kullanılmış büyük videoları silebilirsin' : '');
  liste.replaceChildren(...(data && data.length ? data.map((m) => malzemeKarti(m, db, () => malzemeSekmesi(kok, db)))
    : [el('div', { sinif: 'bos' }, el('b', {}, 'Henüz malzeme yok'), 'Yüklediğin ekran görüntüleri ve kayıtlar burada görünür; ajanlar içerikte kullanır.')]));
}

function malzemeKarti(m, db, yeniden) {
  const onizleme = el('div', { sinif: 'malzeme-onizleme' }, el('span', {}, TUR_AD[m.tur] || m.tur));
  if (m.mime && (m.mime.startsWith('image/') || m.mime.startsWith('video/'))) {
    db.storage.from('malzeme').createSignedUrl(m.dosya_yolu, 3600).then(({ data }) => {
      const u = data && data.signedUrl;
      if (!u) return;
      const ogeler = m.mime.startsWith('image/')
        ? el('img', { src: u, alt: m.ad, loading: 'lazy' })
        : el('video', { src: u + '#t=0.1', muted: true, playsinline: true, preload: 'metadata' });
      onizleme.replaceChildren(ogeler);
    });
  }
  const iste = el('button', {
    type: 'button', sinif: 'dugme ikincil kucuk',
    onclick: async (e) => {
      e.currentTarget.disabled = true;
      const metin = `Bu malzemeyle içerik: ${m.ad}${m.notu ? ' — ' + m.notu : ''}`;
      const { error } = await db.from('istek').insert({ metin, malzeme_id: m.id });
      if (error) { toast('İstek oluşturulamadı: ' + error.message, true); return; }
      toast('İstek oluşturuldu; İstek sekmesinde görünür.');
    },
  }, 'Bununla içerik iste');
  const sil = el('button', { type: 'button', sinif: 'dugme tehlike kucuk' }, 'Sil');
  sil.addEventListener('click', async () => {
    if (sil.textContent === 'Sil') { sil.textContent = 'Eminim, sil'; return; }
    sil.disabled = true;
    const r = await db.storage.from('malzeme').remove([m.dosya_yolu]);
    if (r.error) { sil.disabled = false; toast('Dosya silinemedi: ' + r.error.message, true); return; }
    const { error } = await db.from('malzeme').delete().eq('id', m.id);
    if (error) { toast('Kayıt silinemedi: ' + error.message, true); return; }
    toast('Malzeme silindi.');
    await yeniden();
  });
  return el('article', { sinif: 'kart malzeme', 'data-id': m.id },
    onizleme,
    el('div', { sinif: 'etiketler' },
      el('span', { sinif: 'etiket vurgu' }, TUR_AD[m.tur] || m.tur),
      m.proje_kodu && el('span', { sinif: 'etiket' }, m.proje_kodu),
      el('span', { sinif: 'etiket' }, `${mb(Number(m.boyut) || 0)} MB`)),
    el('h3', {}, m.ad),
    m.notu && el('p', { sinif: 'kanca' }, m.notu),
    el('p', { sinif: 'kucuk-metin' }, (m.kullanim ? `${m.kullanim} içerikte kullanıldı` : 'Henüz kullanılmadı') + ' · ' + zamanYaz(m.olusturma)),
    el('div', { sinif: 'paylasim' }, iste, sil));
}
