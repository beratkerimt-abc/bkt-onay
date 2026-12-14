// Plan kartı: dinleyicinin doğruladığı kurgu planını (istek.plan, şema video/araclar/plan-dogrula.mjs) okunur gösterir.
// Metinler textContent ile; renkler yalnız #rrggbb ise boyanır.
import { el } from './ortak.js';
import { stilBaslik } from './stil-sayac.js';

const ROLLER = [['zemin', 'Zemin'], ['yuzey', 'Yüzey'], ['yazi', 'Yazı'], ['yazi_ikincil', 'İkincil yazı'], ['vurgu', 'Vurgu'], ['vurgu_ustu', 'Vurgu üstü']];
const HEX = /^#[0-9a-f]{6}$/i;
const sn = (x) => (typeof x === 'number' && Number.isFinite(x) ? x.toLocaleString('tr-TR') : '?');

function muzikSatiri(m) {
  if (!m) return 'Müzik yok, yalnız efekt sesleri';
  if (m.kaynak === 'metricool') return `Müzik: Metricool'da seçilecek (${m.hava || 'hava belirtilmedi'})`;
  return `Müzik: ${m.dosya || '?'} · ${m.hava || '?'}`;
}

export function planGorunumu(plan) {
  const p = plan && typeof plan === 'object' ? plan : {};
  const reels = p.bicim !== 'carousel';
  const sahneler = Array.isArray(p.sahneler) ? p.sahneler : [];
  const renkler = ROLLER.map(([rol, ad]) => {
    const hex = String(p.palet?.[rol] ?? '');
    const kutu = el('span', { sinif: 'plan-renk', title: `${ad} ${hex}`, 'aria-label': `${ad} ${hex}` });
    if (HEX.test(hex)) kutu.style.background = hex;
    return kutu;
  });
  return el('div', { sinif: 'plan-kart' },
    el('p', { sinif: 'plan-baslik' }, 'Plan'),
    p.yasak_catismasi && el('div', { sinif: 'plan-yasak', role: 'alert' }, el('b', {}, 'Yasak çatışması'), String(p.yasak_catismasi)),
    el('p', { sinif: 'plan-kanca' }, `“${p.kanca || ''}”`),
    el('ol', { sinif: 'plan-sahneler' }, ...sahneler.map((s, i) => el('li', {},
      el('span', { sinif: 'plan-zaman' }, reels ? `${sn(s?.bas)}–${sn(s?.bit)} sn` : `Slayt ${i + 1}`),
      el('span', {}, String(s?.gorunen ?? '')),
      s?.yazi ? el('span', { sinif: 'plan-yazi' }, `“${s.yazi}”`) : null))),
    el('div', { sinif: 'plan-satir' }, el('span', {}, `Stil: ${stilBaslik(p.stil)}`), el('span', { sinif: 'plan-renkler' }, ...renkler)),
    el('p', { sinif: 'plan-muzik' }, muzikSatiri(p.muzik)),
    el('p', { sinif: 'plan-sure' }, reels ? `${sn(p.sure)} sn · Reels` : `${sahneler.length} slayt · Carousel`),
    p.gerekce && el('p', { sinif: 'plan-gerekce' }, String(p.gerekce)));
}
