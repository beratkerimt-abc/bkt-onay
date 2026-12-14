// Marka kiti renk türetme: kullanıcının 3 rengi (zemin, yazı, vurgu) → şablonların 8 marka_* değişkeni.
// Saf modül (DOM yok): panel (Marka sekmesi) ve Node (video/araclar/marka-al.mjs) birlikte kullanır.

export const BKT_KIT = { yazi_tipi: 'inter-tight', renk_zemin: '#0b0b0e', renk_yazi: '#ffffff', renk_vurgu: '#6c63ff' };

// Şablonların bugünkü elle seçilmiş tonları; BKT renklerinde türetme yerine bunlar kullanılır (görünüm birebir kalsın)
export const BKT_DEGISKENLER = {
  marka_yazi_tipi: 'inter-tight',
  marka_zemin: '#0b0b0e',
  marka_yazi: '#ffffff',
  marka_yazi_2: '#b9bcc4',
  marka_cizgi: '#2b2f38',
  marka_vurgu: '#6c63ff',
  marka_vurgu_yazi: '#8a82ff',
  marka_vurgu_ustu: '#ffffff',
};

const ESIK_YAZI = 4.5; // küçük metin (WCAG AA)
const ESIK_BUYUK = 3; // büyük/kalın metin

export function normalizeHex(s) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(s ?? '').trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return '#' + h.toLowerCase();
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexYap = (r) => '#' + r.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
export const karistir = (a, b, t) => { const x = rgb(a), y = rgb(b); return hexYap(x.map((v, i) => v + (y[i] - v) * t)); };

export function parlaklik(hex) {
  const [r, g, b] = rgb(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function kontrast(a, b) {
  const [x, y] = [parlaklik(a), parlaklik(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

// on'u arka üzerinde eşiğe getirir: beyaza ya da siyaha doğru, hangisi daha az karışımla tutarsa (biri her zaman ≥ 4,58)
export function kontrastaGetir(on, arka, esik) {
  if (kontrast(on, arka) >= esik) return on;
  let en = null;
  for (const uc of ['#ffffff', '#000000']) {
    for (let i = 1; i <= 20; i++) {
      const aday = karistir(on, uc, i / 20);
      if (kontrast(aday, arka) >= esik) { if (!en || i < en.i) en = { i, aday }; break; }
    }
  }
  return en ? en.aday : (kontrast('#ffffff', arka) >= kontrast('#000000', arka) ? '#ffffff' : '#000000');
}

export function kitDegiskenleri(kit) {
  const zemin = normalizeHex(kit?.renk_zemin), yazi = normalizeHex(kit?.renk_yazi), vurgu = normalizeHex(kit?.renk_vurgu);
  if (!zemin || !yazi || !vurgu) return { degiskenler: null, engel: 'Geçersiz renk', uyarilar: [] };
  if (kontrast(yazi, zemin) < ESIK_YAZI) return { degiskenler: null, engel: 'Yazı zeminde okunmuyor', uyarilar: [] };
  const yazi_tipi = kit.yazi_tipi || BKT_KIT.yazi_tipi;

  if (zemin === BKT_KIT.renk_zemin && yazi === BKT_KIT.renk_yazi && vurgu === BKT_KIT.renk_vurgu) {
    return { degiskenler: { ...BKT_DEGISKENLER, marka_yazi_tipi: yazi_tipi }, engel: null, uyarilar: [] };
  }

  // İkincil yazı: yazıdan zemine doğru en fazla %45, okunurluk (4,5) korunarak en yumuşak ton
  let yazi_2 = yazi;
  for (let t = 0.45; t > 0.001; t -= 0.05) {
    const aday = karistir(yazi, zemin, t);
    if (kontrast(aday, zemin) >= ESIK_YAZI) { yazi_2 = aday; break; }
  }
  const cizgi = karistir(zemin, yazi, 0.15);

  // Vurgu kelimesi (büyük metin): vurgu zeminde okunmuyorsa yazıya doğru kaydırılır
  let vurgu_yazi = yazi;
  for (let t = 0; t <= 0.9001; t += 0.1) {
    const aday = karistir(vurgu, yazi, t);
    if (kontrast(aday, zemin) >= ESIK_BUYUK) { vurgu_yazi = aday; break; }
  }

  // Hap (vurgu dolgusu) üstündeki yazı: yazı ya da zeminden hangisi daha okunaklıysa
  const vurgu_ustu = kontrast(yazi, vurgu) >= kontrast(zemin, vurgu) ? yazi : zemin;
  const uyarilar = kontrast(vurgu_ustu, vurgu) < ESIK_BUYUK ? ['Hap yazısı zor okunuyor'] : [];

  return {
    degiskenler: {
      marka_yazi_tipi: yazi_tipi,
      marka_zemin: zemin,
      marka_yazi: yazi,
      marka_yazi_2: yazi_2,
      marka_cizgi: cizgi,
      marka_vurgu: vurgu,
      marka_vurgu_yazi: vurgu_yazi,
      marka_vurgu_ustu: vurgu_ustu,
    },
    engel: null,
    uyarilar,
  };
}
