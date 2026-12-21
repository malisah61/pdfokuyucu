// Kitap modu: yazıyı ekrana göre yeniden dizer, ekran ekran çevrilir.
import { h, resimCiz } from './arac.js';
import { hecele, turkceMi } from './metin.js';

// Ekrandaki yazıda görünmez heceleme tireleri vardır; konumlar onlar sayılmadan tutulur.
const uzun = t => { let n = 0; for (let i = 0; i < t.length; i++) if (t.charCodeAt(i) !== 173) n++; return n; };
const yerel = (t, k) => { let i = 0; while (i < t.length && (k > 0 || t.charCodeAt(i) === 173)) if (t.charCodeAt(i++) !== 173) k--; return i; };

const BLOK = 6;
export class KitapModu {
  constructor(kok, metin, doc, { yerDegisti, orta, secim, notlar, cevrildi: basladi }) {
    Object.assign(this, { kok, metin, doc, yerDegisti, orta, secim, notlar, basladi });
    this.akis = h('div', { class: 'akis' });
    this.pencere = h('div', { class: 'pencere' }, this.akis);
    kok.replaceChildren(this.pencere);
    this.k = 0; this.bas = 0; this.son = 0; this.canli = true; this.sira = Promise.resolve();
    this.#dokunma();
    this.boyutG = new ResizeObserver(() => { clearTimeout(this.bz); this.bz = setTimeout(() => this.yenidenDiz(), 120); });
    this.boyutG.observe(this.pencere);
    this.secimF = () => this.#secimOku();
    document.addEventListener('selectionchange', this.secimF);
  }
  kapat() { this.canli = false; this.boyutG.disconnect(); document.removeEventListener('selectionchange', this.secimF); this.kok.replaceChildren(); }

