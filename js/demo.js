// ?demo modu: örnek veri ve supabase-js'in panelde kullanılan alt kümesini taklit eden bellek içi istemci.
// Kurallar (karar, paylaşıldı, takvim kilidi, istek metni) 004 migration'ıyla aynı; plan/ders kuralları 008'le aynı.
// Testler window.__demo'yu okur. ?demo&markasiz → marka tablosu yokmuş gibi (PGRST205).

import { isoHafta } from './kanit-hesap.js';
import { BKT_KIT } from './marka-renk.js';

const simdi = () => new Date().toISOString();
const kopya = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
const hata = (message, code = 'P0001') => ({ data: null, error: { message, code } });

const VARSAYILAN = {
  icerik: () => ({ marka_kod: 'bkt', secenekler: [], secilen: null, kural_hatasi: false, yayin_zamani: null, metinler: {}, medya: [] }),
  takvim: () => ({ marka_kod: 'bkt', durum: 'oneri', kaynak: 'stratejist', icerik_id: null, istek_id: null, notlar: null, kanca: null }),
  istek: () => ({ marka_kod: 'bkt', durum: 'yeni', yanit: null, ek_yolu: null, istenen_tarih: null, malzeme_id: null,
    bicim: 'sistem', hemen: false, malzeme_idler: [], uretim_durum: null, uretim_notu: null, uretim_deneme: 0, uretim_guncelleme: null, icerik_id: null,
    uretim_adim: null, plan: null, plan_notu: null, plan_tur: 0, duzelt_sayisi: 0 }),
  malzeme: () => ({ marka_kod: 'bkt', kullanim: 0, notu: null, proje_kodu: null }),
  kanit_not: () => ({ dakika: null, notu: null }),
  marka: () => ({ logo_malzeme_id: null }),
  zevk_dersi: () => ({ marka_kod: null, istek_id: null, aktif: true }),
};
const TAKVIM_KILITLI = ['tarih', 'baslik', 'kanca', 'format', 'ayak', 'durum'];

function denetle(tablo, satir) {
  if (tablo === 'istek') {
    const n = [...String(satir.metin || '').trim()].length;
    if (n < 3 || n > 4000) return 'new row for relation "istek" violates check constraint "istek_metin_check"';
    if (!['sistem', 'reels', 'carousel'].includes(satir.bicim)) return 'new row for relation "istek" violates check constraint "istek_bicim_check"';
  }
  if (tablo === 'kanit_not' && !/^\d{4}-W\d{2}$/.test(satir.hafta || '')) return 'new row for relation "kanit_not" violates check constraint "kanit_not_hafta_check"';
  return null;
}

