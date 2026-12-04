// Kanıt sekmesi: kanıt döneminin haftalık ölçüleri ve hedefler. Hesaplar kanit-hesap.js'te.
import { el, toast, durum } from './ortak.js';
import { isoHafta, kanitHesapla } from './kanit-hesap.js';

const HEDEF = { hacim: 4, oran: 0.7, dakika: 60 };

export async function kanitSekmesi(kok, db) {
  kok.replaceChildren(el('p', { sinif: 'yukleniyor' }, 'Ölçüler hesaplanıyor…'));
  const [ic, nt] = await Promise.all([
    db.from('icerik').select('id, onay_zamani, yayin_zamani, duzelt_notu, kural_hatasi, guncelleme')
      .order('guncelleme', { ascending: false }).limit(500),
    db.from('kanit_not').select('*'),
  ]);
  if (durum.sekme !== 'kanit') return; // geç gelen yanıt başka sekmeyi ezmesin
  const hata = ic.error || nt.error;
  if (hata) { kok.replaceChildren(el('div', { sinif: 'bos' }, el('b', {}, 'Ölçüler alınamadı'), hata.message)); return; }

  const haftalar = kanitHesapla(ic.data, nt.data);
  const buHafta = isoHafta(new Date());
  if (!haftalar.some((h) => h.hafta === buHafta)) {
    haftalar.unshift({ hafta: buHafta, hacim: 0, onaylanan: 0, ilkSefer: 0, oran: null, kuralHatasi: 0, dakika: null });
  }

  kok.replaceChildren(
    el('section', { sinif: 'kart' },
      el('h2', {}, 'Kanıt dönemi'),
      el('p', { sinif: 'kucuk-metin' }, 'Hedefler: haftada 4–5 yayın · onaylananların en az %70\'i ilk seferde · haftada en fazla 60 dakika · kural hatası 0.')),
    ...haftalar.slice(0, 8).map((h) => haftaKarti(h, db, () => kanitSekmesi(kok, db))));
}

function olcu(ad, deger, disi, olcuKodu) {
  return el('div', { sinif: 'olcu' + (disi ? ' hedef-disi' : ''), 'data-olcu': olcuKodu },
    el('span', { sinif: 'olcu-ad' }, ad), el('b', {}, deger));
}

function haftaKarti(h, db, yeniden) {
  const oranMetni = h.oran == null ? '—' : `%${Math.round(h.oran * 100)} (${h.ilkSefer}/${h.onaylanan})`;
  const dakika = el('input', { type: 'number', name: 'dakika', min: '0', max: '6000', inputmode: 'numeric', value: h.dakika ?? '', 'aria-label': `${h.hafta} dakika` });
  const kaydet = el('button', { type: 'button', sinif: 'dugme ikincil kucuk' }, 'Kaydet');
  kaydet.addEventListener('click', async () => {
    const d = Number(dakika.value);
    if (!Number.isInteger(d) || d < 0 || d > 6000) { toast('Dakika 0 ile 6000 arasında tam sayı olmalı.', true); return; }
    kaydet.disabled = true;
    const { error } = await db.from('kanit_not').upsert({ hafta: h.hafta, dakika: d }, { onConflict: 'hafta' });
    kaydet.disabled = false;
    if (error) { toast('Kaydedilemedi: ' + error.message, true); return; }
    toast('Haftalık süre kaydedildi.');
    await yeniden();
  });
  return el('article', { sinif: 'kart kanit-satir', 'data-hafta': h.hafta },
    el('h3', {}, h.hafta),
    el('div', { sinif: 'olculer' },
      olcu('Yayın', String(h.hacim), h.hacim < HEDEF.hacim, 'hacim'),
      olcu('İlk seferde onay', oranMetni, h.oran != null && h.oran < HEDEF.oran, 'oran'),
      olcu('Dakika', h.dakika == null ? '—' : String(h.dakika), h.dakika != null && h.dakika > HEDEF.dakika, 'dakika'),
      olcu('Kural hatası', String(h.kuralHatasi), h.kuralHatasi > 0, 'kural')),
    el('div', { sinif: 'dakika-satir' }, el('label', {}, 'Bu hafta harcadığın süre (dakika)', dakika), kaydet));
}
