// Onay sekmeleri: bekleyen içerikler ve son kararlar.
import {
  $, el, durum, baglanti, guvenliUrl, tarihYaz, zamanYaz, toast,
  ARSIV_SAAT, PLATFORMLAR, SINIR, AYAK, FORMAT, DURUM, YER_TUTUCU, YER_TUTUCU_BOL,
} from './ortak.js';

export async function yukle() {
  if (durum.yukleniyor) return;
  durum.yukleniyor = true;
  $('#yenile').disabled = true;
  try {
    const db = baglanti.db;
    const [b, g] = await Promise.all([
      db.from('icerik').select('*').eq('durum', 'onay_bekliyor')
        .order('tarih', { ascending: true }).order('onay_bekliyor_zamani', { ascending: true }),
      db.from('icerik').select('*').in('durum', Object.keys(DURUM))
        .order('guncelleme', { ascending: false }).limit(20),
    ]);
    if (b.error) throw b.error;
    if (g.error) throw g.error;
    durum.bekleyen = b.data || [];
    durum.gecmis = g.data || [];
    durum.sonYukleme = Date.now();
    ciz();
  } catch (e) {
    toast('Liste alınamadı: ' + ((e && e.message) || e), true);
  } finally {
    durum.yukleniyor = false;
    $('#yenile').disabled = false;
  }
}

export function sayaclariGuncelle() {
  const n = durum.bekleyen.length;
  $('#sayac').textContent = String(n);
  $('#sayac').hidden = n === 0;
  document.title = (n ? `(${n}) ` : '') + 'BKT Onay';
  for (const b of document.querySelectorAll('.sekme')) b.setAttribute('aria-selected', String(b.dataset.sekme === durum.sekme));
}

export function ciz() {
  sayaclariGuncelle();
  if (durum.sekme !== 'bekleyen' && durum.sekme !== 'gecmis') return; // diğer sekmeler kendi modülünde
  const kap = $('#kartlar');
  kap.replaceChildren();
  if (durum.sekme === 'bekleyen') {
    if (!durum.bekleyen.length) {
      kap.append(el('div', { sinif: 'bos' }, el('b', {}, 'Bekleyen içerik yok'), 'Prodüktör yeni içerikleri her sabah 07:50\'den sonra buraya bırakır.'));
    } else {
      for (const r of durum.bekleyen) kap.append(bekleyenKart(r));
    }
  } else if (!durum.gecmis.length) {
    kap.append(el('div', { sinif: 'bos' }, el('b', {}, 'Henüz karar yok'), 'Verdiğin son 20 karar burada görünür.'));
  } else {
    for (const r of durum.gecmis) kap.append(gecmisKart(r));
  }
}

// ---------- kart parçaları ----------
function etiketler(r, ilk) {
  return el('div', { sinif: 'etiketler' },
    ilk,
    el('span', { sinif: 'etiket' }, tarihYaz(r.tarih)),
    el('span', { sinif: 'etiket vurgu' }, AYAK[r.ayak] || r.ayak),
    el('span', { sinif: 'etiket' }, FORMAT[r.format] || r.format),
    r.proje_kodu && el('span', { sinif: 'etiket' }, r.proje_kodu),
    r.ai_etiketi && el('span', { sinif: 'etiket sari' }, 'Yapay zekâ etiketi'));
}

function notKutusu(baslik, metin, ton) {
  return el('div', { sinif: 'not-kutu' + (ton ? ' ' + ton : '') }, el('b', {}, baslik), metin);
}

