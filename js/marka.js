// Marka sekmesi: yazı tipi, üç renk (zemin, yazı, vurgu) ve logo. Kayıt public.marka'ya (006);
// üretim video/araclar/marka-al.mjs ile aynı kitDegiskenleri() türetmesini kullanır, önizleme burada aynısını gösterir.
// Altta "Öğrendiklerim": markanın ve genel aktif dersleri (zevk_dersi, migration 008; Sil → zevk_dersi_sil) ve stil sayaçları.
import { el, toast, durum } from './ortak.js';
import { BKT_KIT, normalizeHex, kontrast, kitDegiskenleri } from './marka-renk.js';
import { stilSayaclari, stilBaslik } from './stil-sayac.js';

const MARKA_KOD = 'bkt';
const ORNEK = 'Ağaçlı Şişli İğne — Randevunuz hazır';
const VARSAYILAN_LOGO = 'logo.svg';
let liste = null;            // fonts/liste.json
const yuklenen = new Map();  // id → Promise<FontFace>

async function fontListesi() {
  if (!liste) {
    try { liste = await (await fetch('fonts/liste.json')).json(); }
    catch { liste = [{ id: 'inter-tight', ad: 'Inter Tight', aile: 'Marka Inter Tight', dosya: 'InterTight-VF.ttf', olcek: 1 }]; }
  }
  return liste;
}

function fontYukle(f) {
  if (!yuklenen.has(f.id)) {
    const yuz = new FontFace(f.aile, `url(fonts/${f.dosya})`, { weight: '100 900' });
    yuklenen.set(f.id, yuz.load().then((y) => { document.fonts.add(y); return y; }).catch(() => null));
  }
  return yuklenen.get(f.id);
}

const tabloYokMu = (h) => /(does not exist|schema cache|PGRST205)/i.test(`${h?.message || ''} ${h?.code || ''}`);

function ogrendiklerim(db, kod) {
  const kutu = el('section', { sinif: 'kart ogrendiklerim' }, el('h2', {}, 'Öğrendiklerim'),
    el('p', { sinif: 'kucuk-metin' }, 'Plan notlarından ve düzeltmelerden çıkan kurallar; ajan her planda uygular. Sildiğin ders artık uygulanmaz.'));
  const govde = el('div', {}, el('p', { sinif: 'kucuk-metin' }, 'Yükleniyor…'));
  kutu.append(govde);
  (async () => {
    const sec = 'id,ders,marka_kod,kaynak,olusturma';
    const [mk, gn, is] = await Promise.all([
      db.from('zevk_dersi').select(sec).eq('aktif', true).eq('marka_kod', kod).order('olusturma', { ascending: false }),
      db.from('zevk_dersi').select(sec).eq('aktif', true).is('marka_kod', null).order('olusturma', { ascending: false }),
      db.from('istek').select('plan,icerik_id,duzelt_sayisi').eq('marka_kod', kod).eq('uretim_adim', 'video'),
    ]);
    const parcalar = [];
    const dHata = mk.error || gn.error;
    if (dHata) {
      parcalar.push(el('p', { sinif: 'istek-hata' }, tabloYokMu(dHata) ? 'Dersler alınamadı: migration 008 SQL Editor\'da çalıştırılmalı.' : 'Dersler alınamadı: ' + dHata.message));
    } else {
      const dersler = [...mk.data, ...gn.data].sort((a, b) => String(b.olusturma).localeCompare(String(a.olusturma)));
      if (!dersler.length) parcalar.push(el('p', { sinif: 'kucuk-metin' }, 'Henüz ders yok. Plan notların ve düzeltmelerinden genel kurallar burada birikir.'));
      for (const d of dersler) {
        const sil = el('button', { type: 'button', sinif: 'dugme ikincil kucuk' }, 'Sil');
        const satir = el('div', { sinif: 'ders-satir' },
          el('span', {}, d.ders, d.marka_kod == null ? el('span', { sinif: 'ders-genel' }, 'genel') : null), sil);
        sil.addEventListener('click', async () => {
          sil.disabled = true;
          const { error } = await db.rpc('zevk_dersi_sil', { p_id: d.id });
          if (error) { sil.disabled = false; toast('Ders silinemedi: ' + error.message, true); return; }
          satir.remove();
          toast('Ders silindi; artık uygulanmaz.');
        });
        parcalar.push(satir);
      }
    }
    // Stil sayaçları: düzeltmesiz onaylanan / düzeltilen videolar (dinleyicinin ajana verdiğiyle aynı kural)
    let sayaclar = {};
    if (!is.error) {
      const idler = [...new Set((is.data || []).map((x) => x.icerik_id).filter(Boolean))];
      const ic = idler.length ? await db.from('icerik').select('id,durum').in('id', idler) : { data: [] };
      if (!ic.error) sayaclar = stilSayaclari((is.data || []).filter((x) => x.icerik_id), ic.data || []);
    }
    const stiller = Object.keys(sayaclar).sort();
    parcalar.push(el('div', { sinif: 'stil-sayaclari' }, el('b', {}, 'Stiller'),
      ...(stiller.length ? stiller.map((a) => el('p', {}, `${stilBaslik(a)}: ${sayaclar[a].onay} onay, ${sayaclar[a].duzelt} düzelt`))
        : [el('p', { sinif: 'kucuk-metin' }, 'Henüz onaylanan ya da düzeltilen video yok.')])));
    govde.replaceChildren(...parcalar);
  })();
  return kutu;
}

