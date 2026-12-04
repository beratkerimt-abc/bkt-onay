// Kanıt dönemi ölçüleri — saf fonksiyonlar (DOM ve tarayıcı nesnesi yok; Node'da birim testleri var).
// Haftalar Europe/Istanbul takvimine göre ISO 8601 ("2026-W50").

const IST = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' });

// Bir zaman damgasının İstanbul'daki takvim günü: YYYY-AA-GG
export function istanbulGunu(zaman) { return IST.format(new Date(zaman)); }

export function isoHafta(zaman) {
  const [y, a, g] = istanbulGunu(zaman).split('-').map(Number);
  const d = new Date(Date.UTC(y, a - 1, g));
  const gun = (d.getUTCDay() + 6) % 7; // Pazartesi = 0
  d.setUTCDate(d.getUTCDate() - gun + 3); // haftanın Perşembesi ISO yılını belirler
  const yil = d.getUTCFullYear();
  const hafta = 1 + Math.floor((d - Date.UTC(yil, 0, 1)) / 864e5 / 7);
  return `${yil}-W${String(hafta).padStart(2, '0')}`;
}

// icerikler: { onay_zamani?, yayin_zamani?, duzelt_notu?, kural_hatasi?, guncelleme? }[]; notlar: { hafta, dakika }[]
export function kanitHesapla(icerikler, notlar) {
  const haftalar = new Map();
  const h = (hafta) => {
    if (!haftalar.has(hafta)) haftalar.set(hafta, { hafta, hacim: 0, onaylanan: 0, ilkSefer: 0, oran: null, kuralHatasi: 0, dakika: null });
    return haftalar.get(hafta);
  };
  for (const r of icerikler || []) {
    if (r.yayin_zamani) h(isoHafta(r.yayin_zamani)).hacim += 1;
    if (r.onay_zamani) {
      const s = h(isoHafta(r.onay_zamani));
      s.onaylanan += 1;
      if (!r.duzelt_notu) s.ilkSefer += 1;
    }
    if (r.kural_hatasi && r.guncelleme) h(isoHafta(r.guncelleme)).kuralHatasi += 1;
  }
  for (const n of notlar || []) {
    if (n && /^\d{4}-W\d{2}$/.test(n.hafta)) h(n.hafta).dakika = Number.isInteger(n.dakika) ? n.dakika : null;
  }
  for (const s of haftalar.values()) s.oran = s.onaylanan ? s.ilkSefer / s.onaylanan : null;
  return [...haftalar.values()].sort((x, y) => (x.hafta < y.hafta ? 1 : -1));
}
