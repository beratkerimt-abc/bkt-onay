// Takvim sekmesi: haftanın maddeleri. İçeriği henüz yazılmamış madde düzenlenir; yazılmış olan salt okunur
// (değişiklik Onay kartındaki Düzelt ile; veritabanı da takvim_kilit ile engeller).
import { el, toast, tarihYaz, durum, AYAK, FORMAT } from './ortak.js';

const DURUM_T = {
  oneri: ['Öneri', ''],
  onaylandi: ['Onaylı', 'vurgu'],
  degistir: ['Yeniden yazılacak', 'sari'],
  iptal: ['İptal', 'kirmizi'],
};
const KILIT_MESAJI = "Bu madde için içerik yazıldı; değişiklik için Onay'daki Düzelt'i kullanın.";

// Yerel takvim tarihi (YYYY-AA-GG) ve hafta başı (Pazartesi)
const yerel = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function haftaBasi(tarih = new Date()) {
  const d = new Date(tarih.getFullYear(), tarih.getMonth(), tarih.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return yerel(d);
}
function gunEkle(t, n) { const [y, a, g] = t.split('-').map(Number); return yerel(new Date(y, a - 1, g + n)); }

let gosterilen = null; // sekme açık kaldıkça seçili hafta korunur
let cizimNo = 0;       // geç gelen yanıt yeni sekmeyi/haftayı ezmesin

export async function takvimSekmesi(kok, db, bas = gosterilen || haftaBasi()) {
  gosterilen = bas;
  const no = ++cizimNo;
  const son = gunEkle(bas, 6);
  kok.replaceChildren(el('p', { sinif: 'yukleniyor' }, 'Takvim yükleniyor…'));
  const { data, error } = await db.from('takvim').select('*').gte('tarih', bas).lte('tarih', son)
    .order('tarih', { ascending: true }).order('olusturma', { ascending: true });
  if (no !== cizimNo || durum.sekme !== 'takvim') return;
  if (error) { kok.replaceChildren(el('div', { sinif: 'bos' }, el('b', {}, 'Takvim alınamadı'), error.message)); return; }

  const yeniden = (b = bas) => takvimSekmesi(kok, db, b);
  const gezinti = el('div', { sinif: 'hafta-gezinti' },
    el('button', { type: 'button', sinif: 'kucuk-dugme', onclick: () => yeniden(gunEkle(bas, -7)) }, '← Önceki'),
    el('span', { sinif: 'hafta-ad' }, `${tarihYaz(bas)} – ${tarihYaz(son)}`),
    el('button', { type: 'button', sinif: 'kucuk-dugme', onclick: () => yeniden(gunEkle(bas, 7)) }, 'Sonraki →'));
  const gunler = [];
  for (let i = 0; i < 7; i++) {
    const t = gunEkle(bas, i);
    const maddeler = (data || []).filter((m) => m.tarih === t);
    if (!maddeler.length) continue;
    gunler.push(el('section', { sinif: 'gun' }, el('h3', { sinif: 'gun-ad' }, tarihYaz(t)), ...maddeler.map((m) => maddeKarti(m, db, yeniden))));
  }
  kok.replaceChildren(gezinti, ...(gunler.length ? gunler
    : [el('div', { sinif: 'bos' }, el('b', {}, 'Bu hafta plan yok'), 'Stratejist haftalık planı Pazar akşamı yazar.')]));
}

function maddeKarti(m, db, yeniden) {
  const [durumAd, ton] = DURUM_T[m.durum] || [m.durum, ''];
  const kilitli = !!m.icerik_id;
  const kart = el('article', { sinif: 'kart madde', 'data-id': m.id, 'data-kilitli': kilitli || null },
    el('div', { sinif: 'etiketler' },
      el('span', { sinif: 'etiket ' + ton }, durumAd),
      el('span', { sinif: 'etiket vurgu' }, AYAK[m.ayak] || m.ayak),
      el('span', { sinif: 'etiket' }, FORMAT[m.format] || m.format),
      m.kaynak === 'istek' && el('span', { sinif: 'etiket' }, 'İstekten')),
    el('h3', {}, m.baslik),
    m.kanca && el('p', { sinif: 'kanca' }, m.kanca));
  if (kilitli) {
    kart.append(el('p', { sinif: 'kucuk-metin' }, "Bu içerik yazıldı; değişiklik için Onay'daki Düzelt'i kullanın."));
    return kart;
  }
  if (m.durum === 'iptal') return kart;

  async function guncelle(alanlar, dugme) {
    if (dugme) dugme.disabled = true;
    const { error } = await db.from('takvim').update(alanlar).eq('id', m.id);
    if (error) {
      if (dugme) dugme.disabled = false;
      toast(/icerigi yazilmis/.test(error.message) ? KILIT_MESAJI : 'Kaydedilemedi: ' + error.message, true);
      return;
    }
    toast('Takvim güncellendi.');
    await yeniden();
  }
  const islemler = el('div', { sinif: 'paylasim' },
    el('button', { type: 'button', sinif: 'dugme ikincil kucuk', onclick: () => duzenle() }, 'Düzenle'),
    el('button', { type: 'button', sinif: 'dugme ikincil kucuk', onclick: (e) => guncelle({ durum: 'degistir' }, e.currentTarget) }, 'Yeniden öner'),
    el('button', { type: 'button', sinif: 'dugme tehlike kucuk', onclick: (e) => guncelle({ durum: 'iptal' }, e.currentTarget) }, 'İptal'));
  kart.append(islemler);

  function duzenle() {
    const baslik = el('input', { type: 'text', name: 'baslik', value: m.baslik, maxlength: '200', 'aria-label': 'Başlık' });
    const kanca = el('input', { type: 'text', name: 'kanca', value: m.kanca || '', maxlength: '200', 'aria-label': 'Kanca' });
    const tarih = el('input', { type: 'date', name: 'tarih', value: m.tarih, 'aria-label': 'Tarih' });
    const kaydet = el('button', { type: 'button', sinif: 'dugme ana kucuk' }, 'Kaydet');
    kaydet.addEventListener('click', () => {
      const b = baslik.value.trim();
      if (!b) { toast('Başlık boş olamaz.', true); return; }
      guncelle({ baslik: b, kanca: kanca.value.trim() || null, tarih: tarih.value || m.tarih }, kaydet);
    });
    islemler.replaceWith(el('div', { sinif: 'madde-form' },
      el('label', {}, 'Başlık', baslik), el('label', {}, 'Kanca', kanca), el('label', {}, 'Gün', tarih),
      el('div', { sinif: 'paylasim' }, el('button', { type: 'button', sinif: 'dugme ikincil kucuk', onclick: () => yeniden() }, 'Vazgeç'), kaydet)));
    baslik.focus();
  }
  return kart;
}
