// Küçük yardımcılar: güvenli DOM kurma, simgeler, sayfa çizimi, tarih/süre.
export function h(ad, oz = {}, ...cocuk) {
  const e = document.createElement(ad);
  for (const [k, v] of Object.entries(oz)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && (k === 'value' || k === 'checked' || k === 'disabled' || k === 'width' || k === 'height')) e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...cocuk.flat().filter(c => c != null && c !== false));
  return e;
}
const YOL = {
  geri: 'M15 5l-7 7 7 7', arti: 'M12 5v14M5 12h14', ara: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.2 16.2L21 21',
  liste: 'M4 6h16M4 12h16M4 18h10', ayrac: 'M7 3h10v18l-5-4-5 4z', yazi: 'M3 19L8.5 5 14 19M5 14.5h7M15.5 19l3-8 3 8M16.6 16.3h3.8',
  ses: 'M4 9.5v5h3.5L12 18.5v-13L7.500 9.5zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11', dur: 'M8 5v14M16 5v14', oynat: 'M8 5l11 7-11 7z',
  kapat: 'M6 6l12 12M18 6L6 18', cop: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', nokta: 'M12 5v.01M12 12v.01M12 19v.01',
  not: 'M5 4h14v11l-5 5H5zM14 20v-5h5', paylas: 'M12 15V4M8 7.500L12 3.500l4 4M5 12v8h14v-8', kopya: 'M9 9h11v11H9zM15 9V4H4v11h5',
  sozluk: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6', sayfa: 'M6 3h9l4 4v14H6zM15 3v4h4', grafik: 'M5 20v-7M12 20V5M19 20v-11',
};
export function simge(ad) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', YOL[ad]); s.append(p); return s;
}
export const dugme = (ad, etiket, f, sinif = '') => h('button', { class: 'ikon ' + sinif, 'aria-label': etiket, title: etiket, onclick: f }, simge(ad));

const boya = (c, g, u) => { c.width = Math.max(1, Math.round(g)); c.height = Math.max(1, Math.round(u)); const x = c.getContext('2d', { alpha: false, willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); return x; };

// Sayfanın tamamını ya da [x,y,g,u] kutusunu çizer; bomboşsa false döner
export async function resimCiz(doc, p, c, kutu, en = 1000) {
  const s = await doc.getPage(p), v = s.getViewport({ scale: 1 });
  const [x, y, g, u] = kutu || [0, 0, v.width, v.height], o = Math.min(en / g, 4);
  const ctx = boya(c, g * o, u * o);
  await s.render({ canvas: c, canvasContext: ctx, viewport: s.getViewport({ scale: o, offsetX: -x * o, offsetY: -y * o }) }).promise;
  return !!doluKutu(ctx, c.width, c.height);
}
function doluKutu(ctx, g, u) {
  const d = ctx.getImageData(0, 0, g, u).data; let a = g, b = u, c = -1, e = -1;
  const satir = new Uint16Array(u), sutun = new Uint16Array(g);
  for (let y = 0; y < u; y++) for (let x = 0; x < g; x++) { const i = (y * g + x) * 4; if (d[i] + d[i + 1] + d[i + 2] < 600) { satir[y]++; sutun[x]++; } }
  for (let y = 0; y < u; y++) if (satir[y] > 1) { b = Math.min(b, y); e = y; }
  for (let x = 0; x < g; x++) if (sutun[x] > 1) { a = Math.min(a, x); c = x; }
  return c < 0 || e < 0 ? null : [a, b, c - a + 1, e - b + 1];
}
export async function icerikKutusu(doc, p) { // 0..1 oranlarıyla [x,y,g,u]
  const s = await doc.getPage(p), v1 = s.getViewport({ scale: 1 }), v = s.getViewport({ scale: 260 / v1.width });
  const c = document.createElement('canvas'), ctx = boya(c, v.width, v.height);
  await s.render({ canvas: c, canvasContext: ctx, viewport: v }).promise;
  const k = doluKutu(ctx, c.width, c.height); if (!k) return null;
  const pay = .018, x = Math.max(0, k[0] / c.width - pay), y = Math.max(0, k[1] / c.height - pay);
  return [x, y, Math.min(1, (k[0] + k[2]) / c.width + pay) - x, Math.min(1, (k[1] + k[3]) / c.height + pay) - y];
}

export const gun = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const sure = sn => { const d = Math.max(1, Math.round(sn / 60)); return d < 60 ? `${d} dk` : `${Math.floor(d / 60)} sa${d % 60 ? ` ${d % 60} dk` : ''}`; };