function sorgu(veri, tablo) {
  const filtreler = []; const siralar = []; let sinir = null; let tek = null; let islem = { tur: 'select' }; let donder = false;
  const b = {
    select() { if (islem.tur !== 'select') donder = true; return b; },
    eq(k, v) { filtreler.push((r) => r[k] === v); return b; },
    is(k, v) { filtreler.push((r) => (v === null ? r[k] == null : r[k] === v)); return b; },
    in(k, a) { filtreler.push((r) => a.includes(r[k])); return b; },
    gte(k, v) { filtreler.push((r) => r[k] >= v); return b; },
    lte(k, v) { filtreler.push((r) => r[k] <= v); return b; },
    order(k, o = {}) { siralar.push([k, o.ascending !== false]); return b; },
    limit(n) { sinir = n; return b; },
    maybeSingle() { tek = 'belki'; return b; },
    single() { tek = 'kesin'; return b; },
    insert(x) { islem = { tur: 'insert', x }; return b; },
    update(x) { islem = { tur: 'update', x }; return b; },
    upsert(x, o = {}) { islem = { tur: 'upsert', x, anahtar: o.onConflict || 'id' }; return b; },
    delete() { islem = { tur: 'delete' }; return b; },
    then(coz, red) { return Promise.resolve().then(calistir).then(coz, red); },
  };
  function sonuc(liste) {
    if (tek === 'belki') return { data: kopya(liste[0] ?? null), error: null };
    if (tek === 'kesin') return liste.length === 1 ? { data: kopya(liste[0]), error: null } : hata('JSON object requested, multiple (or no) rows returned', 'PGRST116');
    return { data: kopya(liste), error: null };
  }
  function calistir() {
    window.__demo.cagrilar.push({ tablo, tur: islem.tur, x: kopya(islem.x) });
    if (window.__demo.tabloYok.includes(tablo)) return hata(`Could not find the table 'public.${tablo}' in the schema cache`, 'PGRST205');
    const satirlar = (veri[tablo] ||= []);
    if (islem.tur === 'select') {
      let liste = satirlar.filter((r) => filtreler.every((f) => f(r)));
      for (const [k, artan] of [...siralar].reverse()) {
        liste = [...liste].sort((a, c) => (a[k] === c[k] ? 0 : (a[k] > c[k] ? 1 : -1)) * (artan ? 1 : -1));
      }
      if (sinir != null) liste = liste.slice(0, sinir);
      return sonuc(liste);
    }
    if (islem.tur === 'insert' || islem.tur === 'upsert') {
      const eklenen = [];
      for (const o of [].concat(islem.x)) {
        const var_ = islem.tur === 'upsert' ? satirlar.find((r) => r[islem.anahtar] === o[islem.anahtar]) : null;
        if (var_) { Object.assign(var_, o, { guncelleme: simdi() }); eklenen.push(var_); continue; }
        const yeni = { id: crypto.randomUUID(), olusturma: simdi(), guncelleme: simdi(), ...(VARSAYILAN[tablo]?.() || {}), ...o };
        const h = denetle(tablo, yeni);
        if (h) return hata(h, '23514');
        if (tablo === 'istek') istekSirala(yeni);
        satirlar.unshift(yeni); eklenen.push(yeni);
      }
      return donder ? sonuc(eklenen) : { data: null, error: null };
    }
    if (islem.tur === 'update') {
      const hedefler = satirlar.filter((r) => filtreler.every((f) => f(r)));
      for (const r of hedefler) {
        if (tablo === 'takvim' && r.icerik_id && TAKVIM_KILITLI.some((k) => k in islem.x && islem.x[k] !== r[k])) {
          return hata('icerigi yazilmis madde degistirilemez');
        }
      }
      for (const r of hedefler) Object.assign(r, islem.x, { guncelleme: simdi() });
      return donder ? sonuc(hedefler) : { data: null, error: null };
    }
    if (islem.tur === 'delete') {
      const silinecek = satirlar.filter((r) => filtreler.every((f) => f(r)));
      veri[tablo] = satirlar.filter((r) => !silinecek.includes(r));
      return donder ? sonuc(silinecek) : { data: null, error: null };
    }
    return hata('desteklenmeyen işlem');
  }
  return b;
}

// 004'teki icerik_karar ile aynı kurallar
function icerikKarar(veri, a) {
  const r = (veri.icerik || []).find((x) => x.id === a.p_id && x.durum === 'onay_bekliyor');
  const notu = (a.p_not || '').trim() || null;
  if (!['onaylandi', 'duzelt', 'reddedildi'].includes(a.p_karar)) return hata('gecersiz karar: ' + a.p_karar);
  if (a.p_karar === 'duzelt' && !notu) return hata('duzelt icin not gerekli');
  if (!r) return hata('icerik bulunamadi ya da onay beklemiyor');
  if (a.p_karar === 'onaylandi' && (r.secenekler || []).length) {
    if (!a.p_secenek) return hata('secenek gerekli');
    const s = r.secenekler.find((x) => x.kod === a.p_secenek);
    if (!s) return hata('secenek bulunamadi: ' + a.p_secenek);
    r.kanca = s.kanca ?? r.kanca; r.metinler = kopya(s.metinler ?? r.metinler); r.medya = kopya(s.medya ?? r.medya); r.secilen = a.p_secenek;
  }
  if (a.p_karar === 'onaylandi' && typeof (r.metinler || {}).linkedin === 'string') {
    const ek = (a.p_linkedin_ek || '').trim();
    r.metinler = { ...r.metinler, linkedin: r.metinler.linkedin.replace(/\[BERAT:[^\]]*\]/g, ek).replace(/\n{3,}/g, '\n\n').replace(/^[ \n]+|[ \n]+$/g, '') };
  }
  Object.assign(r, {
    durum: a.p_karar, karar_notu: notu, guncelleme: simdi(),
    duzelt_notu: a.p_karar === 'duzelt' ? notu : r.duzelt_notu,
    onay_zamani: a.p_karar === 'onaylandi' ? simdi() : r.onay_zamani,
    kural_hatasi: !!(r.kural_hatasi || a.p_kural_hatasi),
  });
  return { data: kopya(r), error: null };
}

