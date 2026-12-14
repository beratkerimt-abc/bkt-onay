// İşler: tek akış. Üstte "+ Yeni içerik" ve bilgisayar durumu (kalıcı: yeniden çizimde yazılan metin kaybolmaz),
// altta Senden bekleyenler / Üretiliyor / Biten. Gruplar is-ayir.js'te; kartların içi onay.js ve istek.js'te.
import { $, el, durum, baglanti, toast } from './ortak.js';
import { isleriAyir } from './is-ayir.js';
import { bekleyenKart, gecmisKart } from './onay.js';
import { istekFormu, istekKarti, gostergeYaz } from './istek.js';

const AKTIF = ['onay_bekliyor', 'onaylandi', 'planlandi', 'duzelt'];
const BITEN = ['yayinlandi', 'reddedildi', 'arsiv'];
const AYAR_ALT = ['marka', 'takvim', 'kanit'];

export async function yukle() {
  if (durum.yukleniyor) return;
  durum.yukleniyor = true;
  $('#yenile').disabled = true;
  try {
    const db = baglanti.db;
    const [a, b, i, n, m] = await Promise.all([
      db.from('icerik').select('*').in('durum', AKTIF)
        .order('tarih', { ascending: true }).order('onay_bekliyor_zamani', { ascending: true }),
      db.from('icerik').select('*').in('durum', BITEN).order('guncelleme', { ascending: false }).limit(20),
      db.from('istek').select('*').order('olusturma', { ascending: false }).limit(30),
      db.from('uretici_nabiz').select('*').eq('id', 'pc').maybeSingle(),
      db.from('marka').select('marka_kod').order('marka_kod'),
    ]);
    for (const y of [a, b, i]) if (y.error) throw y.error;
    const istekler = i.data || [];
    // Öğrendim satırları: bu isteklerin notlarından çıkan aktif dersler (okunamazsa satır yok)
    const idler = istekler.map((x) => x.id);
    const d = idler.length ? await db.from('zevk_dersi').select('id,ders,marka_kod,istek_id').eq('aktif', true).in('istek_id', idler) : { data: [] };
    const dersler = new Map();
    for (const z of (!d.error && d.data) || []) dersler.set(z.istek_id, [...(dersler.get(z.istek_id) || []), z]);
    Object.assign(durum, {
      icerikler: [...(a.data || []), ...(b.data || [])],
      istekler,
      dersler,
      nabiz: n,
      // Marka tablosu yoksa ya da okunamazsa yalnız BKT
      markalar: [...new Set(['bkt', ...((!m.error && m.data) || []).map((x) => x.marka_kod).filter(Boolean)])],
      sonYukleme: Date.now(),
    });
    ciz();
  } catch (e) {
    toast('Liste alınamadı: ' + ((e && e.message) || e), true);
  } finally {
    durum.yukleniyor = false;
    $('#yenile').disabled = false;
  }
}

function sayacYaz(n) {
  $('#sayac').textContent = String(n);
  $('#sayac').hidden = n === 0;
  document.title = (n ? `(${n}) ` : '') + 'BKT Onay';
  for (const b of document.querySelectorAll('.sekme')) {
    const s = b.dataset.sekme;
    b.setAttribute('aria-selected', String(s === durum.sekme || (s === 'ayarlar' && AYAR_ALT.includes(durum.sekme))));
  }
}

// Karar/paylaşım sonrası: satırı yerinde değiştir ve yeniden çiz; null gelirse listeyi baştan yükle
function guncelle(satir) {
  if (!satir) { yukle(); return; }
  const var_ = durum.icerikler.some((x) => x.id === satir.id);
  durum.icerikler = var_ ? durum.icerikler.map((x) => (x.id === satir.id ? satir : x)) : [satir, ...durum.icerikler];
  ciz();
}

export function ciz() {
  const g = isleriAyir(durum);
  sayacYaz(g.bekleyen.length);
  if (durum.sekme !== 'isler') return;
  const kap = $('#kartlar');
  if (!kap.querySelector('#is-ust')) kap.replaceChildren(ustKisim(), el('div', { id: 'is-liste' }));
  if (durum.nabiz) gostergeYaz($('#uretici-durum'), durum.nabiz);
  const liste = $('#is-liste');
  const bitenAcik = !!(liste.querySelector('#biten') || {}).open;
  const kart = (is) => {
    const k = is.icerik
      ? (is.tur === 'onay' ? bekleyenKart(is.icerik, guncelle) : gecmisKart(is.icerik, guncelle))
      : istekKarti(is.istek, baglanti.db, yukle, durum.dersler.get(is.istek.id) || []);
    k.dataset.tur = is.tur;
    return k;
  };
  liste.replaceChildren(...[
    el('section', { id: 'bekleyen', sinif: 'is-bolum' },
      el('h2', { sinif: 'bolum-baslik' }, `Senden bekleyenler (${g.bekleyen.length})`),
      ...(g.bekleyen.length ? g.bekleyen.map(kart)
        : [el('div', { sinif: 'bos' }, el('b', {}, 'Senden bekleyen iş yok'), 'Yeni içerik iste; plan ya da video hazır olunca burada görünür.')])),
    g.uretiliyor.length > 0 && el('section', { id: 'uretiliyor', sinif: 'is-bolum' },
      el('h2', { sinif: 'bolum-baslik' }, `Üretiliyor (${g.uretiliyor.length})`), ...g.uretiliyor.map(kart)),
    g.biten.length > 0 && el('details', { id: 'biten', sinif: 'is-bolum', open: bitenAcik },
      el('summary', { sinif: 'bolum-baslik' }, `Biten (${g.biten.length})`), ...g.biten.map(kart)),
  ].filter(Boolean));
}

function ustKisim() {
  const ac = el('button', { type: 'button', sinif: 'dugme ana tam', 'aria-expanded': 'false', 'aria-controls': 'yeni-icerik' }, '+ Yeni içerik');
  const goster = (acik) => { kap.hidden = !acik; ac.setAttribute('aria-expanded', String(acik)); };
  // Gönderince form kapanır; yeni iş listede görünür
  const kap = el('div', { id: 'yeni-icerik', hidden: true },
    istekFormu(baglanti.db, { markalar: durum.markalar, sonra: () => { goster(false); return yukle(); } }));
  ac.addEventListener('click', () => {
    goster(kap.hidden);
    if (!kap.hidden) kap.querySelector('textarea').focus();
  });
  return el('div', { id: 'is-ust' }, ac, kap,
    el('p', { id: 'uretici-durum', sinif: 'uretici-durum', role: 'status' }, 'Bilgisayar durumu alınıyor…'));
}