  // --- içerik ---
  async #blok(a, b) {
    const f = document.createDocumentFragment();
    for (let p = a; p <= b; p++) for (const x of await this.metin.paragraflar(p)) f.append(this.#oge(x));
    return f;
  }
  #oge(x) {
    let e;
    if (x.tur === 'resim') {
      e = h('figure', { style: `--oran:${x.oran}` }, h('canvas', {}));
      e.dataset.bekliyor = '1'; e._kutu = x.kutu;
    } else {
      e = h(x.tur === 'baslik' ? 'h2' : 'p', { class: [x.tur === 'dize' && 'dize', x.kucuk && 'kucuk', x.girinti && 'girinti'].filter(Boolean).join(' ') });
      e._t = x.t.replace(/\u00ad/g, ''); e._hece = x.tur !== 'baslik' && turkceMi(x.t); this.#boya(e, x.s, x.i);
    }
    e.dataset.s = x.s; e.dataset.i = x.i;
    return e;
  }
  #boya(e, s, i) { // paragrafı işaretli yerleriyle yazar
    const N = this.notlar().filter(n => n.s === s && n.i === i).sort((a, b) => a.a - b.a);
    let k = 0; const P = [], H = t => e._hece ? hecele(t) : t;
    for (const n of N) {
      if (n.a < k) continue;
      P.push(H(e._t.slice(k, n.a)), h('mark', { class: 'r' + n.renk + (n.not ? ' notlu' : ''), 'data-n': n.id }, H(e._t.slice(n.a, n.b))));
      k = n.b;
    }
    P.push(H(e._t.slice(k))); e.replaceChildren(...P.filter(Boolean));
  }
  notlariYenile() { for (const e of this.akis.children) if (e._t) this.#boya(e, +e.dataset.s, +e.dataset.i); }

  git(yer) { return this.sira = this.sira.then(() => this.#git(yer)).catch(e => console.error(e)); }
  async #git({ s, i, o = 0 }) {
    if (!this.canli) return;
    // Android ekran ölçüsünü geç verebilir; ölçü gelmeden dizmeye başlama
    while (this.canli && !(this.gen > 80 && this.pencere.clientHeight > 80)) await new Promise(r => setTimeout(r, 40));
    if (!this.canli) return;
    const basa = i === undefined; i ??= 0; // yalnızca sayfa verildiyse hedef ekranın en üstüne gelir
    let e = this.#bul(s, i);
    if (!e) {
      this.bas = s; this.son = Math.min(this.metin.n, s + BLOK - 1);
      const f = await this.#blok(this.bas, this.son);
      if (!this.canli) return;
      this.akis.replaceChildren(f);
      await this.#doldur();
      e = this.#bul(s, i);
    }
    if (basa && e?.previousElementSibling) e.classList.add('kes');
    this.k = e ? this.#ekran(e, o) : 0;
    this.#kaydir(false); this.#bildir();
    await this.#yakinlariYukle();
  }
  #bul(s, i) {
    const C = [...this.akis.children];
    if (!C.length || s < this.bas || s > this.son) return null;
    return C.find(e => +e.dataset.s === s && +e.dataset.i >= i) || C.find(e => +e.dataset.s > s) || C.at(-1);
  }
  async #doldur() { // ekranı doldurmaya yetecek kadar yazı olsun
    while (this.canli && this.sayisi < 3 && this.son < this.metin.n) await this.#ekle();
  }
  async #ekle() {
    const a = this.son + 1, b = Math.min(this.metin.n, a + BLOK - 1);
    const f = await this.#blok(a, b);
    if (this.canli) { this.akis.append(f); this.son = b; }
  }
  get gen() { return this.pencere.clientWidth; }
  get sayisi() { return Math.max(1, Math.round((this.akis.scrollWidth + this.#bosluk()) / this.gen)); }
  #bosluk() { return parseFloat(getComputedStyle(this.akis).columnGap) || 0; }
  #ekranX(x) { return Math.max(0, Math.floor((x - this.akis.getBoundingClientRect().left + 2) / this.gen)); }
  #ekran(e, o = 0) {
    if (o && e._t) { const r = this.#aralik(e, o, Math.min(o + 1, e._t.length)).getClientRects()[0]; if (r) return this.#ekranX(r.left); }
    return this.#ekranX((e.getClientRects()[0] || e.getBoundingClientRect()).left);
  }
  #aralik(e, a, b) {
    const r = document.createRange(), w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    let k = 0, n, bas = false;
    while ((n = w.nextNode())) {
      const u = uzun(n.data);
      if (!bas && a < k + u) { r.setStart(n, yerel(n.data, a - k)); bas = true; }
      if (bas && b <= k + u) { r.setEnd(n, yerel(n.data, b - k)); return r; }
      k += u;
    }
    r.selectNodeContents(e); return r;
  }

  // Ekranın ilk satırının kitaptaki yeri
  yer() {
    const sol = this.pencere.getBoundingClientRect().left, sag = sol + this.gen;
    for (const e of this.akis.children) {
      const R = [...e.getClientRects()], g = R.find(r => r.right > sol + 2 && r.left < sag - 2);
      if (!g) continue;
      let o = 0;
      if (e._t && R[0].left < sol - 2) { // paragraf önceki ekranda başlamış: ilk görünen harfi bul
        let a = 0, b = e._t.length;
        while (a < b) {
          const m = (a + b) >> 1, r = this.#aralik(e, m, Math.min(m + 1, e._t.length)).getBoundingClientRect();
          if (r.left < sol - 2) a = m + 1; else b = m;
        }
        o = a;
      }
      return { s: +e.dataset.s, i: +e.dataset.i, o, alinti: e._t ? e._t.slice(o, o + 90) : 'Resim' };
    }
    return this.sonYer || { s: this.bas, i: 0, o: 0, alinti: '' };
  }
  #bildir() {
    const y = this.sonYer = this.yer();
    const bitti = !!this.cevirdi && this.son >= this.metin.n && this.k >= this.sayisi - 1;
    this.yerDegisti(y, bitti);
  }

  // --- çevirme ---
  #kaydir(canlandir = true, ek = 0) {
    this.akis.style.transition = canlandir ? '' : 'none';
    this.akis.style.transform = `translate3d(${-this.k * this.gen + ek}px,0,0)`;
  }
  cevir(y) {
    this.basladi?.();
    return this.sira = this.sira.then(async () => {
      if (!this.canli) return;
      if (y > 0) {
        if (this.k >= this.sayisi - 1 && this.son < this.metin.n) await this.#ekle();
        if (this.k >= this.sayisi - 1) return this.#kaydir();
        this.k++; this.cevirdi = true;
      } else {
        if (this.k === 0) {
          if (this.bas <= 1) return this.#kaydir();
          await this.#oneEkle();
        }
        this.k = Math.max(0, this.k - 1);
      }
      this.#kaydir(); this.#bildir();
      this.#yakinlariYukle();
    }).catch(e => console.error(e));
  }
  async #oneEkle() {
    const ilk = this.akis.firstElementChild, a = Math.max(1, this.bas - BLOK);
    const f = await this.#blok(a, this.bas - 1);
    this.akis.prepend(f); this.bas = a;
    this.k = ilk ? this.#ekran(ilk) : 0;
    // ilk öğe ekranın ortasında kaldıysa bir önceki ekran aynı ekranın başıdır
    if (ilk && ilk.getClientRects()[0]?.top > this.pencere.getBoundingClientRect().top + 40) this.k++;
    this.#kaydir(false); void this.akis.offsetWidth;
  }
  async #yakinlariYukle() {
    const sol = (this.k - 1) * this.gen, sag = (this.k + 3) * this.gen, t = this.akis.getBoundingClientRect().left;
    for (const e of this.akis.querySelectorAll('figure[data-bekliyor]')) {
      const x = e.getBoundingClientRect().left - t;
      if (x < sol || x > sag) continue;
      delete e.dataset.bekliyor;
      resimCiz(this.doc, +e.dataset.s, e.firstChild, e._kutu).then(dolu => { if (!dolu) e.classList.add('bos'); }).catch(() => e.classList.add('bos'));
    }
    if (this.k > this.sayisi - 4 && this.son < this.metin.n) {
      this.sira = this.sira.then(() => this.canli && this.k > this.sayisi - 4 && this.son < this.metin.n && this.#ekle());
    }
  }
  yenidenDiz() { const y = this.sonYer; if (y && this.canli) return this.git(y); }

  // --- dokunma ---
  #dokunma() {
    const P = this.pencere; let b = null;
    const secili = () => !getSelection().isCollapsed;
    P.addEventListener('touchstart', e => { b = e.touches.length === 1 && !secili() ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() } : null; }, { passive: true });
    P.addEventListener('touchmove', e => {
      if (!b) return;
      if (secili() || e.touches.length > 1) { b = null; this.#kaydir(); return; }
      const dx = e.touches[0].clientX - b.x, dy = e.touches[0].clientY - b.y;
      if (!b.yatay && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) && Date.now() - b.t < 450) b.yatay = true;
      if (b.yatay) { b.dx = dx; this.#kaydir(false, dx); }
    }, { passive: true });
    const bitir = () => {
      if (b?.yatay) { this.cevrildi = Date.now(); Math.abs(b.dx) > 45 ? this.cevir(b.dx < 0 ? 1 : -1) : this.#kaydir(); }
      b = null;
    };
    P.addEventListener('touchend', bitir); P.addEventListener('touchcancel', bitir);
    P.addEventListener('click', e => {
      if (Date.now() - (this.cevrildi || 0) < 300) return;
      if (secili()) return;
      if (Date.now() - (this.secimBitti || 0) < 350) return;
      const m = e.target.closest?.('mark');
      if (m) return this.secim({ var: m.dataset.n });
      const x = (e.clientX - P.getBoundingClientRect().left) / this.gen;
      x < .27 ? this.cevir(-1) : x > .73 ? this.cevir(1) : this.orta();
    });
    // Seçim sırasında tarayıcı içeriği kaydırmaya çalışırsa geri al
    P.addEventListener('scroll', () => { P.scrollLeft = 0; P.scrollTop = 0; });
  }
  #secimOku() {
    const s = getSelection();
    if (s.isCollapsed || !this.akis.contains(s.anchorNode)) {
      if (this.secimVar) { this.secimVar = false; this.secimBitti = Date.now(); this.secim(null); }
      return;
    }
    const r = s.getRangeAt(0), P = [];
    for (const e of this.akis.children) {
      if (!e._t || !r.intersectsNode(e)) continue;
      const on = document.createRange(); on.selectNodeContents(e);
      let a = 0, b = e._t.length;
      if (e.contains(r.startContainer)) { on.setEnd(r.startContainer, r.startOffset); a = uzun(on.toString()); }
      if (e.contains(r.endContainer)) { on.selectNodeContents(e); on.setEnd(r.endContainer, r.endOffset); b = uzun(on.toString()); }
      if (b > a) P.push({ s: +e.dataset.s, i: +e.dataset.i, a, b, t: e._t.slice(a, b) });
    }
    if (P.length) { this.secimVar = true; this.secim({ yeni: P }); }
  }

  // --- sesli okuma desteği ---
  sesOgesi(once) { // sıradaki okunacak paragraf
    const C = [...this.akis.children].filter(e => e._t);
    if (!once) { const y = this.yer(); const e = C.find(e => +e.dataset.s === y.s && +e.dataset.i >= y.i) || C.find(e => +e.dataset.s > y.s); return e && { e, o: +e.dataset.i === y.i && +e.dataset.s === y.s ? y.o : 0 }; }
    const e = C[C.indexOf(once) + 1]; return e && { e, o: 0 };
  }
  sesGoster(e, o = 0) {
    for (const x of this.akis.querySelectorAll('.okunan')) if (x !== e) x.classList.remove('okunan');
    if (!e) return;
    e.classList.add('okunan');
    const k = this.#ekran(e, o);
    if (k !== this.k) { this.k = k; this.#kaydir(); this.#bildir(); this.#yakinlariYukle(); }
  }
  async sesDevam() { if (this.son < this.metin.n) { await (this.sira = this.sira.then(() => this.#ekle())); return true; } return false; }
}
