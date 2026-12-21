// Sayfa modu: PDF'in özgün görünümü. Kenar boşluklarını kırpar, alta doğru akar.
import { h, icerikKutusu } from './arac.js';

export class SayfaModu {
  constructor(kok, doc, { yerDegisti, orta, kirp, tek, cevrildi: basladi }) {
    // tek: her ekranda bir tam sayfa, yana çevrilir; değilse sayfalar aşağı akar
    Object.assign(this, { kok, doc, yerDegisti, orta, kirpVar: kirp, tek, basladi });
    this.z = 1; this.canli = true; this.S = []; this.gorunur = new Set();
    this.ic = h('div', { class: 'sayfalar' }); this.kap = h('div', { class: 'kaydirma' + (tek ? ' tek' : '') }, this.ic);
    kok.replaceChildren(this.kap);
    this.hazir = this.#kur();
  }
  async #kur() {
    const ilk = await this.doc.getPage(Math.min(2, this.doc.numPages));
    const vp = ilk.getViewport({ scale: 1 });
    this.kutu = this.kirpVar ? await this.#kirpma() : [null, null];
    if (!this.canli) return;
    for (let p = 1; p <= this.doc.numPages; p++) {
      const k = this.kutu[p % 2], or = k ? (vp.height * k[3]) / (vp.width * k[2]) : vp.height / vp.width;
      const e = h('div', { class: 'sayfa', 'data-p': p, style: `aspect-ratio:${1 / or}` });
      e._oran = 1 / or;
      this.S.push(e); this.ic.append(this.tek ? h('div', { class: 'yuva' }, e) : e);
    }
    if (this.tek) {
      this.boyutG = new ResizeObserver(() => {
        const g = this.kap.clientWidth; if (g < 80 || g === this.sonG && this.kap.clientHeight === this.sonU) return;
        const s = this.hedef || 0; this.sonG = g; this.sonU = this.kap.clientHeight; this.z = 1;
        for (const e of this.S) this.#sigdir(e);
        this.kap.scrollLeft = s * g;
        for (const e of this.gorunur) { e._z = 0; this.#ciz(e); }
      });
      this.boyutG.observe(this.kap);
    }
    this.go = new IntersectionObserver(G => {
      for (const g of G) {
        if (g.isIntersecting) { this.gorunur.add(g.target); this.#ciz(g.target); }
        else { this.gorunur.delete(g.target); g.target._is?.cancel(); g.target._is = null; g.target._z = 0; g.target.replaceChildren(); }
      }
    }, { root: this.kap, rootMargin: this.tek ? '0px 120%' : '80% 0px' });
    for (const e of this.S) this.go.observe(e);
    let bekle;
    this.kap.addEventListener('scroll', () => { clearTimeout(bekle); bekle = setTimeout(() => this.#bildir(), 90); }, { passive: true });
    this.#dokunma();
  }
  #sigdir(e, z = 1) { e.style.width = Math.min(this.kap.clientWidth, this.kap.clientHeight * e._oran) * z + 'px'; }
  // Tek ve çift sayfaların ortak yazı alanını birkaç örnek sayfadan bulur
  async #kirpma() {
    const n = this.doc.numPages, K = [null, null];
    for (const tek of [0, 1]) {
      const P = [...new Set([.15, .3, .5, .7, .85].map(k => { let p = Math.max(1, Math.round(n * k)); if (p % 2 !== tek) p++; return p; }))].filter(p => p <= n && p % 2 === tek);
      for (const p of P) {
        const k = await icerikKutusu(this.doc, p); if (!k) continue;
        const c = K[tek];
        K[tek] = c ? [Math.min(c[0], k[0]), Math.min(c[1], k[1]), Math.max(c[0] + c[2], k[0] + k[2]) - Math.min(c[0], k[0]), Math.max(c[1] + c[3], k[1] + k[3]) - Math.min(c[1], k[1])] : k;
      }
    }
    return [K[0] || K[1], K[1] || K[0]];
  }
  async #ciz(e) {
    const p = +e.dataset.p;
    if (e._z === this.z || !this.canli) return;
    e._z = this.z; e._is?.cancel();
    try {
      const sayfa = await this.doc.getPage(p);
      if (!this.gorunur.has(e) || !this.canli) return;
      const v1 = sayfa.getViewport({ scale: 1 }), k = p === 1 ? [0, 0, 1, 1] : this.kutu[p % 2] || [0, 0, 1, 1];
      const g = v1.width * k[2], u = v1.height * k[3];
      e.style.aspectRatio = e._oran = g / u;
      if (this.tek) this.#sigdir(e, this.z > 1 && e === this.#simdiki() ? this.z : 1);
      let olcek = e.clientWidth * Math.min(devicePixelRatio || 1, 2.5) / g;
      olcek = Math.min(olcek, Math.sqrt(9e6 / (g * u)));
      const c = h('canvas', { width: Math.round(g * olcek), height: Math.round(u * olcek) });
      const vp = sayfa.getViewport({ scale: olcek, offsetX: -k[0] * v1.width * olcek, offsetY: -k[1] * v1.height * olcek });
      const is = e._is = sayfa.render({ canvas: c, canvasContext: c.getContext('2d', { alpha: false }), viewport: vp });
      await is.promise;
      if (e._is === is && this.gorunur.has(e)) e.replaceChildren(c);
    } catch (x) {
      if (x?.name === 'RenderingCancelledException') return;
      e.replaceChildren(h('p', { class: 'sayfa-hata' }, `${p}. sayfa çizilemedi`));
    }
  }
  #simdiki() {
    if (this.tek) return this.S[Math.max(0, Math.min(this.S.length - 1, Math.round(this.kap.scrollLeft / this.kap.clientWidth)))];
    const y = this.kap.scrollTop + this.kap.clientHeight * .3; let a = 0, b = this.S.length - 1;
    while (a < b) { const m = (a + b + 1) >> 1; this.S[m].offsetTop <= y ? a = m : b = m - 1; }
    return this.S[a];
  }
  #bildir() {
    if (!this.canli || !this.S.length || this.kap.clientHeight < 80) return;
    const e = this.#simdiki(), k = this.kap;
    if (this.tek) {
      const no = +e.dataset.p - 1;
      if (no !== this.hedef) this.#zoomSifirla();
      this.hedef = no;
      return this.yerDegisti({ s: no + 1, i: 0, o: 0, oran: 0, alinti: '' }, !!this.cevirdi && no === this.S.length - 1);
    }
    const oran = Math.max(0, Math.min(.999, (k.scrollTop - e.offsetTop) / e.offsetHeight));
    this.yerDegisti({ s: +e.dataset.p, i: 0, o: 0, oran, alinti: '' }, !!this.cevirdi && k.scrollTop + k.clientHeight >= k.scrollHeight - 30);
  }
  async git({ s, oran = 0 }) {
    await this.hazir;
    while (this.canli && this.kap.clientHeight < 80) await new Promise(r => setTimeout(r, 40));
    const e = this.S[s - 1]; if (!e) return;
    if (this.tek) { this.#zoomSifirla(); this.hedef = s - 1; this.kap.scrollLeft = (s - 1) * this.kap.clientWidth; return this.#bildir(); }
    this.kap.scrollTop = e.offsetTop + oran * e.offsetHeight; this.#bildir();
  }
  async cevir(y) { await this.hazir; this.cevirdi = true;
    if (this.tek) {
      this.basladi?.(); this.#zoomSifirla();
      const no = Math.max(0, Math.min(this.S.length - 1, this.#simdiki().dataset.p - 1 + y));
      return this.kap.scrollTo({ left: no * this.kap.clientWidth, behavior: 'smooth' });
    }
    this.kap.scrollBy({ top: y * this.kap.clientHeight * .88, behavior: 'smooth' }); }
  #zoomSifirla() {
    if (!this.tek || this.z === 1) return;
    this.z = 1; for (const e of this.gorunur) { this.#sigdir(e); e._z = 0; this.#ciz(e); }
  }
  #zoom(z, cx, cy) {
    z = Math.max(1, Math.min(5, z)); const k = this.kap, o = z / this.z;
    if (Math.abs(o - 1) < .001) return;
    if (this.tek) { // yalnızca bu sayfa büyür, kendi içinde kaydırılır
      const e = this.#simdiki(), y = e.parentNode, a = e.getBoundingClientRect(), r = k.getBoundingClientRect();
      const ox = (r.left + cx - a.left) / a.width, oy = (r.top + cy - a.top) / a.height;
      this.z = z; this.#sigdir(e, z);
      const b = e.getBoundingClientRect();
      y.scrollLeft += b.left + ox * b.width - r.left - cx; y.scrollTop += b.top + oy * b.height - r.top - cy;
      clearTimeout(this.zb); this.zb = setTimeout(() => this.#ciz(e), 220); return;
    }
    const x = (k.scrollLeft + cx) * o - cx, y = (k.scrollTop + cy) * o - cy;
    this.z = z; this.ic.style.width = z * 100 + '%'; k.scrollLeft = x; k.scrollTop = y;
    clearTimeout(this.zb); this.zb = setTimeout(() => { for (const e of this.gorunur) this.#ciz(e); }, 220);
  }
  #dokunma() {
    const K = this.kap; let u = 0, tek, son = 0;
    const olc = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    K.addEventListener('touchstart', e => { if (e.touches.length === 2) u = olc(e.touches); }, { passive: true });
    K.addEventListener('touchmove', e => {
      this.cevirdi = true; if (e.touches.length !== 2 || !u) return; e.preventDefault();
      const d = olc(e.touches), r = K.getBoundingClientRect();
      this.#zoom(this.z * d / u, (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top);
      u = d;
    }, { passive: false });
    K.addEventListener('touchend', () => { u = 0; });
    K.addEventListener('click', e => {
      const r = K.getBoundingClientRect(), yer = (e.clientX - r.left) / r.width;
      if (this.tek && this.z === 1 && (yer < .2 || yer > .8)) return this.cevir(yer < .5 ? -1 : 1);
      if (Date.now() - son < 280) { clearTimeout(tek); son = 0; this.#zoom(this.z > 1.05 ? 1 : 2, e.clientX - r.left, e.clientY - r.top); return; }
      son = Date.now(); tek = setTimeout(() => this.orta(), 285);
    });
  }
  yenidenDiz() { }
  notlariYenile() { }
  kapat() { this.canli = false; this.go?.disconnect(); this.boyutG?.disconnect(); for (const e of this.gorunur) e._is?.cancel(); this.kok.replaceChildren(); }
}