function medyaKutusu(medya) {
  const liste = (Array.isArray(medya) ? medya : [])
    .map((m) => ({ ...(m || {}), url: guvenliUrl(m && m.url) }))
    .filter((m) => m.url);
  const kutu = el('div', { sinif: 'medya' });
  if (!liste.length) {
    kutu.append(el('div', { sinif: 'medya-yok' }, 'Medya yok.'));
    return kutu;
  }
  const videoMu = (m) => m.tur === 'video' || /\.(mp4|webm|mov)(\?|#|$)/i.test(m.url);
  for (const v of liste.filter(videoMu)) {
    // #t=0.1: iOS Safari'de ilk kareyi kapak olarak gösterir
    const video = el('video', { src: v.url + '#t=0.1', controls: true, playsinline: true, preload: 'metadata' });
    video.addEventListener('error', () => video.replaceWith(el('div', { sinif: 'medya-yok' }, 'Video yüklenemedi.')), { once: true });
    kutu.append(video);
  }
  const gorseller = liste.filter((m) => !videoMu(m)).sort((a, b) => (a.sira || 0) - (b.sira || 0));
  if (gorseller.length) {
    const serit = el('div', { sinif: 'slaytlar' });
    gorseller.forEach((g, i) => {
      const img = el('img', { src: g.url, alt: `Slayt ${i + 1}`, loading: 'lazy', decoding: 'async' });
      img.addEventListener('error', () => { img.alt = `Slayt ${i + 1} yüklenemedi`; }, { once: true });
      serit.append(img);
    });
    kutu.append(serit, gorseller.length > 1 && el('div', { sinif: 'medya-alt' }, `${gorseller.length} slayt · yana kaydır`));
  }
  return kutu;
}

function metinParcalari(t) {
  return t.split(YER_TUTUCU_BOL).map((p, i) => (i % 2 ? el('mark', { sinif: 'yer-tutucu' }, p) : p)).filter((p) => p !== '');
}

function metinKutusu(metinler) {
  const m = metinler && typeof metinler === 'object' ? metinler : {};
  const mevcut = PLATFORMLAR.filter(([k]) => typeof m[k] === 'string' && m[k].trim());
  if (!mevcut.length) return el('div', { sinif: 'medya-yok' }, 'Platform metni yok.');
  const sekmeler = el('div', { sinif: 'platformlar', role: 'tablist' });
  const govde = el('div', { sinif: 'metin', role: 'tabpanel', tabindex: '0' });
  const alt = el('div', { sinif: 'metin-alt' });
  function sec(k) {
    for (const b of sekmeler.children) b.setAttribute('aria-selected', String(b.dataset.k === k));
    const t = m[k];
    govde.replaceChildren(...metinParcalari(t));
    govde.scrollTop = 0;
    const n = [...t].length;
    alt.replaceChildren(
      el('span', { sinif: 'uyari' }, YER_TUTUCU.test(t) ? 'Sarı kısım onayda senin cümlenle değişir.' : ''),
      el('span', { sinif: n > SINIR[k] ? 'asim' : null }, `${n} / ${SINIR[k]}`));
  }
  for (const [k, ad] of mevcut) {
    sekmeler.append(el('button', { type: 'button', sinif: 'platform', role: 'tab', 'data-k': k, onclick: () => sec(k) },
      ad, YER_TUTUCU.test(m[k]) ? el('span', { sinif: 'nokta', title: 'Kendi cümlen eksik' }, ' •') : ''));
  }
  sec(mevcut[0][0]);
  return el('div', {}, sekmeler, govde, alt);
}

function sureSatiri(t) {
  if (!t) return null;
  const kalan = new Date(t).getTime() + ARSIV_SAAT * 3600e3 - Date.now();
  const saat = Math.floor(kalan / 3600e3);
  let metin;
  if (kalan <= 0) metin = 'Süresi doldu. Prodüktör bir sonraki çalışmasında arşive atar.';
  else if (saat < 1) metin = 'Arşive düşmesine 1 saatten az kaldı.';
  else metin = `Karar vermezsen ${saat} saat sonra arşive düşer.`;
  return el('div', { sinif: 'sure' + (kalan < 6 * 3600e3 ? ' yakin' : '') }, metin);
}

// A/B: iki seçenek yan yana (dar ekranda kaydırmalı); seçim onaydan önce zorunlu
function secenekBolumu(r, secim, degisti) {
  const kutu = el('div', { sinif: 'secenekler', role: 'radiogroup', 'aria-label': 'Seçenekler' });
  const ogeler = r.secenekler.map((s) => {
    const isaret = el('span', { sinif: 'secenek-isaret' }, 'Seç');
    const oge = el('div', { sinif: 'secenek', role: 'radio', tabindex: '0', 'aria-checked': 'false', 'data-kod': s.kod },
      el('div', { sinif: 'secenek-ust' }, el('span', { sinif: 'secenek-kod' }, s.kod), isaret),
      s.kanca && el('p', { sinif: 'kanca' }, s.kanca),
      medyaKutusu(s.medya));
    const sec = () => {
      secim.kod = s.kod;
      for (const x of ogeler) {
        const bu = x.dataset.kod === s.kod;
        x.setAttribute('aria-checked', String(bu));
        x.querySelector('.secenek-isaret').textContent = bu ? 'Seçildi' : 'Seç';
      }
      degisti();
    };
    oge.addEventListener('click', sec);
    oge.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sec(); } });
    return oge;
  });
  kutu.append(...ogeler);
  return kutu;
}

