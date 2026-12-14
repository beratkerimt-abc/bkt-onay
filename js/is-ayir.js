// İşler akışı: istek ve içerik satırlarını üç gruba ayırır (saf; DOM yok).
//   bekleyen   — Berat'tan bir şey bekleyen: plan hazır, video onayı, paylaşım, hata
//   uretiliyor — bilgisayarda ya da haftalık planda sırada olan; düzeltmedeki içerik
//   biten      — paylaşılan, reddedilen, süresi dolan; ele alınmış haftalık istekler
// Videosu üretilmiş istek, içeriği yüklüyse ayrı iş sayılmaz (içerik kartı görünür).
const BEKLEYEN_SIRA = ['plan', 'onay', 'paylas', 'hata'];

export function isleriAyir({ icerikler = [], istekler = [] } = {}) {
  const bekleyen = []; const uretiliyor = []; const biten = [];
  const yuklu = new Set(icerikler.map((r) => r.id));
  for (const icerik of icerikler) {
    const d = icerik.durum;
    if (d === 'onay_bekliyor') bekleyen.push({ tur: 'onay', icerik });
    else if (d === 'onaylandi' || d === 'planlandi') bekleyen.push({ tur: 'paylas', icerik });
    else if (d === 'duzelt') uretiliyor.push({ tur: 'duzelt', icerik });
    else if (d === 'yayinlandi' || d === 'reddedildi' || d === 'arsiv') biten.push({ tur: 'bitti', icerik });
  }
  for (const istek of istekler) {
    if (!istek.hemen) {
      if (istek.durum === 'yeni') uretiliyor.push({ tur: 'haftalik', istek });
      else biten.push({ tur: 'bitti', istek });
      continue;
    }
    const planAdimi = istek.uretim_adim === 'plan';
    if (istek.uretim_durum === 'hazir' && !planAdimi) {
      if (!yuklu.has(istek.icerik_id)) biten.push({ tur: 'bitti', istek });
    } else if (istek.uretim_durum === 'hazir' && planAdimi && istek.plan) bekleyen.push({ tur: 'plan', istek });
    else if (istek.uretim_durum === 'hata') bekleyen.push({ tur: 'hata', istek });
    else uretiliyor.push({ tur: 'uretim', istek });
  }
  // Array.prototype.sort kararlıdır: tür içinde giriş sırası korunur
  bekleyen.sort((a, b) => BEKLEYEN_SIRA.indexOf(a.tur) - BEKLEYEN_SIRA.indexOf(b.tur));
  return { bekleyen, uretiliyor, biten };
}
