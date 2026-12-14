// Stil sayaçları: markanın video isteklerinde hangi stil düzeltmesiz onaylandı, hangisi düzeltildi.
// Dinleyici (ajana bağlam) ve panel (Marka sekmesi) aynı kuralı kullanır.
//   onay:   içerik onaylandi | planlandi | yayinlandi ve duzelt_sayisi = 0
//   duzelt: duzelt_sayisi > 0
// istekler: [{ plan: { stil }, icerik_id, duzelt_sayisi }], icerikler: [{ id, durum }]; plan.stil yoksa atlanır.
const ONAYLI = new Set(['onaylandi', 'planlandi', 'yayinlandi']);

// Stil kitabındaki başlıklar (video/stiller/*/stil.json → baslik). Panel GitHub Pages'te yalnız panel/ ile yayınlandığı için
// stil kitabını okuyamaz; panel testi (stil_basliklari) iki listenin aynı kaldığını denetler.
export const STIL_BASLIK = {
  'canli-gradyan': 'Canlı gradyan',
  'cesur-blok': 'Cesur blok',
  'editoryal-acik': 'Editoryal açık',
  'minimal-koyu': 'Minimal koyu',
  'sicak-yumusak': 'Sıcak yumuşak',
  'teknoloji-neon': 'Teknoloji neon',
};
export const stilBaslik = (ad) => STIL_BASLIK[ad] || String(ad ?? '');

export function stilSayaclari(istekler = [], icerikler = []) {
  const durum = new Map(icerikler.map((c) => [c.id, c.durum]));
  const s = {};
  for (const is of istekler) {
    const stil = is?.plan?.stil;
    if (typeof stil !== 'string' || !stil) continue;
    const d = Number(is.duzelt_sayisi) || 0;
    const onay = d === 0 && ONAYLI.has(durum.get(is.icerik_id));
    if (!onay && d === 0) continue;
    s[stil] ??= { onay: 0, duzelt: 0 };
    if (onay) s[stil].onay += 1; else s[stil].duzelt += 1;
  }
  return s;
}

// "minimal-koyu 4 onay/0 düzelt; cesur-blok 0 onay/1 düzelt" (boşsa "yok")
export function sayacMetni(sayaclar = {}) {
  const k = Object.keys(sayaclar).sort();
  return k.length ? k.map((a) => `${a} ${sayaclar[a].onay} onay/${sayaclar[a].duzelt} düzelt`).join('; ') : 'yok';
}