export async function markaSekmesi(kok, db) {
  const [fontlar, kitY, logoY] = await Promise.all([
    fontListesi(),
    db.from('marka').select('*').eq('marka_kod', MARKA_KOD).maybeSingle(),
    db.from('malzeme').select('id,ad,dosya_yolu,mime').eq('tur', 'logo').order('olusturma', { ascending: false }),
  ]);
  if (durum.sekme !== 'marka') return; // geç gelen yanıt başka sekmeyi ezmesin
  const hata = kitY.error || logoY.error;
  if (hata) {
    const tabloYok = /marka/.test(hata.message) && /(does not exist|schema cache|PGRST205)/i.test(hata.message + (hata.code || ''));
    kok.replaceChildren(el('div', { sinif: 'bos' }, el('b', {}, 'Marka kiti açılamadı'),
      tabloYok ? 'Veritabanında marka tablosu yok: migration 006 SQL Editor\'da çalıştırılmalı.' : hata.message));
    return;
  }
  const logolar = (logoY.data || []).filter((m) => /^image\/(png|jpeg|webp)$/.test(m.mime));
  const kayitli = kitY.data;

  // --- Form ---
  const font = el('select', { id: 'marka-font', 'aria-label': 'Yazı tipi' },
    ...fontlar.map((f) => el('option', { value: f.id }, f.ad)));
  const renkAlani = (ad, etiket) => {
    const hex = el('input', { type: 'text', id: `marka-${ad}`, inputmode: 'text', autocomplete: 'off', spellcheck: 'false', maxlength: '7', 'aria-label': `${etiket} (hex)` });
    const secici = el('input', { type: 'color', id: `marka-${ad}-renk`, 'aria-label': etiket });
    secici.addEventListener('input', () => { hex.value = secici.value; guncelle(); });
    hex.addEventListener('input', () => { const n = normalizeHex(hex.value); if (n) secici.value = n; guncelle(); });
    return { hex, secici, satir: el('div', { sinif: 'marka-renk' }, el('label', { for: `marka-${ad}` }, etiket), el('div', { sinif: 'marka-renk-giris' }, secici, hex)) };
  };
  const zemin = renkAlani('zemin', 'Zemin');
  const yazi = renkAlani('yazi', 'Yazı');
  const vurgu = renkAlani('vurgu', 'Vurgu');
  const logo = el('select', { id: 'marka-logo', 'aria-label': 'Logo' },
    el('option', { value: '' }, 'BKT varsayılan logosu'),
    ...logolar.map((m) => el('option', { value: m.id }, m.ad)));
  const durumSatiri = el('div', { sinif: 'marka-durum', role: 'status' });
  const tonlar = el('div', { sinif: 'marka-tonlar' });
  const kaydet = el('button', { type: 'button', sinif: 'dugme ana tam' }, 'Kaydet');
  const sifirla = el('button', { type: 'button', sinif: 'dugme ikincil tam' }, 'Varsayılana dön');

  // --- Önizleme: 9:16 video karesi + 4:5 carousel kapağı ---
  const logoImg = () => el('img', { sinif: 'onizleme-logo', alt: '' });
  const dikey = el('div', { sinif: 'onizleme-kart onizleme-dikey', 'aria-label': 'Video önizlemesi' },
    el('span', { sinif: 'onizleme-seri' }, 'KOBİ İPUCU'),
    el('p', { sinif: 'onizleme-baslik' }, 'Randevular ', el('span', { sinif: 'onizleme-vurgu' }, 'karışıyor'), ' mu?'),
    el('p', { sinif: 'onizleme-alt' }, ORNEK),
    el('span', { sinif: 'onizleme-hap' }, 'Yorumlara yazın'),
    logoImg());
  const kapak = el('div', { sinif: 'onizleme-kart onizleme-kapak', 'aria-label': 'Carousel kapağı önizlemesi' },
    el('p', { sinif: 'onizleme-baslik' }, 'Siteniz ', el('span', { sinif: 'onizleme-vurgu' }, 'görünüyor'), ' mu?'),
    el('p', { sinif: 'onizleme-alt' }, ORNEK),
    logoImg());

  function doldur(k) {
    font.value = fontlar.some((f) => f.id === k.yazi_tipi) ? k.yazi_tipi : BKT_KIT.yazi_tipi;
    for (const [alan, deger] of [[zemin, k.renk_zemin], [yazi, k.renk_yazi], [vurgu, k.renk_vurgu]]) {
      alan.hex.value = deger; alan.secici.value = normalizeHex(deger) || '#000000';
    }
    logo.value = logolar.some((m) => m.id === k.logo_malzeme_id) ? k.logo_malzeme_id : '';
  }

  let logoNo = 0;
  async function logoGuncelle() {
    const no = ++logoNo;
    const m = logolar.find((x) => x.id === logo.value);
    let src = VARSAYILAN_LOGO;
    if (m) {
      const { data } = await db.storage.from('malzeme').createSignedUrl(m.dosya_yolu, 3600);
      if (no !== logoNo) return;
      src = data?.signedUrl || VARSAYILAN_LOGO;
    }
    for (const img of kok.querySelectorAll('.onizleme-logo')) img.src = src;
  }

  function guncelle() {
    const f = fontlar.find((x) => x.id === font.value) || fontlar[0];
    fontYukle(f);
    const s = kitDegiskenleri({ yazi_tipi: f.id, renk_zemin: zemin.hex.value, renk_yazi: yazi.hex.value, renk_vurgu: vurgu.hex.value });
    const mesajlar = [];
    if (s.engel) mesajlar.push([s.engel, true]);
    for (const u of s.uyarilar) mesajlar.push([u, false]);
    const z = normalizeHex(zemin.hex.value);
    if (!s.engel && !logo.value && z && kontrast(z, '#ffffff') < 3) {
      mesajlar.push(['BKT logosu açık zeminde görünmez; Malzeme\'ye koyu renkli logo yükleyip burada seçin.', false]);
    }
    durumSatiri.replaceChildren(...mesajlar.map(([m, engel]) => el('p', { sinif: engel ? 'engel' : 'uyari' }, m)));
    kaydet.disabled = !!s.engel;
    if (s.engel) return;

    const d = s.degiskenler;
    const aile = `"${f.aile}", ${f.id === 'playfair-display' ? 'serif' : 'sans-serif'}`;
    for (const kart of [dikey, kapak]) {
      kart.style.setProperty('--m-zemin', d.marka_zemin);
      kart.style.setProperty('--m-yazi', d.marka_yazi);
      kart.style.setProperty('--m-yazi-2', d.marka_yazi_2);
      kart.style.setProperty('--m-cizgi', d.marka_cizgi);
      kart.style.setProperty('--m-vurgu', d.marka_vurgu);
      kart.style.setProperty('--m-vurgu-yazi', d.marka_vurgu_yazi);
      kart.style.setProperty('--m-vurgu-ustu', d.marka_vurgu_ustu);
      kart.style.setProperty('--m-olcek', String(f.olcek));
      kart.style.fontFamily = aile;
    }
    tonlar.replaceChildren(...[
      ['İkincil yazı', d.marka_yazi_2], ['Çizgi', d.marka_cizgi], ['Vurgu kelime', d.marka_vurgu_yazi], ['Hap yazısı', d.marka_vurgu_ustu],
    ].map(([ad, renk]) => el('span', { sinif: 'marka-ton', title: renk }, el('i', { style: `background:${renk}` }), ad)));
  }

  font.addEventListener('change', guncelle);
  logo.addEventListener('change', () => { guncelle(); logoGuncelle(); });
  sifirla.addEventListener('click', () => { doldur({ ...BKT_KIT, logo_malzeme_id: null }); guncelle(); logoGuncelle(); });
  kaydet.addEventListener('click', async () => {
    const renkler = [zemin, yazi, vurgu].map((a) => normalizeHex(a.hex.value));
    if (renkler.includes(null)) { toast('Geçersiz renk', true); return; }
    kaydet.disabled = true;
    const { error } = await db.from('marka').upsert({
      marka_kod: MARKA_KOD, yazi_tipi: font.value,
      renk_zemin: renkler[0], renk_yazi: renkler[1], renk_vurgu: renkler[2],
      logo_malzeme_id: logo.value || null,
    }, { onConflict: 'marka_kod' });
    kaydet.disabled = false;
    if (error) { toast('Kaydedilemedi: ' + error.message, true); return; }
    toast('Marka kiti kaydedildi');
  });

  doldur(kayitli || { ...BKT_KIT, logo_malzeme_id: null });
  kok.replaceChildren(
    el('section', { sinif: 'kart marka-form' },
      el('h2', {}, 'Marka kiti'),
      el('p', { sinif: 'kucuk-metin' }, 'Videolar ve carousel\'lar bu yazı tipi, renkler ve logoyla üretilir. Ara tonlar otomatik hesaplanır.'),
      el('label', { for: 'marka-font' }, 'Yazı tipi'), font,
      zemin.satir, yazi.satir, vurgu.satir,
      tonlar,
      el('label', { for: 'marka-logo', sinif: 'ust-bosluk' }, 'Logo (Malzeme\'deki logolar)'), logo,
      durumSatiri,
      el('div', { sinif: 'marka-dugmeler' }, kaydet, sifirla)),
    el('section', { sinif: 'marka-onizleme' }, dikey, kapak),
    ogrendiklerim(db, MARKA_KOD));
  guncelle();
  logoGuncelle();
}