// 008 istek_hemen_sirala tetikleyicisi: üretim ve plan alanlarını panel belirleyemez; yalnız "planı atla" (uretim_adim='video')
function istekSirala(r) {
  Object.assign(r, {
    uretim_durum: r.hemen ? 'sirada' : null, uretim_adim: r.hemen ? (r.uretim_adim || 'plan') : null, uretim_guncelleme: r.hemen ? simdi() : null,
    uretim_notu: null, uretim_deneme: 0, icerik_id: null, plan: null, plan_notu: null, plan_tur: 0, duzelt_sayisi: 0,
  });
}

// 008 istek_plani_duzelt, istek_uret, zevk_dersi_sil ile aynı kurallar
const durumMetni = (r) => `${(r && r.uretim_adim) || 'yok'}/${(r && r.uretim_durum) || 'yok'}`;
function istekPlaniDuzelt(veri, a) {
  const r = (veri.istek || []).find((x) => x.id === a.p_id);
  if (!r || r.uretim_adim !== 'plan' || r.uretim_durum !== 'hazir') return hata('plan düzeltilemez: durum ' + durumMetni(r));
  const n = String(a.p_not ?? '').trim();
  if ([...n].length < 3 || [...n].length > 1000) return hata('not 3–1000 karakter olmalı');
  Object.assign(r, { plan_notu: n, uretim_durum: 'sirada', uretim_deneme: 0, uretim_notu: null, uretim_guncelleme: simdi() });
  return { data: null, error: null };
}
function istekUret(veri, a) {
  const r = (veri.istek || []).find((x) => x.id === a.p_id);
  if (!r || r.uretim_adim !== 'plan' || r.uretim_durum !== 'hazir' || !r.plan) return hata('üretilemez: durum ' + durumMetni(r));
  Object.assign(r, { uretim_adim: 'video', uretim_durum: 'sirada', plan_notu: null, uretim_deneme: 0, uretim_notu: null, uretim_guncelleme: simdi() });
  return { data: null, error: null };
}
function zevkDersiSil(veri, a) {
  const r = (veri.zevk_dersi || []).find((x) => x.id === a.p_id);
  if (r) r.aktif = false;
  return { data: null, error: null };
}

// 007 istek_yeniden_dene ile aynı kural
function istekYenidenDene(veri, a) {
  const r = (veri.istek || []).find((x) => x.id === a.p_id);
  if (!r || r.uretim_durum !== 'hata') return hata('yeniden denenemez: durum ' + ((r && r.uretim_durum) || 'yok'));
  Object.assign(r, { uretim_durum: 'sirada', uretim_deneme: 0, uretim_notu: null, uretim_guncelleme: simdi() });
  return { data: null, error: null };
}

function icerikPaylasildi(veri, a) {
  const r = (veri.icerik || []).find((x) => x.id === a.p_id && ['onaylandi', 'planlandi'].includes(x.durum));
  if (!r) return hata('paylasilacak durumda degil');
  Object.assign(r, { durum: 'yayinlandi', yayin_zamani: simdi(), guncelleme: simdi() });
  return { data: kopya(r), error: null };
}

export function demoIstemci(veri) {
  const tabloYok = new URLSearchParams(location.search).has('markasiz') ? ['marka'] : [];
  window.__demo = { veri, cagrilar: [], sonRpc: null, rpcler: [], yuklemeler: [], silinenler: [], tabloYok };
  const RPC = { icerik_karar: icerikKarar, icerik_paylasildi: icerikPaylasildi, istek_yeniden_dene: istekYenidenDene,
    istek_plani_duzelt: istekPlaniDuzelt, istek_uret: istekUret, zevk_dersi_sil: zevkDersiSil };
  return {
    from: (tablo) => sorgu(veri, tablo),
    rpc(ad, args) {
      window.__demo.sonRpc = { ad, args: kopya(args) };
      window.__demo.rpcler.push(window.__demo.sonRpc);
      return Promise.resolve(RPC[ad] ? RPC[ad](veri, args) : hata(`function ${ad} not found`, 'PGRST202'));
    },
    storage: {
      from: (kova) => ({
        upload(yol, dosya) {
          window.__demo.yuklemeler.push({ kova, yol, boyut: dosya.size, tur: dosya.type });
          return Promise.resolve({ data: { path: yol }, error: null });
        },
        remove(yollar) {
          window.__demo.silinenler.push(...yollar);
          return Promise.resolve({ data: yollar.map((name) => ({ name })), error: null });
        },
        // Örnek veride dosyalar panel/demo/ altında; gerçekte süreli imzalı adres döner
        createSignedUrl(yol) {
          return Promise.resolve({ data: { signedUrl: yol.startsWith('demo/') ? yol : null }, error: null });
        },
      }),
    },
  };
}

