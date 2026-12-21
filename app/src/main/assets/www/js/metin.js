// PDF sayfasındaki dağınık harf parçalarından gerçek paragraflar çıkarır:
// satırları birleştirir, tireyle bölünmüş kelimeleri onarır, sayfa numarası ve
// üst/alt başlıkları atar, sayfa sınırında kesilen paragrafı devamına bağlar.
const SON = /[.!?…:;]["”»’')\]]*$|["”»]$/;
const NUMARA = /^[\s\-–—.|]*(\d{1,4}|[ivxlc]{1,7})[\s\-–—.|]*$/i;
const BOLUM = /^(\d+\s*\.?\s*)?(bölüm|kısım|kitap|chapter|part|önsöz|giriş|sonsöz|sunuş|prolog|epilog|teşekkür|kaynakça)(\s|$|[.:])/i;
const kucukHarf = c => !!c && c !== c.toLocaleUpperCase('tr') && c === c.toLocaleLowerCase('tr');
const medyan = a => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; };
const carp = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];

export class Metin {
  constructor(pdfjs, doc) {
    this.pdfjs = pdfjs; this.doc = doc; this.n = doc.numPages;
    this.ham = new Map(); this.par = new Map();
  }

  // --- 1. adım: satırlar -------------------------------------------------
  satirlar(p) {
    if (p < 1 || p > this.n) return Promise.resolve(null);
    if (!this.ham.has(p)) {
      const s = this.#satirlar(p).catch(e => { console.warn('sayfa', p, e); return { w: 1, h: 1, L: [] }; });
      this.ham.set(p, s);
      if (this.ham.size > 120) this.ham.delete(this.ham.keys().next().value);
    }
    return this.ham.get(p);
  }
  async #satirlar(p) {
    const sayfa = await this.doc.getPage(p);
    const vp = sayfa.getViewport({ scale: 1 });
    const { items } = await sayfa.getTextContent();
    let L = [], c = null;
    for (const it of items) {
      if (!it.str) continue;
      const m = carp(vp.transform, it.transform);
      const boy = Math.hypot(m[2], m[3]);
      if (!boy || Math.abs(m[1]) > Math.abs(m[0])) continue; // dik yazı (kenar notu, damga)
      const x = m[4], y = m[5], x2 = x + it.width;
      if (!it.str.trim()) { if (c && Math.abs(y - c.y) < boy * .5 && !c.t.endsWith(' ')) c.t += ' '; continue; }
      const ayni = c && Math.abs(y - c.y) < Math.max(boy, c.boy) * .5 && x > c.x2 - c.boy && x < c.x2 + c.boy * 5
        && !(boy > c.boy * 1.8 || c.boy > boy * 1.8 && c.t.trim().length === 1);
      if (ayni) {
        if (x - c.x2 > c.boy * .16 && !/\s$/.test(c.t) && !/^\s/.test(it.str)) c.t += ' ';
        c.t += it.str; c.x2 = Math.max(c.x2, x2);
        if (it.str.length > c.enUzun) { c.enUzun = it.str.length; c.boy = boy; c.y = y; }
      } else {
        c = { x, x2, y, boy, t: it.str, enUzun: it.str.length };
        L.push(c);
      }
    }
    for (const l of L) l.t = l.t.replace(/\u0000/g, '').replace(/[ \u00a0\t]+/g, ' ').trim();
    L = L.filter(l => l.t);
    // İçerik sırası bozuk olan dosyalarda satırları yukarıdan aşağı diz (sütunlara dokunma)
    let ters = 0;
    for (let i = 1; i < L.length; i++) {
      const a = L[i - 1], b = L[i];
      const ortak = Math.min(a.x2, b.x2) - Math.max(a.x, b.x);
      if (b.y < a.y - b.boy && ortak > .5 * Math.min(a.x2 - a.x, b.x2 - b.x)) ters++;
    }
    if (ters > 1) L.sort((a, b) => Math.abs(a.y - b.y) < 2 ? a.x - b.x : a.y - b.y);
    // Süslü ilk harf: tek büyük harfi sonraki satırın başına ekle
    for (let i = 0; i < L.length - 1; i++) {
      if (/^\p{Lu}$/u.test(L[i].t) && L[i].boy > L[i + 1].boy * 1.8) {
        L[i + 1].t = L[i].t + L[i + 1].t; L[i + 1].ilk = true; L.splice(i, 1);
      }
    }
    return { w: vp.width, h: vp.height, L };
  }

  // --- 2. adım: üst/alt bilgi temizliği ---------------------------------
  static anahtar(t) { return t.toLocaleLowerCase('tr').replace(/[\d\s.\-–—|]/g, ''); }
  async temiz(p) {
    const s = await this.satirlar(p);
    if (!s) return null;
    const komsu = (await Promise.all([-4, -3, -2, -1, 1, 2, 3, 4].map(d => this.satirlar(p + d)))).filter(Boolean);
    const kenar = (q, l) => l.y < q.h * .13 || l.y > q.h * .87;
    const anahtarlar = new Set();
    const govde = medyan(s.L.filter(l => l.t.length > 20).map(l => l.boy)), ilk = s.L[0], iki = s.L[1];
    for (const k of komsu) for (const l of k.L) if (kenar(k, l)) anahtarlar.add(Metin.anahtar(l.t));
    return {
      ...s, L: s.L.filter((l, i) => {
        if (!kenar(s, l)) return true;
        const uc = i < 2 || i >= s.L.length - 2;
        if (uc && NUMARA.test(l.t)) return false;
        // Gövdeden küçük ve ayrık duran tek üst satır da üst başlıktır
        if (l === ilk && iki && l.y < s.h * .1 && l.boy < govde * .92 && l.t.length < 70 && iki.y - l.y > govde * 1.7) return false;
        const a = Metin.anahtar(l.t);
        return !(uc && a.length > 1 && l.t.length < 90 && anahtarlar.has(a));
      })
    };
  }

  // --- 3. adım: tek sayfanın paragrafları -------------------------------
  async #sayfa(p) {
    const s = await this.temiz(p);
    if (!s) return null;
    const { L, w } = s, B = [];
    const harf = L.reduce((a, l) => a + l.t.length, 0);
    const resimler = await this.#resimler(p, harf).catch(() => []);
    if (harf < 25 && !L.some(l => l.t.length > 2)) {
      // Kapak, resim ya da taranmış sayfa: olduğu gibi göster
      return { harf, B: [{ tur: 'resim', kutu: null, oran: s.h / s.w, y: 0 }] };
    }
    const boylar = []; for (const l of L) for (let i = 0; i < l.t.length; i += 8) boylar.push(l.boy);
    const govde = medyan(boylar);
    const G = L.filter(l => Math.abs(l.boy - govde) < govde * .12);
    const sutun = l => G.filter(k => Math.abs(k.x - l.x) < w * .22);
    const araliklar = [];
    for (let i = 1; i < L.length; i++) { const d = L[i].y - L[i - 1].y; if (d > 0 && d < govde * 2.6) araliklar.push(d); }
    const aralik = medyan(araliklar) || govde * 1.3;
    const sagUc = l => { const a = sutun(l).map(k => k.x2).sort((a, b) => a - b); return a[Math.floor(a.length * .85)] ?? l.x2; };
    const solUc = l => { const a = sutun(l).map(k => k.x).sort((a, b) => a - b); return a[Math.floor(a.length * .25)] ?? l.x; };
    for (const l of L) { l.sag = sagUc(l); l.sol = solUc(l); l.kisa = l.x2 < l.sag - (l.sag - l.sol) * .13; }
    const siir = G.length > 6 && G.filter(l => l.x2 < l.sag - (l.sag - l.sol) * .2).length > G.length * .55;

    let o = null, on = null;
    L.forEach((l, i) => {
      const buyuk = l.boy > govde * 1.15 && l.t.length < 140;
      const girinti = l.x > l.sol + govde * .7;
      const tekBuyuk = l.t.length > 3 && l.t.length < 60 && /\p{L}{3}/u.test(l.t) && l.t === l.t.toLocaleUpperCase('tr');
      const ust = i ? l.y - L[i - 1].y : 99, alt = i < L.length - 1 ? L[i + 1].y - l.y : 99;
      const ayrik = (ust > aralik * 1.4 || i === 0) && (alt > aralik * 1.3 || alt < 0);
      const baslik = buyuk || (l.t.length < 70 && l.kisa && ayrik && (tekBuyuk || BOLUM.test(l.t)));
      let yeni = !on || baslik !== (o.tur === 'baslik');
      if (!yeni) {
        const d = l.y - on.y;
        const sutunAtladi = d < -aralik;
        if (baslik) yeni = d > l.boy * 2.2 || Math.abs(l.boy - on.boy) > on.boy * .2;
        else if (sutunAtladi) yeni = SON.test(on.t) && on.kisa || girinti;
        else yeni = d > aralik * 1.45
          || (girinti && l.x - on.x > govde * .6)
          || (on.kisa && SON.test(on.t))
          || Math.abs(l.boy - on.boy) > govde * .14
          || (/^[-–—•]\s/.test(l.t) && SON.test(on.t))
          || siir;
      }
      if (yeni) {
        o = { tur: baslik ? 'baslik' : siir ? 'dize' : 'p', t: l.t, y: l.y, girinti: girinti && !l.ilk, kucuk: l.boy < govde * .88 };
        B.push(o);
      } else {
        o.t = birles(o.t, l.t);
      }
      o.sonKisa = l.kisa;
      on = l;
    });
    // Paragraf başları girintili dizilmiş kitapta girintisiz ilk satır önceki sayfanın devamıdır
    if (B.filter(b => b.girinti).length && B[0]) B[0].girintili = true;
    for (const r of resimler) {
      const i = B.findIndex(b => b.y > r.y);
      B.splice(i < 0 ? B.length : i, 0, r);
    }
    return { harf, B };
  }

  // Metin sayfasının içindeki şekil/fotoğrafların yerini bulur
  async #resimler(p, harf) {
    if (harf < 25) return [];
    return (await this.#resimKutulari(p)).filter(r => r.alan > .03 && r.alan < .8 && r.kutu[2] > 40 && r.kutu[3] > 30).slice(0, 6);
  }
  async #resimKutulari(p) {
    const sayfa = await this.doc.getPage(p), O = this.pdfjs.OPS;
    const vp = sayfa.getViewport({ scale: 1 });
    const op = await sayfa.getOperatorList();
    let m = vp.transform; const yigin = [], S = [];
    op.fnArray.forEach((f, i) => {
      const a = op.argsArray[i];
      if (f === O.save) yigin.push(m);
      else if (f === O.restore) m = yigin.pop() || vp.transform;
      else if (f === O.transform) m = carp(m, a);
      else if (f === O.paintFormXObjectBegin) { yigin.push(m); if (a?.[0]) m = carp(m, a[0]); }
      else if (f === O.paintFormXObjectEnd) m = yigin.pop() || vp.transform;
      else if (f === O.paintImageXObject || f === O.paintInlineImageXObject || f === O.paintImageMaskXObject) {
        const X = [m[4], m[4] + m[0], m[4] + m[2], m[4] + m[0] + m[2]], Y = [m[5], m[5] + m[1], m[5] + m[3], m[5] + m[1] + m[3]];
        const x = Math.max(0, Math.min(...X)), y = Math.max(0, Math.min(...Y));
        const g = Math.min(vp.width, Math.max(...X)) - x, u = Math.min(vp.height, Math.max(...Y)) - y;
        const alan = g * u / (vp.width * vp.height);
        if (g > 0 && u > 0) S.push({ tur: 'resim', kutu: [x, y, g, u], oran: u / g, y, alan });
      }
    });
    return S;
  }

  #sayfaP(p) {
    if (p < 1 || p > this.n) return Promise.resolve(null);
    if (!this.par.has(p)) {
      this.par.set(p, this.#sayfa(p));
      if (this.par.size > 150) this.par.delete(this.par.keys().next().value);
    }
    return this.par.get(p);
  }
  static devam(a, b) { // b, a paragrafının sonraki sayfadaki devamı mı?
    return a && b && a.tur === 'p' && b.tur === 'p' && !b.girinti
      && (kucukHarf(b.t[0]) || (b.girintili && !a.sonKisa) || !SON.test(a.t) || (/[\p{L}][-\u00ad‐]$/u.test(a.t)));
  }

  // p. sayfada BAŞLAYAN paragraflar; i numarası her açılışta aynıdır,
  // notlar ve kaldığın yer buna bağlanır.
  async paragraflar(p) {
    const s = await this.#sayfaP(p);
    if (!s) return [];
    const once = await this.#sayfaP(p - 1);
    const B = s.B.map((b, i) => ({ ...b, s: p, i }));
    if (once && Metin.devam(once.B.at(-1), B[0])) B.shift();
    let son = B.at(-1), q = p + 1;
    while (son && q <= this.n && q < p + 4) {
      const d = await this.#sayfaP(q);
      if (!d || !Metin.devam(son, d.B[0])) break;
      son.t = birles(son.t, d.B[0].t);
      if (d.B.length > 1) break;
      q++;
    }
    for (const b of B) if (b.t) b.t = b.t.replace(/\u00ad/g, '');
    return B;
  }

  // Kitap yazı mı, yoksa taranmış resim mi?
  #ornek() { return new Set([.1, .2, .35, .5, .65, .8].map(k => Math.max(1, Math.ceil(this.n * k)))); }
  // Sayfaları resimden oluşan PDF (tarama, çizgi roman, dergi, slayt). Arkasında gizli
  // yazı katmanı olsa bile kendi sayfasıyla gösterilir.
  async resimliMi() {
    const p = this.#ornek(); let r = 0;
    for (const q of p) if ((await this.#resimKutulari(q).catch(() => [])).reduce((a, x) => a + x.alan, 0) > .5) r++;
    return r >= p.size * .5;
  }
  async yaziliMi() {
    const p = this.#ornek();
    let dolu = 0;
    for (const q of p) { const s = await this.satirlar(q); if (s.L.reduce((a, l) => a + l.t.length, 0) > 80) dolu++; }
    return dolu >= Math.max(1, p.size * .34);
  }
}

export function birles(a, b) {
  if (/\p{L}[-\u00ad‐]$/u.test(a) && kucukHarf(b[0])) return a.slice(0, -1) + b;
  return a + ' ' + b;
}
export const sade = t => t.replace(/[İI]/g, c => c === 'İ' ? 'i' : 'ı').toLowerCase()
  .replace(/[âîûÂÎÛ’]/g, c => ({ â: 'a', î: 'i', û: 'u', '’': "'" })[c] || c);

// Türkçe heceleme: ünlüden hemen önceki ünsüz yeni hecenin başıdır.
// Satır sonunda bölünebilsin diye görünmez tire (U+00AD) koyar.
const UNLU = 'aeıioöuüâîûAEIİOÖUÜÂÎÛ';
export const hecele = t => t.replace(/\p{L}{5,}/gu, k => {
  let c = k.slice(0, 2);
  for (let i = 2; i < k.length; i++) {
    const u = UNLU.includes(k[i]), sonraki = i + 1 < k.length && UNLU.includes(k[i + 1]);
    if (i <= k.length - 2 && (u ? UNLU.includes(k[i - 1]) : sonraki)) c += '\u00ad';
    c += k[i];
  }
  return c;
});
export const turkceMi = t => (t.match(/[ışğİŞĞ]/g) || []).length > t.length * .012;