// ---------- karar ----------
// secim: A/B kartında { kod }, tek seçenekli kartta null; metinler(): o an gösterilen seçeneğin metinleri
function kararBolumu(r, secim, metinler) {
  const alan = el('div', { sinif: 'karar-alan', hidden: true });
  let acik = null;
  const dugmeler = {
    onayla: el('button', { type: 'button', sinif: 'dugme ana', 'aria-expanded': 'false', disabled: !!secim && !secim.kod }, 'Onayla'),
    duzelt: el('button', { type: 'button', sinif: 'dugme ikincil', 'aria-expanded': 'false' }, 'Düzelt'),
    reddet: el('button', { type: 'button', sinif: 'dugme tehlike', 'aria-expanded': 'false' }, 'Reddet'),
  };
  const secenekKodu = () => (secim ? secim.kod : null);
  function kapat() {
    acik = null;
    alan.hidden = true;
    alan.replaceChildren();
    for (const d of Object.values(dugmeler)) d.setAttribute('aria-expanded', 'false');
  }
  function vazgec() { return el('button', { type: 'button', sinif: 'dugme ikincil', onclick: kapat }, 'Vazgeç'); }
  function form(tur) {
    if (tur === 'onayla') {
      const gonder = el('button', { type: 'button', sinif: 'dugme ana' }, 'Onayla ve planlat');
      const li = (metinler() || {}).linkedin;
      const secimNotu = secim && el('p', { sinif: 'ipucu' }, `Seçenek ${secim.kod} onaylanacak.`);
      if (typeof li === 'string' && YER_TUTUCU.test(li)) {
        const ek = el('textarea', { id: `ek-${r.id}`, rows: '3', maxlength: '600', placeholder: 'Ör. Geçen ay bir kliniğin randevu formunu kurarken şunu gördüm: …' });
        gonder.addEventListener('click', () => karar(r, 'onaylandi', null, ek.value, gonder, { secenek: secenekKodu() }));
        return [secimNotu, el('label', { for: `ek-${r.id}` }, 'LinkedIn için kendi cümlen'), ek,
          el('p', { sinif: 'ipucu' }, 'Metindeki sarı kısmın yerine geçer. Boş bırakırsan o kısım silinir.'),
          el('div', { sinif: 'satir' }, vazgec(), gonder)].filter(Boolean);
      }
      gonder.addEventListener('click', () => karar(r, 'onaylandi', null, null, gonder, { secenek: secenekKodu() }));
      return [secimNotu, el('p', { sinif: 'ipucu' }, 'Onaylayınca Son kararlar sekmesinde indirme ve metin kopyalama düğmeleri çıkar.'),
        el('div', { sinif: 'satir' }, vazgec(), gonder)].filter(Boolean);
    }
    if (tur === 'duzelt') {
      const not = el('textarea', { id: `not-${r.id}`, rows: '4', maxlength: '1000', placeholder: 'Ör. Kanca daha kısa olsun, 3. maddeyi çıkar.' });
      const kural = el('input', { type: 'checkbox', id: `kh-${r.id}` });
      const gonder = el('button', { type: 'button', sinif: 'dugme ana', disabled: true }, 'Düzeltmeye gönder');
      not.addEventListener('input', () => { gonder.disabled = !not.value.trim(); });
      gonder.addEventListener('click', () => karar(r, 'duzelt', not.value, null, gonder, { kuralHatasi: kural.checked }));
      return [el('label', { for: `not-${r.id}` }, 'Ne değişsin?'), not,
        el('label', { sinif: 'kutu-satir', for: `kh-${r.id}` }, kural, 'Kural hatası (yanlış iddia, izin, sektör kuralı)'),
        el('p', { sinif: 'ipucu' }, 'Yazar ajan ertesi sabah bu notla yeniden yazar; içerik tekrar önüne gelir.'),
        el('div', { sinif: 'satir' }, vazgec(), gonder)];
    }
    const not = el('textarea', { id: `ret-${r.id}`, rows: '3', maxlength: '1000', placeholder: 'Ör. Konu bu hafta için uygun değil.' });
    const gonder = el('button', { type: 'button', sinif: 'dugme tehlike-dolu' }, 'Reddet');
    gonder.addEventListener('click', () => karar(r, 'reddedildi', not.value, null, gonder));
    return [el('label', { for: `ret-${r.id}` }, 'Neden? (isteğe bağlı)'), not,
      el('p', { sinif: 'ipucu' }, 'Bu içerik yayınlanmaz. Nedeni Analist haftalık raporda kullanır.'),
      el('div', { sinif: 'satir' }, vazgec(), gonder)];
  }
  function ac(tur) {
    if (acik === tur) { kapat(); return; }
    acik = tur;
    for (const [k, d] of Object.entries(dugmeler)) d.setAttribute('aria-expanded', String(k === tur));
    alan.replaceChildren(...form(tur));
    alan.hidden = false;
    const ta = alan.querySelector('textarea');
    if (ta) ta.focus();
    else alan.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  for (const [k, d] of Object.entries(dugmeler)) d.addEventListener('click', () => ac(k));
  return {
    dom: el('div', {}, el('div', { sinif: 'kararlar' }, dugmeler.onayla, dugmeler.duzelt, dugmeler.reddet), alan),
    // Seçim değişince Onayla açılır; açık onay formu eski seçeneğe göre kurulduğu için kapanır
    secimDegisti() { dugmeler.onayla.disabled = false; if (acik === 'onayla') kapat(); },
  };
}

export function kararHatasi(e) {
  const m = (e && e.message) || String(e);
  if (/onay beklemiyor/.test(m)) return 'Bu içerik artık onay beklemiyor (süresi dolmuş olabilir). Liste yenilendi.';
  if (/yetkisiz/.test(m)) return 'Bu hesabın karar yetkisi yok.';
  if (/secenek gerekli/.test(m)) return 'Önce A ya da B seçeneğini seçin.';
  if (/paylasilacak durumda degil/.test(m)) return 'Bu içerik paylaşılacak durumda değil (onaylı değil).';
  if (e && e.code === 'PGRST202') return 'Veritabanı güncel değil: migration 004 uygulanmamış.';
  if (/jwt|token/i.test(m)) return 'Oturumun süresi doldu. Çıkış yapıp tekrar gir.';
  if (/fetch|network/i.test(m)) return 'Bağlantı kurulamadı. Karar kaydedilmedi.';
  return 'Kaydedilemedi: ' + m;
}

const KARAR_MESAJI = {
  onaylandi: 'Onaylandı. Son kararlar sekmesinden indirip paylaşabilirsin.',
  duzelt: 'Düzeltmeye gönderildi.',
  reddedildi: 'Reddedildi.',
};

async function karar(r, tur, not, ek, dugme, ekstra = {}) {
  const eski = dugme.textContent;
  dugme.disabled = true;
  dugme.textContent = 'Kaydediliyor…';
  try {
    const { data, error } = await baglanti.db.rpc('icerik_karar', {
      p_id: r.id, p_karar: tur, p_not: (not || '').trim() || null, p_linkedin_ek: (ek || '').trim() || null,
      p_secenek: ekstra.secenek || null, p_kural_hatasi: !!ekstra.kuralHatasi,
    });
    if (error) throw error;
    durum.bekleyen = durum.bekleyen.filter((x) => x.id !== r.id);
    durum.gecmis = [data || { ...r, durum: tur }, ...durum.gecmis.filter((x) => x.id !== r.id)].slice(0, 20);
    const kart = document.querySelector(`.kart[data-id="${r.id}"]`);
    if (kart) {
      kart.classList.add('gidiyor');
      setTimeout(() => { kart.remove(); if (!durum.bekleyen.length) ciz(); }, 220);
    }
    sayaclariGuncelle();
    toast(KARAR_MESAJI[tur]);
  } catch (e) {
    dugme.disabled = false;
    dugme.textContent = eski;
    toast(kararHatasi(e), true);
    if (/onay beklemiyor/.test((e && e.message) || '')) yukle();
  }
}

function bekleyenKart(r) {
  const ab = Array.isArray(r.secenekler) && r.secenekler.length >= 2;
  const secim = ab ? { kod: null } : null;
  const metinler = () => (ab ? (r.secenekler.find((s) => s.kod === secim.kod) || r.secenekler[0]).metinler : r.metinler);
  const metinYeri = el('div');
  const metniCiz = () => metinYeri.replaceChildren(metinKutusu(metinler()));
  metniCiz();
  const kb = kararBolumu(r, secim, metinler);
  return el('article', { sinif: 'kart', 'data-id': r.id },
    etiketler(r),
    el('h2', {}, r.baslik || '(başlıksız)'),
    !ab && r.kanca && el('p', { sinif: 'kanca' }, r.kanca),
    ab ? secenekBolumu(r, secim, () => { metniCiz(); kb.secimDegisti(); }) : medyaKutusu(r.medya),
    ab && el('p', { sinif: 'kucuk-metin' }, 'İki seçenek var: birini seç, sonra onayla. Metinler seçtiğin seçeneği gösterir.'),
    r.duzelt_notu && notKutusu('Önceki düzelt notun', r.duzelt_notu, 'sari'),
    r.editor_notu && notKutusu('Editör', r.editor_notu),
    metinYeri,
    sureSatiri(r.onay_bekliyor_zamani),
    kb.dom);
}

function gecmisKart(r) {
  const [ad, ton] = DURUM[r.durum] || [r.durum, ''];
  const not = r.karar_notu || (r.durum === 'duzelt' ? r.duzelt_notu : null);
  return el('article', { sinif: 'kart', 'data-id': r.id },
    etiketler(r, el('span', { sinif: 'etiket ' + ton }, ad)),
    el('h3', {}, r.baslik || '(başlıksız)'),
    r.planlanan_zaman && el('p', { sinif: 'kucuk-metin' }, 'Planlanan: ' + zamanYaz(r.planlanan_zaman)),
    r.yayin_zamani && el('p', { sinif: 'kucuk-metin' }, 'Paylaşıldı: ' + zamanYaz(r.yayin_zamani)),
    not && notKutusu('Notun', not),
    ['onaylandi', 'planlandi', 'yayinlandi'].includes(r.durum) && paylasimBolumu(r),
    el('p', { sinif: 'kucuk-metin' }, 'Son değişiklik: ' + zamanYaz(r.guncelleme)));
}

// ---------- elle paylaşım (kanıt dönemi) ----------
function paylasimBolumu(r) {
  const m = r.metinler && typeof r.metinler === 'object' ? r.metinler : {};
  const dosyalar = (Array.isArray(r.medya) ? r.medya : [])
    .map((x) => ({ ...(x || {}), url: guvenliUrl(x && x.url) })).filter((x) => x.url)
    .sort((a, b) => (a.sira || 0) - (b.sira || 0))
    .map((x) => ({ url: x.url, ad: `${r.tarih || 'icerik'}-${x.url.split('/').pop().split(/[?#]/)[0]}` }));
  const paylas = dosyalar.length > 0 && el('button', {
    type: 'button', sinif: 'dugme ana kucuk',
    onclick: async (e) => {
      const d = e.currentTarget; d.disabled = true;
      try {
        const sonuc = await paylasVeyaIndir(dosyalar, r.baslik);
        if (sonuc === 'indirildi') toast(dosyalar.length > 1 ? `${dosyalar.length} dosya indiriliyor.` : 'Dosya indiriliyor.');
      } catch (h) {
        if (!h || h.name !== 'AbortError') toast('Paylaşılamadı: ' + ((h && h.message) || h), true);
      } finally { d.disabled = false; }
    },
  }, 'Paylaş / İndir');
  const kopyalar = PLATFORMLAR.filter(([k]) => typeof m[k] === 'string' && m[k].trim())
    .map(([k, ad]) => el('button', { type: 'button', sinif: 'dugme ikincil kucuk', onclick: () => metniKopyala(m[k], ad) }, `Kopyala: ${ad}`));
  const paylastim = r.durum !== 'yayinlandi' && el('button', {
    type: 'button', sinif: 'dugme ikincil kucuk', onclick: (e) => paylasildi(r, e.currentTarget),
  }, 'Paylaştım');
  return el('div', { sinif: 'paylasim' }, paylas, ...kopyalar, paylastim);
}

// Telefonda paylaşım menüsü (Instagram'a doğrudan), desteklenmeyen tarayıcıda dosyaları indirir
export async function paylasVeyaIndir(dosyalar, baslik) {
  const ogeler = await Promise.all(dosyalar.map(async (d) => {
    const y = await fetch(d.url);
    if (!y.ok) throw new Error(`${d.ad} alınamadı (${y.status})`);
    const b = await y.blob();
    return new File([b], d.ad, { type: b.type || 'application/octet-stream' });
  }));
  if (navigator.canShare && navigator.share && navigator.canShare({ files: ogeler })) {
    await navigator.share({ files: ogeler, title: baslik || undefined });
    return 'paylasildi';
  }
  for (const f of ogeler) {
    const u = URL.createObjectURL(f);
    const a = el('a', { href: u, download: f.name, hidden: true });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 30e3);
  }
  return 'indirildi';
}

export async function metniKopyala(metin, ad) {
  try {
    await navigator.clipboard.writeText(metin);
    toast(`${ad} metni kopyalandı.`);
  } catch (_) {
    toast('Kopyalanamadı, metni seçip elle kopyalayın', true);
  }
}

async function paylasildi(r, dugme) {
  dugme.disabled = true;
  try {
    const { data, error } = await baglanti.db.rpc('icerik_paylasildi', { p_id: r.id });
    if (error) throw error;
    durum.gecmis = durum.gecmis.map((x) => (x.id === r.id ? data : x));
    ciz();
    toast('Yayınlandı olarak işaretlendi.');
  } catch (e) {
    dugme.disabled = false;
    toast(kararHatasi(e), true);
  }
}