export function demoVerisi() {
  const saatOnce = (s) => new Date(Date.now() - s * 3600e3).toISOString();
  const gecenHafta = saatOnce(7 * 24); // aynı gün, bir önceki ISO hafta
  const bugun = new Date();
  const gun = (n) => { const d = new Date(bugun); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const icerik = [
    {
      id: 'demo-1', tarih: gun(1), ayak: 'pratik', format: 'reels', proje_kodu: null, ai_etiketi: false, durum: 'onay_bekliyor',
      baslik: 'WhatsApp butonu nereye konmalı?',
      kanca: 'Sitenize WhatsApp butonu koydunuz ama kimse yazmıyor mu?',
      medya: [{ tur: 'video', oran: '9:16', url: 'demo/whatsapp-butonu.mp4' }],
      editor_notu: 'GEÇTİ. Rakam yok, ton uygun, Threads 196 karakter.',
      onay_bekliyor_zamani: saatOnce(17), guncelleme: saatOnce(17),
      metinler: {
        instagram: 'Sakarya web sitesi WhatsApp butonu nereye konmalı? Üç yer, üç sonuç.\n\n1. Sağ alt köşe, kaydırınca sabit\n2. Hizmet kartlarının hemen altı\n3. İletişim sayfasında hazır mesajla\n\nSitenizde hangisi var? Yorumlara WHATSAPP yazın, sitenize bakıp söyleyelim.',
        linkedin: 'Bir işletme sitesinde WhatsApp butonu çoğu zaman yanlış yerde duruyor.\n\nEn çok mesaj getiren üç yer: kaydırınca sabit kalan sağ alt köşe, hizmet kartlarının hemen altı ve hazır mesajlı iletişim sayfası.\n\n[BERAT: kendi deneyiminden bir cümle ekle]',
        threads: 'WhatsApp butonunu sitenin en altına koymak, dükkânın kapısını arka sokağa açmak gibi. Sağ alt köşe, kaydırınca sabit. Sizin sitenizde nerede?',
        x: 'Small business sites keep hiding the WhatsApp button in the footer. Pin it bottom-right, add a prefilled message, done. Where is yours?',
      },
    },
    {
      id: 'demo-2', tarih: gun(2), ayak: 'pratik', format: 'carousel', proje_kodu: null, ai_etiketi: false, durum: 'onay_bekliyor',
      baslik: 'Excel\'le stok tutmanın gizli maliyetleri',
      kanca: 'Stok Excel\'de, sayım her ay tutmuyor mu?',
      medya: [1, 2, 3, 4, 5, 6].map((n) => ({ tur: 'gorsel', oran: '4:5', sira: n, url: `demo/slayt-0${n}.jpg` })),
      duzelt_notu: 'Kapakta "gizli" kelimesi kalsın, son slayt daha net olsun.',
      editor_notu: 'GEÇTİ. Slayt başına en fazla 12 kelime.',
      onay_bekliyor_zamani: saatOnce(44), guncelleme: saatOnce(44),
      metinler: {
        instagram: 'Sakarya sanayi stok takibi Excel\'de mi? Dört gizli maliyet, kaydırın.\n\nStok takibinizi birlikte sadeleştirelim: DM\'den STOK yazın.',
        threads: 'Excel\'de stok tutan her işletmenin bir "bu ay neden tutmadı" dosyası var. Sizinki kaç sekme?',
      },
    },
    {
      id: 'demo-5', tarih: gun(3), ayak: 'pratik', format: 'carousel', proje_kodu: null, ai_etiketi: false, durum: 'onay_bekliyor',
      baslik: 'Siteniz Google\'da çıkmıyor mu? 5 kontrol',
      kanca: 'Siteniz Google\'da çıkmıyor mu?',
      medya: [1, 2, 3].map((n) => ({ tur: 'gorsel', oran: '4:5', sira: n, url: `demo/slayt-0${n}.jpg` })),
      editor_notu: 'GEÇTİ. İki seçenek de rakamsız.',
      onay_bekliyor_zamani: saatOnce(5), guncelleme: saatOnce(5),
      metinler: { instagram: 'Siteniz Google\'da neden çıkmıyor? Önce bu 5 şeye bakın.', threads: 'Sitenizin sekmesinde ne yazıyor?' },
      secenekler: [
        { kod: 'A', kanca: 'Siteniz Google\'da çıkmıyor mu?', medya: [1, 2, 3].map((n) => ({ tur: 'gorsel', oran: '4:5', sira: n, url: `demo/slayt-0${n}.jpg` })),
          metinler: { instagram: 'Siteniz Google\'da neden çıkmıyor? Önce bu 5 şeye bakın.', threads: 'Sitenizin sekmesinde ne yazıyor?', linkedin: 'Google\'da çıkmamanın beş sıradan sebebi var.\n\n[BERAT: kendi deneyiminden bir cümle ekle]' } },
        { kod: 'B', kanca: 'Google sizi bulamıyorsa sebep tasarım değil', medya: [4, 5, 6].map((n, i) => ({ tur: 'gorsel', oran: '4:5', sira: i + 1, url: `demo/slayt-0${n}.jpg` })),
          metinler: { instagram: 'Google sizi bulamıyorsa önce bu 5 ayara bakın.', threads: 'Google İşletme profiliniz var mı?', linkedin: 'Bir sitenin görünmez olması için kötü olması gerekmiyor.\n\n[BERAT: kendi deneyiminden bir cümle ekle]' } },
      ],
    },
    {
      id: 'demo-6', tarih: gun(0), ayak: 'pratik', format: 'reels', proje_kodu: null, durum: 'onaylandi',
      baslik: 'Randevular WhatsApp\'ta karışıyor mu?', kanca: 'Randevular WhatsApp\'ta karışıyor mu?',
      medya: [{ tur: 'video', oran: '9:16', url: 'demo/whatsapp-butonu.mp4' }],
      metinler: { instagram: 'Randevu takibi WhatsApp\'ta karışıyorsa bu 4 düzeni deneyin.', threads: 'Sizde randevular nerede tutuluyor?', x: 'One shared calendar fixes more than any new tool.' },
      onay_zamani: saatOnce(0.01), guncelleme: saatOnce(0.01),
    },
    { id: 'demo-3', tarih: gun(0), ayak: 'vitrin', format: 'reels', proje_kodu: 'studyopanel', durum: 'planlandi', onay_zamani: gecenHafta, baslik: 'StüdyoPanel: randevu, paket ve ekip tek ekranda', planlanan_zaman: new Date(Date.now() + 5 * 3600e3).toISOString(), guncelleme: saatOnce(3) },
    { id: 'demo-4', tarih: gun(-1), ayak: 'teklif', format: 'metin', durum: 'reddedildi', baslik: 'Site Röntgeni duyurusu', karar_notu: 'Araç hazır olmadan duyurmayalım.', kural_hatasi: true, guncelleme: gecenHafta },
  ];
  const pzt = new Date(bugun.getFullYear(), bugun.getMonth(), bugun.getDate() - ((bugun.getDay() + 6) % 7));
  const hg = (n) => { const d = new Date(pzt); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const takvim = [
    { id: 'tk-1', tarih: hg(0), ayak: 'pratik', format: 'reels', baslik: 'WhatsApp butonu nereye konmalı?', kanca: 'WhatsApp butonu nereye konmalı?', durum: 'onaylandi', kaynak: 'stratejist', icerik_id: 'demo-1', olusturma: saatOnce(90) },
    { id: 'tk-2', tarih: hg(1), ayak: 'pratik', format: 'carousel', baslik: 'Web sitesi yaptırmadan önce 5 soru', kanca: 'Teklif almadan önce sorun', durum: 'oneri', kaynak: 'stratejist', icerik_id: null, olusturma: saatOnce(90) },
    { id: 'tk-3', tarih: hg(2), ayak: 'surec', format: 'reels', baslik: 'Bir web sitesi nasıl kurulur?', kanca: 'Bizde 5 adım', durum: 'oneri', kaynak: 'stratejist', icerik_id: null, olusturma: saatOnce(90) },
    { id: 'tk-4', tarih: hg(3), ayak: 'pratik', format: 'carousel', baslik: "Excel'le stok tutmanın gizli maliyetleri", kanca: null, durum: 'oneri', kaynak: 'stratejist', icerik_id: null, olusturma: saatOnce(90) },
    { id: 'tk-5', tarih: hg(4), ayak: 'vitrin', format: 'reels', baslik: 'Sare Tunca teslimi', kanca: null, durum: 'oneri', kaynak: 'istek', icerik_id: null, olusturma: saatOnce(20) },
  ];
  const ornekPlan = {
    bicim: 'reels', sure: 14, kanca: 'Randevu geldi, telefonunuz anında titredi mi?',
    sahneler: [
      { bas: 0, bit: 2, gorunen: 'Kanca yazısı; arkada panel kaydı', yazi: 'Randevu geldi mi?' },
      { bas: 2, bit: 6, gorunen: 'Panel ve müşteri telefonu yan yana; kayıt anında yakınlaşma', yazi: '' },
      { bas: 6, bit: 10.5, gorunen: 'Müşteri telefonunda WhatsApp mesajı, bildirim sesi', yazi: 'WhatsApp\'ına otomatik düşer' },
      { bas: 10.5, bit: 14, gorunen: 'Kapanış: logo ve bktyazilim.com', yazi: 'bktyazilim.com' },
    ],
    stil: 'minimal-koyu',
    palet: { zemin: '#0b0b0e', yuzey: '#1f1f21', yazi: '#ffffff', yazi_ikincil: '#919193', vurgu: '#675ef2', vurgu_ustu: '#ffffff' },
    muzik: { kaynak: 'gomulu', dosya: 'sakin-elektronik-01.mp3', hava: 'sakin elektronik' },
    yasak_catismasi: null,
    gerekce: 'Ekran kaydı hareket anlattığı için reels; minimal koyu BKT\'nin teknoloji tonuna uyar, son iki plan editoryal açıktı.',
  };
  const uretimli = (x) => ({ marka_kod: 'bkt', durum: 'yeni', yanit: null, ek_yolu: null, istenen_tarih: null, hemen: true, uretim_notu: null, uretim_deneme: 0,
    icerik_id: null, plan: null, plan_notu: null, plan_tur: 0, duzelt_sayisi: 0, ...x });
  const istek = [
    { id: 'is-1', marka_kod: 'bkt', metin: 'Sare Tunca teslimini paylaşalım', istenen_tarih: hg(4), durum: 'takvimde', yanit: 'Cuma takvimine eklendi.', ek_yolu: null, olusturma: saatOnce(20) },
    { id: 'is-2', marka_kod: 'bkt', metin: 'Yeni yıl için kısa bir teşekkür paylaşımı', istenen_tarih: null, durum: 'yapildi', yanit: 'Pazartesi içeriği olarak yazıldı.', ek_yolu: null, olusturma: saatOnce(60) },
    uretimli({ id: 'is-3', metin: 'Logo sol altta dursun. Site kaydı telefonda oynasın, sonunda "DM\'den yazın" çıksın.',
      bicim: 'reels', malzeme_idler: ['ml-2'], uretim_adim: 'video', uretim_durum: 'sirada', uretim_guncelleme: saatOnce(0.05), olusturma: saatOnce(0.05) }),
    uretimli({ id: 'is-4', metin: 'WhatsApp butonunun yerini anlatan kısa video, logo sağ üstte.',
      bicim: 'sistem', malzeme_idler: [], uretim_adim: 'video', uretim_durum: 'hazir', uretim_guncelleme: saatOnce(1), icerik_id: 'demo-1', olusturma: saatOnce(1.5),
      plan: { ...ornekPlan, stil: 'cesur-blok' }, duzelt_sayisi: 1 }),
    uretimli({ id: 'is-5', metin: 'Panel ve müşteri ekranı yan yana, değişiklik aynı anda görünsün.',
      bicim: 'reels', malzeme_idler: ['ml-1', 'ml-2'], uretim_adim: 'video', uretim_durum: 'hata', uretim_notu: 'claude çıkış 1: kurgu-render.sh çıkış 2 — Reels süresi 10–45 sn olmalı (8 sn)', uretim_guncelleme: saatOnce(3), olusturma: saatOnce(3.5) }),
    uretimli({ id: 'is-6', metin: 'StüdyoPanel randevu ekranı telefonda; müşteri WhatsApp\'ında aynı anda görsün.',
      bicim: 'reels', malzeme_idler: ['ml-2'], uretim_adim: 'plan', uretim_durum: 'hazir', uretim_guncelleme: saatOnce(0.2), olusturma: saatOnce(0.3),
      plan: kopya(ornekPlan), plan_tur: 1 }),
    uretimli({ id: 'is-7', marka_kod: 'ornek-fizyo', metin: 'Bel ağrısı için evde 3 güvenli egzersiz, sonunda WhatsApp\'tan bilgi alın.',
      bicim: 'carousel', malzeme_idler: [], uretim_adim: 'plan', uretim_durum: 'sirada', uretim_guncelleme: saatOnce(0.02), olusturma: saatOnce(0.02) }),
    uretimli({ id: 'is-8', metin: 'Randevular WhatsApp\'ta karışıyor mu? Takvim ekranıyla kısa video.',
      bicim: 'reels', malzeme_idler: [], uretim_adim: 'video', uretim_durum: 'hazir', uretim_guncelleme: saatOnce(25), icerik_id: 'demo-6', olusturma: saatOnce(26),
      plan: kopya(ornekPlan) }),
  ];
  const zevk_dersi = [
    { id: 'zd-1', marka_kod: null, ders: 'Kanca soru cümlesi olmasın; problemi düz cümleyle söyle', kaynak: 'plan_notu', istek_id: 'is-6', aktif: true, olusturma: saatOnce(0.25) },
    { id: 'zd-2', marka_kod: 'bkt', ders: 'Kapanışta site adresi büyük ve tek başına dursun', kaynak: 'duzelt', istek_id: 'is-4', aktif: true, olusturma: saatOnce(1) },
    { id: 'zd-3', marka_kod: 'ornek-fizyo', ders: 'Egzersiz videolarında yüz görünmesin', kaynak: 'plan_notu', istek_id: null, aktif: true, olusturma: saatOnce(2) },
    { id: 'zd-4', marka_kod: 'bkt', ders: 'Mor zemin kullanma', kaynak: 'plan_notu', istek_id: null, aktif: false, olusturma: saatOnce(3) },
  ];
  const marka = [
    { marka_kod: 'bkt', ...BKT_KIT, logo_malzeme_id: null },
    { marka_kod: 'ornek-fizyo', yazi_tipi: 'sora', renk_zemin: '#f7f4ee', renk_yazi: '#1d2a2a', renk_vurgu: '#2f7d6d', logo_malzeme_id: null },
  ];
  const uretici_nabiz = [{ id: 'pc', son_gorulme: new Date(Date.now() - 30e3).toISOString(), surum: 'dinleyici/1', calisan_istek: null }];
  const malzeme = [
    { id: 'ml-1', tur: 'ekran', dosya_yolu: 'demo/slayt-01.jpg', ad: 'studyopanel-randevu.png', mime: 'image/jpeg', boyut: 78453, notu: 'StüdyoPanel randevu ekranı, yeni tasarım', proje_kodu: 'studyopanel', izin_onay: true, kullanim: 0, olusturma: saatOnce(2) },
    { id: 'ml-2', tur: 'kayit', dosya_yolu: 'demo/whatsapp-butonu.mp4', ad: 'site-kaydi.mp4', mime: 'video/mp4', boyut: 630954, notu: 'bktyazilim.com telefonda gezinme', proje_kodu: 'bkt', izin_onay: true, kullanim: 1, olusturma: saatOnce(30) },
    { id: 'ml-4', tur: 'logo', dosya_yolu: 'demo/logo.png', ad: 'kurum-logosu.png', mime: 'image/png', boyut: 2100, notu: 'Örnek müşteri logosu (koyu)', proje_kodu: 'bkt', izin_onay: true, kullanim: 0, olusturma: saatOnce(60) },
    { id: 'ml-3', tur: 'tema', dosya_yolu: 't1/kurumsal-tema.json', ad: 'kurumsal-tema.json', mime: 'application/json', boyut: 4200, notu: 'Mockup Stüdyosu: koyu zemin, telefon + laptop', proje_kodu: 'bkt', izin_onay: true, kullanim: 0, olusturma: saatOnce(50) },
  ];
  return { yetkili: [{ ad: 'Berat', rol: 'sahip' }], icerik, takvim, istek, malzeme, marka, zevk_dersi, uretici_nabiz, kanit_not: [{ hafta: isoHafta(gecenHafta), dakika: 75, notu: null }] };
}
