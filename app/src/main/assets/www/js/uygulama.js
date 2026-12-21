import * as pdfjs from '../pdfjs/pdf.min.mjs';
import { A, dinle, oku, yaz, silAnahtar, dosyaSec, dosyaSil, kaynak } from './depo.js';
import { h, dugme, simge, resimCiz, gun, sure } from './arac.js';
import { Metin, sade } from './metin.js';
import { KitapModu } from './kitapmodu.js';
import { SayfaModu } from './sayfamodu.js';

const kokU = new URL('../pdfjs/', import.meta.url).href;
pdfjs.GlobalWorkerOptions.workerSrc = kokU + 'pdf.worker.min.mjs';
const $ = id => document.getElementById(id);
const RAF = $('raf'), OKU = $('oku'), ORTU = $('ortu');
const YAZILAR = { Lora: 'Lora,serif', Bitter: 'Bitter,serif', 'Source Sans': '"Source Sans",sans-serif' };
const TEMALAR = { beyaz: ['Beyaz', '#fff', '#1c1a1d'], kagit: ['Kâğıt', '#f3e6cc', '#3a2c1b'], gri: ['Gri', '#c9cdd0', '#1f2427'], gece: ['Gece', '#22252b', '#c6cad1'], siyah: ['Siyah', '#000', '#a8a8a8'] };
const RENK = ['', '#ffcd3c', '#78cd82', '#6eb4ff', '#ff82a5'];

const ayar = { tema: 'beyaz', yazi: 'Lora', boy: 20, satir: 1.55, kenar: 24, hiza: 'justify', isik: 0, sesTusu: true, hedef: 20, hiz: 1, ...oku('ayar', {}) };
let kitaplar = oku('kitaplar', []);
const gunler = oku('gunler', {});
const kaydet = () => yaz('kitaplar', kitaplar);
const ayarYaz = () => yaz('ayar', ayar);
const kapaklar = new Map();
const kapakAl = id => { if (!kapaklar.has(id)) kapaklar.set(id, oku('kapak-' + id, '')); return kapaklar.get(id); };

let bz;
function bildir(m) { const b = $('bildirim'); b.textContent = m; b.classList.add('var'); clearTimeout(bz); bz = setTimeout(() => b.classList.remove('var'), 3200); }
dinle('kayit-hatasi', () => bildir('Kaydedilemedi. Telefonda boş yer kalmamış olabilir.'));
dinle('mesaj', bildir);

// ---------- PDF açma ----------
async function pdfAc(id) {
  const is = pdfjs.getDocument({ ...await kaynak(pdfjs, id), cMapUrl: kokU + 'cmaps/', cMapPacked: true, standardFontDataUrl: kokU + 'standard_fonts/', wasmUrl: kokU + 'wasm/', iccUrl: kokU + 'iccs/', isEvalSupported: false });
  is.onPassword = (ver, neden) => parolaSor(neden === 2, ver, () => is.destroy());
  const doc = await is.promise; doc._is = is; return doc;
}
const pdfKapat = d => d?._is.destroy().catch(() => { });
function hataMetni(e) {
  if (e?.message === 'dosya-yok') return 'Kitabın dosyası telefonda bulunamadı. Kitabı silip yeniden ekle.';
  if (e?.name === 'InvalidPDFException') return 'Bu dosya bozuk ya da PDF değil. Yeniden indirip ekle.';
  if (/destroy|password/i.test(e?.message || '') || e?.name === 'PasswordException') return 'Parola girilmediği için kitap açılmadı.';
  return 'Kitap açılamadı: ' + (e?.message || 'bilinmeyen hata');
}
function parolaSor(yanlis, ver, vazgec) {
  let verildi = false;
  const g = h('input', { class: 'kutu', type: 'password', 'aria-label': 'Parola', autocomplete: 'off' });
  tabaka('Parolalı kitap', h('form', { onsubmit: e => { e.preventDefault(); verildi = true; tabakaKapat(); ver(g.value); } },
    h('p', { class: 'acikla' }, yanlis ? 'Parola yanlış. Tekrar dene.' : 'Bu PDF parolayla korunuyor.'), g, h('button', { class: 'dolu' }, 'Kitabı aç')), { kapaninca: () => { if (!verildi) vazgec(); } });
  g.focus();
}

// ---------- Kitap ekleme ----------
let kuyruk = Promise.resolve();
dinle('kitap-geldi', v => { kuyruk = kuyruk.then(() => ekle(v)).catch(e => bildir(hataMetni(e))); });
async function ekle({ id, ad, boyut, ac }) {
  let k = kitaplar.find(x => x.id === id);
  if (k) { if (ac) return kitapAc(k); return bildir('Bu kitap zaten rafında.'); }
  k = { id, ad: adDuzelt(ad), yazar: '', boyut, eklendi: Date.now(), son: 0, n: 0, yer: { s: 1, i: 0, o: 0 }, oran: 0, sure: 0, okunan: 0 };
  bildir(`“${k.ad}” ekleniyor…`);
  let doc;
  try {
    doc = await pdfAc(id);
    k.n = doc.numPages;
    const { info } = await doc.getMetadata().catch(() => ({ info: {} }));
    const t = (info?.Title || '').trim(), y = (info?.Author || '').trim();
    if (t.length > 2 && !/^(untitled|microsoft word|adsız|başlıksız|document|.*\.(docx?|indd|pdf|qxd|rtf))/i.test(t) && !/[\uFFFD\u0000-\u001f]/.test(t)) k.ad = t;
    if (y.length > 2 && !/^(admin|user|kullanıcı|pc|windows|casper|asus|hp|lenovo|acer|microsoft|unknown)/i.test(y)) k.yazar = y;
    const c = document.createElement('canvas');
    if (await resimCiz(doc, 1, c, null, 300)) { const u = c.toDataURL('image/jpeg', .78); yaz('kapak-' + id, u); kapaklar.set(id, u); }
    const m = new Metin(pdfjs, doc); k.yazili = await m.yaziliMi(); k.resimli = !k.yazili || await m.resimliMi();
  } catch (e) {
    await dosyaSil(id); rafCiz(); return bildir(hataMetni(e));
  } finally { pdfKapat(doc); }
  kitaplar.unshift(k); kaydet(); rafCiz();
  if (ac) kitapAc(k); else bildir(`“${k.ad}” rafa eklendi.`);
}
const adDuzelt = a => (a || 'Adsız kitap').replace(/\.pdf$/i, '').replace(/[_+]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Adsız kitap';

// ---------- Raf ----------
let suzgec = 'hepsi', arama = null;
const kapakEl = (k, kurdele = true) => {
  const u = kapakAl(k.id);
  return h('div', { class: 'kapak', style: (u ? `background-image:url(${u});` : '') + `--ilerleme:${k.oran}` }, !u && h('div', { class: 'yok' }, k.ad), kurdele && k.oran > 0 && h('i', {}));
};
const yuzde = k => k.bitti ? 'Bitti' : k.oran > 0 ? `%${Math.max(1, Math.round(k.oran * 100))}` : 'Başlanmadı';
function kalan(k) { // okuma hızına göre kalan süre (sn); az veri varsa null
  return k.hizS >= 3 ? k.hizSn / k.hizS * k.n * (1 - k.oran) : null;
}
// ---------- Okuma planı ----------
// k.plan = { bit: 'YYYY-AA-GG', tur: 'sayfa' | 'dakika', bugun: { g, hedef, bas, basSn, ok } }
// Günlük hedef her sabah kalan sayfaya ve güne göre yeniden hesaplanır; okunmayan gün kalanlara dağılır.
const tarih = g => { const [y, a, d] = g.split('-').map(Number); return new Date(y, a - 1, d); };
const gunEkle = n => { const d = new Date(); d.setDate(d.getDate() + n); return gun(d); };
const gunKaldi = bit => Math.round((tarih(bit) - tarih(gun())) / 864e5) + 1; // bugün dahil
const kalanSayfa = k => Math.max(1, Math.ceil(k.n * (1 - k.oran) - 1e-6));
// Hız yalnızca gerçekten okunan sayfalardan ölçülür (bkz. hizOlc); çevirip geçilenler sayılmaz.
// Önce bu kitap, sonra diğerleri, yeterli veri yoksa sayfa başına 100 saniye.
function sayfaSn(k) {
  if (k.hizS >= 3) return k.hizSn / k.hizS;
  const T = kitaplar.reduce((a, x) => [a[0] + (x.hizSn || 0), a[1] + (x.hizS || 0)], [0, 0]);
  return T[1] >= 5 ? T[0] / T[1] : 100;
}
const EN_AZ = 15, EN_COK = 600; // sn: bundan kısa kalınan sayfa okunmamış, uzun kalınan ara verilmiştir
function hizOlc(o, s) {
  const t = Date.now(), once = o.sayfaBas; if (once?.s === s) return;
  o.sayfaBas = { s, t };
  if (!once || s <= once.s || s - once.s > 3) return;
  const d = (t - once.t) / 1000, b = d / (s - once.s);
  if (b >= EN_AZ && b <= EN_COK) { o.k.hizSn = (o.k.hizSn || 0) + d; o.k.hizS = (o.k.hizS || 0) + s - once.s; }
}
const birim = p => p.tur === 'dakika' ? 'dk' : 'sayfa';
function planBugun(k) {
  const p = k.plan; if (!p || k.bitti) return null;
  const kl = gunKaldi(p.bit); if (kl < 1) return { gecti: true };
  if (p.bugun?.g !== gun()) {
    const s = Math.ceil(kalanSayfa(k) / kl);
    p.sn = sayfaSn(k);
    p.bugun = { g: gun(), hedef: p.tur === 'dakika' ? Math.max(1, Math.ceil(s * p.sn / 60)) : s, bas: k.oran * k.n, basSn: k.sure };
    kaydet();
  }
  const b = p.bugun, yap = Math.max(0, Math.floor((p.tur === 'dakika' ? (k.sure - b.basSn) / 60 : k.oran * k.n - b.bas) + 1e-6));
  return { hedef: b.hedef, yap, kl, metin: `${yap} / ${b.hedef} ${birim(p)}` };
}
function planDenetle(k) {
  const b = planBugun(k); if (!b || b.gecti || k.plan.bugun.ok || b.yap < b.hedef) return;
  k.plan.bugun.ok = 1; (gunler[gun()] ||= { sn: 0, s: 0 }).ok = 1; yaz('gunler', gunler); kaydet();
  bildir('Bugünkü hedefin tamam. Eline sağlık!');
}
function planSor(k, gecti) {
  const kl = kalanSayfa(k), sn = sayfaSn(k), enCok = Math.max(1, Math.min(730, kl)), sin = g => Math.max(1, Math.min(enCok, Math.round(g) || 1));
  const eski = k.plan;
  let gn = sin(eski && !gecti ? gunKaldi(eski.bit) : [7, 14, 21, 30].find(g => kl / g <= 20) || Math.ceil(kl / 20)), tur = eski?.tur || 'sayfa', karar = false;
  const sayfa = () => Math.ceil(kl / gn), dk = () => Math.max(1, Math.ceil(sayfa() * sn / 60));
  const gunG = h('input', { class: 'kutu', type: 'number', inputmode: 'numeric', min: 1, max: enCok, 'aria-label': 'Kaç günde', onchange: e => { gn = sin(+e.target.value); yazdir(); } });
  const hazirlar = [7, 14, 21, 30, 60].filter(g => g <= enCok).map(g => h('button', { onclick: () => { gn = g; yazdir(); } }, String(g)));
  const turlar = [['sayfa', 'Sayfa'], ['dakika', 'Dakika']].map(([v, m]) => h('button', { onclick: () => { tur = v; yazdir(); } }, m));
  const buyuk = h('strong', {}), alt = h('p', { class: 'acikla' });
  // Günlük miktarı değiştirince gün sayısı ona göre değişir
  const oyna = y => {
    if (tur === 'sayfa') { const x = Math.max(1, sayfa() + y); let g = sin(Math.ceil(kl / x)); if (g === gn) g = sin(gn - y); gn = g; }
    else { const x = Math.max(1, dk() + y * 5); let g = sin(Math.ceil(kl * sn / 60 / x)); if (g === gn) g = sin(gn - y); gn = g; }
    yazdir();
  };
  const yazdir = () => {
    gunG.value = gn;
    hazirlar.forEach(b => b.setAttribute('aria-pressed', String(+b.textContent === gn)));
    turlar.forEach((b, i) => b.setAttribute('aria-pressed', String((i ? 'dakika' : 'sayfa') === tur)));
    buyuk.textContent = tur === 'sayfa' ? `${sayfa()} sayfa` : `${dk()} dk`;
    const son = tarih(gunEkle(gn - 1)).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
    alt.textContent = `Her gün ${tur === 'sayfa' ? `yaklaşık ${sure(sayfa() * sn)} sürer` : `yaklaşık ${sayfa()} sayfa eder`}. Kitap ${son} günü biter.`;
  };
  yazdir();
  tabaka(gecti ? 'Plan süresi doldu' : 'Okuma planı', h('div', { class: 'plan' },
    h('p', { class: 'acikla' }, gecti ? `${kl} sayfa kaldı. Yeni bir süre seçelim mi?` : `${k.ad}, ${k.oran > 0 ? 'kalan ' : ''}${kl} sayfa`),
    h('div', { class: 'ayar' }, h('div', {}, 'Kaç günde bitirmek istiyorsun?'), h('div', { class: 'secenek' }, hazirlar), h('div', { class: 'gunsatir' }, gunG, h('span', {}, 'gün'))),
    h('div', { class: 'ayar' }, h('div', {}, 'Günlük hedefin ne olsun?'), h('div', { class: 'secenek' }, turlar)),
    h('div', { class: 'hedefkutu' }, h('button', { 'aria-label': 'Hedefi azalt', onclick: () => oyna(-1) }, '−'), h('div', {}, buyuk, h('span', {}, 'her gün')), h('button', { 'aria-label': 'Hedefi artır', onclick: () => oyna(1) }, '+')),
    alt,
    h('button', { class: 'dolu', onclick: () => {
      gn = sin(+gunG.value); karar = true; k.plan = { bit: gunEkle(gn - 1), tur }; kaydet(); tabakaKapat(); const b = planBugun(k);
      bildir(`Bugünkü hedefin ${b.hedef} ${birim(k.plan)}.`); if (O) { if (O.yer) konumYaz(); } else rafCiz();
    } }, 'Planı başlat'),
    h('button', { class: 'bosd', onclick: () => { karar = true; k.plan = null; kaydet(); tabakaKapat(); if (O) { if (O.yer) konumYaz(); } else rafCiz(); } }, 'Plansız oku')),
    { kapaninca: () => { if (!karar && (k.plan === undefined || gecti)) { k.plan = null; kaydet(); if (O?.yer) konumYaz(); } } });
}
// Eski sürüm çevrilip geçilen sayfaları da hıza katıyordu: o ölçüm atılır, dakika hedefi yeniden hesaplanır
for (const k of kitaplar) if (k.hizS === undefined) { k.hizS = k.hizSn = 0; if (k.plan?.tur === 'dakika') delete k.plan.bugun; }
// Eski sürümdeki bitirme tarihi plana dönüşür
for (const k of kitaplar) if (k.hedefGun) { k.plan ??= { bit: k.hedefGun, tur: 'sayfa' }; delete k.hedefGun; }

function rafCiz() {
  const bugun = gun(), son = [...kitaplar].filter(k => k.son && !k.bitti).sort((a, b) => b.son - a.son)[0];
  const ust = h('div', { class: 'kapaklik' }, h('header', {}, h('h1', {}, 'Ayraç'), dugme('grafik', 'Okuma günlüğü', gunlukAc)));
  if (son) {
    const kl = kalan(son), pb = planBugun(son);
    ust.append(h('button', { class: 'devam', onclick: () => kitapAc(son) }, kapakEl(son), h('div', {},
      h('div', { class: 'ad' }, son.ad), h('div', { class: 'alt' }, `Sayfa ${son.yer.s} / ${son.n}`), pb && !pb.gecti ? h('div', { class: 'alt' }, pb.kl === 1 ? 'Planın son günü' : `Planda ${pb.kl} gün kaldı`) : kl && h('div', { class: 'alt' }, `Bitmesine ${sure(kl)}`), h('span', { class: 'git' }, 'Okumaya devam et'))));
  } else if (!kitaplar.length) {
    ust.append(h('div', { class: 'bosraf' }, h('p', {}, 'Telefonundaki PDF kitapları ekle, yazısı ekranına göre yeniden dizilsin.'),
      h('div', {}, 'İnternet kullanmaz, reklam göstermez. Kitapların telefonunda kalır.')));
  }
  const P = [ust];
  if (kitaplar.length) {
    const sn = gunler[bugun]?.sn || 0, G = [], pb = son && planBugun(son), planli = pb && !pb.gecti;
    for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); G.push(gunler[gun(d)] || { sn: 0 }); }
    const en = Math.max(ayar.hedef * 60, ...G.map(x => x.sn));
    P.push(h('button', { class: 'gunluk', onclick: gunlukAc, 'aria-label': 'Okuma günlüğü' }, h('div', {}, h('strong', {}, planli ? pb.metin : sn < 30 ? '0 dk' : sure(sn)), h('span', {}, !planli ? `bugün, hedef ${ayar.hedef} dk` : pb.yap >= pb.hedef ? 'bugünkü hedef tamam' : 'bugünkü hedefin')),
      h('div', { class: 'gunler' }, G.map(x => h('b', { class: x.ok || !planli && x.sn >= ayar.hedef * 60 ? 'tamam' : x.sn > 30 ? 'az' : '', style: `--y:${x.sn / en}` })))));
    P.push(h('div', { class: 'suz' }, [['hepsi', 'Tümü'], ['okunuyor', 'Okunan'], ['bitti', 'Biten']].map(([a, b]) => h('button', { 'aria-pressed': String(suzgec === a), onclick: () => { suzgec = a; rafCiz(); } }, b)),
      dugme('ara', 'Rafta ara', () => { arama = arama === null ? '' : null; rafCiz(); RAF.querySelector('.ara')?.focus(); })));
    const izgara = h('div', { class: 'kitaplar' });
    const doldur = () => {
      const q = sade(arama || '');
      const L = kitaplar.filter(k => (suzgec === 'hepsi' || (suzgec === 'bitti' ? k.bitti : !k.bitti && k.oran > 0)) && sade(k.ad + ' ' + k.yazar).includes(q)).sort((a, b) => (b.son || b.eklendi) - (a.son || a.eklendi));
      izgara.replaceChildren(...L.map(kitapEl));
      izgara.nextSibling && (izgara.nextSibling.hidden = L.length > 0);
    };
    if (arama !== null) P.push(h('input', { class: 'ara', type: 'search', placeholder: 'Kitap ya da yazar', value: arama, oninput: e => { arama = e.target.value; doldur(); } }));
    P.push(izgara, h('p', { class: 'not-bos', hidden: true }, 'Burada kitap yok.'));
    RAF.replaceChildren(...P); doldur();
  } else RAF.replaceChildren(...P);
  RAF.append(h('button', { class: 'ekle', onclick: dosyaSec }, simge('arti'), 'PDF ekle'));
}
function kitapEl(k) {
  let t, uzun = false;
  const bas = () => { uzun = false; t = setTimeout(() => { uzun = true; kitapBilgi(k); }, 480); }, birak = () => clearTimeout(t);
  return h('button', { class: 'kitap', ontouchstart: bas, ontouchend: birak, ontouchmove: birak, ontouchcancel: birak, oncontextmenu: e => { e.preventDefault(); if (!uzun) { uzun = true; birak(); kitapBilgi(k); } }, onclick: () => { if (!uzun) kitapAc(k); uzun = false; } },
    kapakEl(k), h('div', { class: 'ad' }, k.ad), h('div', { class: 'alt' }, yuzde(k)));
}
function kitapBilgi(k) {
  const ad = h('input', { class: 'kutu', value: k.ad, 'aria-label': 'Kitap adı', onchange: e => { k.ad = e.target.value.trim() || k.ad; kaydet(); rafCiz(); } });
  const yazar = h('input', { class: 'kutu', value: k.yazar, placeholder: 'Yazar', 'aria-label': 'Yazar', onchange: e => { k.yazar = e.target.value.trim(); kaydet(); rafCiz(); } });
  const pb = planBugun(k);
  tabaka('Kitap bilgisi', h('div', {},
    h('div', { class: 'olcu' }, h('div', {}, h('strong', {}, yuzde(k)), h('span', {}, `${k.n} sayfa, ${(k.boyut / 1048576).toFixed(1).replace('.', ',')} MB`)), h('div', {}, h('strong', {}, k.sure > 30 ? sure(k.sure) : '0 dk'), h('span', {}, 'okuma süresi'))),
    h('div', { class: 'ayar' }, h('label', {}, 'Ad'), ad), h('div', { class: 'ayar' }, h('label', {}, 'Yazar'), yazar),
    !k.bitti && h('div', { class: 'ayar' }, h('div', {}, 'Okuma planı'), h('p', { class: 'acikla' }, !pb ? 'Bu kitap için plan yok.' : pb.gecti ? 'Plan süresi doldu.' : `Bugün ${pb.metin}. ${pb.kl === 1 ? 'Bugün son gün.' : `${pb.kl} gün kaldı.`} Okumadığın gün olursa hedef kalan günlere dağılır.`),
      h('button', { class: 'bosd', style: 'margin-top:4px', onclick: () => planSor(k, pb?.gecti) }, pb ? 'Planı değiştir' : 'Plan yap')),
    h('button', { class: 'dolu', onclick: () => { tabakaKapat(); kitapAc(k); } }, 'Oku'),
    h('button', { class: 'bosd', onclick: () => paylasAc(k) }, 'Paylaş ve kaydet'),
    h('button', { class: 'bosd', onclick: () => { k.bitti = !k.bitti; if (k.bitti) k.oran = 1; else k.oran = Math.min(.99, (k.yer.s - 1) / k.n); kaydet(); rafCiz(); tabakaKapat(); } }, k.bitti ? 'Bitmedi olarak işaretle' : 'Bitti olarak işaretle'),
    h('button', { class: 'bosd sil', onclick: e => {
      const b = e.currentTarget;
      if (!b._emin) { b._emin = 1; b.textContent = 'Notlarıyla birlikte silinsin mi? Tekrar dokun'; return; }
      kitaplar = kitaplar.filter(x => x !== k); kaydet(); silAnahtar('kapak-' + k.id); silAnahtar('not-' + k.id); dosyaSil(k.id); tabakaKapat(); rafCiz(); bildir('Kitap silindi. Orijinal dosyan yerinde duruyor.');
    } }, 'Kitabı raftan sil')));
}
function gunlukAc() {
  let seri = 0; const d = new Date(); if ((gunler[gun(d)]?.sn || 0) < 60) d.setDate(d.getDate() - 1);
  while ((gunler[gun(d)]?.sn || 0) >= 60) { seri++; d.setDate(d.getDate() - 1); }
  const T = Object.values(gunler), top = T.reduce((a, g) => a + g.sn, 0), sy = T.reduce((a, g) => a + (g.s || 0), 0);
  const e = h('em', {}, ayar.hedef + ' dk'), son = kitaplar.filter(k => k.son && !k.bitti).sort((a, b) => b.son - a.son)[0], pb = son && planBugun(son);
  tabaka('Okuma günlüğü', h('div', {}, h('div', { class: 'olcu' }, [[`${seri} gün`, 'üst üste okudun'], [top > 30 ? sure(top) : '0 dk', 'toplam okuma'], [`${sy} sayfa`, 'okunan PDF sayfası'], [`${kitaplar.filter(k => k.bitti).length} kitap`, 'bitirdin']].map(([a, b]) => h('div', {}, h('strong', {}, a), h('span', {}, b)))),
    son && h('div', { class: 'ayar' }, h('div', {}, 'Okuma planı'), h('p', { class: 'acikla' }, `${son.ad}: ${!pb ? 'plan yok' : pb.gecti ? 'plan süresi doldu' : `bugün ${pb.metin}, ${pb.kl} gün kaldı`}`), h('button', { class: 'bosd', style: 'margin-top:4px', onclick: () => planSor(son, pb?.gecti) }, pb ? 'Planı değiştir' : 'Plan yap')),
    h('div', { class: 'ayar' }, h('label', {}, 'Plansız günlerde hedef', e), h('input', { type: 'range', min: 5, max: 120, step: 5, value: ayar.hedef, 'aria-label': 'Günlük hedef', oninput: v => { ayar.hedef = +v.target.value; e.textContent = ayar.hedef + ' dk'; }, onchange: () => { ayarYaz(); rafCiz(); } })),
    A && h('button', { class: 'bosd', onclick: () => { if (!A.widgetEkle()) bildir('Ana ekranda boş yere basılı tut, Widget’lar listesinden Ayraç’ı seç.'); } }, 'Ana ekrana widget ekle'),
    A && h('p', { class: 'acikla' }, 'Son okuduğun kitabı ve bugünkü okumanı gösterir. Dokununca kaldığın yerden açılır.')));
}

// ---------- PDF paylaşma ve kaydetme ----------
const dosyaAdi = t => (t.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'Kitap') + '.pdf';
async function pdfVer(ne, k) {
  if (A) return A.pdfVer(ne, k.id, dosyaAdi(k.ad));
  const { data } = await kaynak(pdfjs, k.id), u = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
  h('a', { href: u, download: dosyaAdi(k.ad) }).click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
}
const notSirala = N => [...N].sort((a, b) => a.s - b.s || a.i - b.i || a.a - b.a);
function paylasAc(k) {
  const N = notSirala(oku('not-' + k.id, { isaret: [] }).isaret);
  const notVer = ne => { tabakaKapat(); A.notPdf(ne, k.id, dosyaAdi(k.ad + ' - notlar'), JSON.stringify({ ad: k.ad, yazar: k.yazar, notlar: N.map(n => ({ t: n.t, not: n.not || '', s: n.s, renk: RENK[n.renk] })) })); };
  if (O) cubuklar(false);
  tabaka('Paylaş ve kaydet', h('div', {},
    h('p', { class: 'acikla' }, `${k.ad}, ${(k.boyut / 1048576).toFixed(1).replace('.', ',')} MB`),
    h('button', { class: 'dolu', onclick: () => { tabakaKapat(); pdfVer('paylas', k); } }, 'PDF’i paylaş'),
    h('p', { class: 'acikla' }, 'WhatsApp, Drive, e-posta ya da telefonundaki başka bir uygulamaya gönderir.'),
    h('button', { class: 'bosd', onclick: () => { tabakaKapat(); pdfVer('kaydet', k); } }, 'PDF’i başka yere kaydet'),
    h('p', { class: 'acikla' }, 'Klasörü ve dosya adını sen seçersin.'),
    N.length > 0 && h('div', { class: 'ayar' }, h('div', {}, `İşaretlerin ve notların (${N.length})`),
      A && h('button', { class: 'bosd', onclick: () => notVer('paylas') }, 'Notları PDF olarak paylaş'),
      A && h('button', { class: 'bosd', onclick: () => notVer('kaydet') }, 'Notları PDF olarak kaydet'),
      h('button', { class: 'bosd', onclick: () => { tabakaKapat(); paylas(`${k.ad}${k.yazar ? ', ' + k.yazar : ''}\n\n` + N.map(n => `“${n.t}” (s. ${n.s})${n.not ? '\nNot: ' + n.not : ''}`).join('\n\n')); } }, 'Notları yazı olarak paylaş'))));
}

// ---------- Alttan açılan sayfa ----------
let kapaninca = null;
function tabaka(baslik, govde, { sekme, kapaninca: f } = {}) {
  if (!ORTU.hidden) tabakaKapat();
  kapaninca = f || null;
  const g = h('div', { class: 'govde' }, govde);
  ORTU.replaceChildren(h('div', { class: 'tabaka', role: 'dialog', 'aria-modal': 'true', 'aria-label': baslik }, h('header', {}, h('h2', {}, baslik), dugme('kapat', 'Kapat', tabakaKapat)), sekme, g));
  ORTU.hidden = false; return g;
}
function tabakaKapat() { if (ORTU.hidden) return; ORTU.hidden = true; ORTU.replaceChildren(); const f = kapaninca; kapaninca = null; f?.(); }
ORTU.addEventListener('click', e => { if (e.target === ORTU) tabakaKapat(); });

// ---------- Okuma ----------
let O = null; // açık kitap
async function kitapAc(k) {
  if (O) kitapKapat();
  const o = O = { k, not: oku('not-' + k.id, { isaret: [], ayrac: [] }) };
  const alan = o.alan = h('div', { class: 'alan' });
  o.taban = h('div', { class: 'taban' }, h('span', {}), h('span', {}));
  o.kurdele = h('div', { class: 'kurdele' });
  o.ayracD = dugme('ayrac', 'Ayraç koy', ayracKoy);
  o.kaydirac = h('input', { type: 'range', min: 1, max: k.n, value: k.yer.s, 'aria-label': 'Sayfaya git', oninput: e => { o.konum.textContent = `Sayfa ${e.target.value} / ${k.n}`; }, onchange: e => { o.donus = { ...o.yer, t: Date.now() }; git({ s: +e.target.value }); } });
  o.konum = h('span', {}); o.kalan = h('span', {});
  o.modD = h('button', { onclick: modDegis });
  OKU.replaceChildren(alan, o.taban, o.kurdele,
    h('div', { class: 'cubuk ust' }, dugme('geri', 'Rafa dön', kitapKapat), h('div', { class: 'ad' }, k.ad), dugme('ara', 'Kitapta ara', araAc), dugme('paylas', 'Paylaş ve kaydet', () => paylasAc(k)), o.ayracD),
    h('div', { class: 'cubuk alt' }, h('div', { class: 'konum' }, o.konum, o.kalan, o.kaydirac),
      h('div', { class: 'araclar' }, h('button', { onclick: () => listeAc(0) }, simge('liste'), 'İçindekiler'), h('button', { onclick: gorunumAc }, simge('yazi'), 'Görünüm'), h('button', { onclick: sesBaslat }, simge('ses'), 'Dinle'), o.modD)));
  OKU.hidden = false; RAF.hidden = true; OKU.classList.add('gizli');
  alan.replaceChildren(h('div', { class: 'yukleniyor' }, 'Kitap açılıyor'));
  gorunumUygula(); kabukUygula();
  try {
    o.doc = await pdfAc(k.id);
    if (O !== o) return pdfKapat(o.doc);
    o.metin = new Metin(pdfjs, o.doc);
    if (k.yazili === undefined) k.yazili = await o.metin.yaziliMi();
    if (k.resimli === undefined) { // önceki sürümde eklenen kitaplar: bir kez yeniden bak
      k.resimli = !k.yazili || await o.metin.resimliMi();
      if (k.resimli) k.mod = 'sayfa';
    }
    k.mod ||= k.resimli ? 'sayfa' : 'kitap';
    k.duzen ||= k.resimli ? 'tek' : 'akan';
    k.kirp ??= !k.resimli; k.renk ??= !k.resimli;
    k.son = Date.now(); kaydet(); yaz('acik', k.id);
    await modKur(k.yer);
    if (O !== o) return;
    // İlk açılışta plan sorulur; "Plansız oku" denirse bir daha sorulmaz
    const pb = planBugun(k);
    if (!k.bitti && k.n >= 8 && (k.plan === undefined || pb?.gecti)) return planSor(k, !!pb?.gecti);
    if (!ayar.ipucu) { ayar.ipucu = 1; ayarYaz(); cubuklar(true); bildir('Sayfayı kenarlara dokunarak çevir. Menü için ortaya dokun.'); }
  } catch (e) {
    if (O !== o) return;
    console.error(e); kitapKapat(); bildir(hataMetni(e));
  }
}
async function modKur(yer) {
  const o = O; o.g?.kapat();
  const ort = { yerDegisti, orta: () => cubuklar(), cevrildi: () => { if (!OKU.classList.contains('gizli')) cubuklar(false); } };
  if (o.k.mod === 'kitap') o.g = new KitapModu(o.alan, o.metin, o.doc, { ...ort, secim: secimGoster, notlar: () => o.not.isaret });
  else o.g = new SayfaModu(o.alan, o.doc, { ...ort, kirp: o.k.kirp, tek: o.k.duzen === 'tek' });
  OKU.toggleAttribute('data-ozrenk', o.k.mod === 'sayfa' && !o.k.renk);
  o.modD.replaceChildren(simge(o.k.mod === 'kitap' ? 'sayfa' : 'yazi'), o.k.mod === 'kitap' ? 'Özgün sayfa' : 'Kitap modu');
  await o.g.git(yer);
}
async function modDegis() {
  const o = O;
  if (o.k.mod === 'sayfa' && !o.k.yazili) return bildir('Bu kitapta seçilebilir yazı yok, kitap modu kullanılamıyor.');
  sesDur(); o.k.mod = o.k.mod === 'kitap' ? 'sayfa' : 'kitap'; kaydet(); cubuklar(false);
  await modKur({ s: o.yer?.s || 1 });
}
function kitapKapat() {
  const o = O; if (!o) return; O = null;
  sesDur(); sayac(o, true); o.g?.kapat(); pdfKapat(o.doc); kaydet(); tabakaKapat();
  yaz('acik', ''); OKU.hidden = true; OKU.replaceChildren(); RAF.hidden = false; rafCiz(); kabukUygula();
}
const git = yer => { const o = O; return o.g?.git(yer); };
function yerDegisti(y, bitti) {
  const o = O; if (!o) return; const { k } = o, once = o.yer?.s;
  o.yer = y; k.yer = { s: y.s, i: y.i, o: y.o, oran: y.oran };
  if (once && y.s > once && y.s - once <= 3) { o.ileri = (o.ileri || 0) + y.s - once; }
  o.hareket = Date.now(); hizOlc(o, y.s);
  if (bitti && !k.bitti && k.n > 1) { k.bitti = true; k.oran = 1; bildir('Kitap bitti. Eline sağlık!'); }
  else if (!k.bitti) k.oran = Math.min(.99, (y.s - 1 + (y.oran || 0)) / k.n);
  clearTimeout(o.kz); o.kz = setTimeout(kaydet, 600);
  konumYaz(); planDenetle(k);
}
function konumYaz() {
  const o = O, { k, yer: y } = o, kl = kalan(k), pb = planBugun(k);
  o.konum.textContent = `Sayfa ${y.s} / ${k.n}`; o.kalan.textContent = pb && !pb.gecti ? `Bugün ${pb.metin}` : kl && !k.bitti ? `${sure(kl)} kaldı` : '';
  o.kaydirac.value = y.s;
  o.taban.firstChild.textContent = `${y.s} / ${k.n}`;
  o.taban.lastChild.textContent = `%${Math.round((y.s - 1 + (y.oran || 0)) / k.n * 100)}`;
  const v = ayracBurada(); o.kurdele.classList.toggle('var', !!v); o.ayracD.classList.toggle('acik', !!v);
  o.ayracD.setAttribute('aria-label', v ? 'Ayracı kaldır' : 'Ayraç koy');
}
function cubuklar(ac = OKU.classList.contains('gizli')) { OKU.classList.toggle('gizli', !ac); kabukUygula(); }

// Süre ölçümü: ekrana bakılmıyorsa (2,5 dk hareketsizlik) saymaz
let sonTik = Date.now();
function sayac(o = O, bitir) {
  const s = Date.now(), d = Math.min(15, (s - sonTik) / 1000); sonTik = s;
  if (!o?.yer || (document.hidden && !ses.acik) || (s - (o.hareket || 0) > 150000 && !ses.acik)) return;
  const g = gunler[gun()] ||= { sn: 0, s: 0 }; g.sn += d; o.k.sure += d;
  if (o.ileri) { g.s += o.ileri; o.k.okunan += o.ileri; o.ileri = 0; }
  yaz('gunler', gunler); if (!bitir) { kaydet(); planDenetle(o.k); if (o.k.plan) konumYaz(); }
}
setInterval(sayac, 10000);
document.addEventListener('visibilitychange', () => { if (document.hidden) { sayac(); if (O) kaydet(); } else { sonTik = Date.now(); if (O) { O.hareket = sonTik; O.sayfaBas = null; } } });

// ---------- Görünüm ----------
function gorunumUygula() {
  OKU.dataset.tema = ayar.tema; const s = OKU.style;
  s.setProperty('--yazi', YAZILAR[ayar.yazi]); s.setProperty('--boy', ayar.boy + 'px'); s.setProperty('--satir', ayar.satir); s.setProperty('--kenar', ayar.kenar + 'px'); s.setProperty('--hiza', ayar.hiza);
}
function kabukUygula() { // sistem çubukları, ekran ışığı, ses tuşları
  if (!A) return;
  const okuyor = !!O, gizli = okuyor && OKU.classList.contains('gizli'), koyu = 'koyu' in document.documentElement.dataset;
  A.kabuk(JSON.stringify({ okuyor, tamEkran: gizli, ustKoyuSimge: okuyor && !koyu, altKoyuSimge: !koyu, isik: okuyor ? ayar.isik : 0, sesTusu: okuyor && ayar.sesTusu && !ses.acik }));
}
const koyuYap = k => { document.documentElement.toggleAttribute('data-koyu', !!k); kabukUygula(); };
dinle('koyu', koyuYap);
const mq = matchMedia('(prefers-color-scheme:dark)'); if (!A) mq.addEventListener('change', () => koyuYap(mq.matches));
function gorunumAc() {
  const o = O, kitapM = o.k.mod === 'kitap'; let bekle;
  const uygula = () => { gorunumUygula(); ayarYaz(); clearTimeout(bekle); bekle = setTimeout(() => o.g.yenidenDiz(), 60); };
  const secenek = (ad, S, etiket, stil) => {
    const D = Object.entries(S).map(([v, m]) => h('button', { 'aria-pressed': String(String(ayar[ad]) === v), style: stil?.(v), onclick: e => { ayar[ad] = v; for (const b of D) b.setAttribute('aria-pressed', String(b === e.currentTarget)); uygula(); } }, m));
    return h('div', { class: 'ayar' }, h('div', {}, etiket), h('div', { class: 'secenek' }, D));
  };
  const surgu = (ad, etiket, a, b, adim, yazdir, f = uygula) => {
    const e = h('em', {}, yazdir(ayar[ad]));
    return h('div', { class: 'ayar' }, h('label', {}, etiket, e), h('input', { type: 'range', min: a, max: b, step: adim, value: ayar[ad], 'aria-label': etiket, oninput: v => { ayar[ad] = +v.target.value; e.textContent = yazdir(ayar[ad]); f(); } }));
  };
  const acma = (ad, etiket, f) => h('label', { class: 'acma' }, h('span', {}, etiket), h('input', { type: 'checkbox', checked: ayar[ad], onchange: e => { ayar[ad] = e.target.checked; ayarYaz(); f?.(); } }));
  const kitapAcma = (ad, etiket) => h('label', { class: 'acma' }, h('span', {}, etiket), h('input', { type: 'checkbox', checked: o.k[ad], onchange: e => { o.k[ad] = e.target.checked; kaydet(); modKur({ s: o.yer.s }); } }));
  cubuklar(false);
  tabaka('Görünüm', h('div', {},
    secenek('tema', Object.fromEntries(Object.entries(TEMALAR).map(([a, t]) => [a, t[0]])), 'Sayfa rengi', v => `background:${TEMALAR[v][1]};color:${TEMALAR[v][2]};font-size:14px`),
    kitapM && surgu('boy', 'Yazı boyu', 14, 36, 1, v => v),
    kitapM && secenek('yazi', { Lora: 'Lora', Bitter: 'Bitter', 'Source Sans': 'Düz' }, 'Yazı tipi', v => `font-family:${YAZILAR[v]}`),
    kitapM && surgu('satir', 'Satır aralığı', 1.2, 2.1, .05, v => v.toFixed(2).replace('.', ',')),
    kitapM && surgu('kenar', 'Kenar boşluğu', 10, 56, 2, v => v),
    kitapM && secenek('hiza', { justify: 'İki yana yasla', start: 'Sola yasla' }, 'Hizalama'),
    A && surgu('isik', 'Ekran ışığı', 0, 100, 1, v => v ? '%' + v : 'Telefon ayarı', () => { ayarYaz(); kabukUygula(); }),
    A && acma('sesTusu', 'Ses tuşlarıyla sayfa çevir', kabukUygula),
    !kitapM && h('div', { class: 'ayar' }, h('div', {}, 'Sayfa geçişi'), h('div', { class: 'secenek' }, [['tek', 'Sayfa sayfa'], ['akan', 'Aşağı kaydır']].map(([v, m]) => h('button', { 'aria-pressed': String(o.k.duzen === v), onclick: e => {
      o.k.duzen = v; kaydet(); for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); modKur({ s: o.yer.s });
    } }, m)))),
    !kitapM && kitapAcma('renk', 'Sayfa rengini uygula'),
    !kitapM && kitapAcma('kirp', 'Kenar boşluklarını kırp'),
    !kitapM && h('p', { class: 'acikla' }, 'Yazı boyu ve yazı tipi kitap modunda değişir. Bu modda iki parmakla yakınlaştırabilirsin.')));
}

// ---------- İçindekiler, ayraçlar, notlar ----------
const notYaz = () => yaz('not-' + O.k.id, O.not);
const ayracBurada = () => { const y = O.yer; return y && O.not.ayrac.find(a => a.s === y.s && a.i === y.i && Math.abs(a.o - y.o) < 400 && Math.abs((a.oran || 0) - (y.oran || 0)) < .35); };
function ayracKoy() {
  const v = ayracBurada();
  if (v) O.not.ayrac = O.not.ayrac.filter(a => a !== v); else O.not.ayrac.push({ ...O.yer, t: Date.now() });
  notYaz(); konumYaz(); bildir(v ? 'Ayraç kaldırıldı.' : 'Ayraç kondu.');
}
async function listeAc(no) {
  const o = O; cubuklar(false);
  const S = ['İçindekiler', 'Ayraçlar', 'Notlar'].map((a, i) => h('button', { role: 'tab', 'aria-selected': String(i === no), onclick: () => listeAc(i) }, a));
  const g = tabaka(o.k.ad, '', { sekme: h('div', { class: 'sekme', role: 'tablist' }, S) });
  const gt = y => { o.donus = { ...o.yer, t: Date.now() }; tabakaKapat(); git(y); };
  if (no === 0) {
    g.replaceChildren(h('p', { class: 'acikla' }, 'Yükleniyor…'));
    o.icindekiler ||= await icindekiler(o.doc).catch(() => []);
    if (!g.isConnected) return;
    if (!o.icindekiler.length) return g.replaceChildren(h('p', { class: 'acikla' }, 'Bu PDF’in içinde bölüm listesi yok. Alttaki kaydıraçla ya da aramayla ilerleyebilirsin.'));
    const bur = o.icindekiler.findLast(x => x.s <= o.yer.s);
    g.replaceChildren(...o.icindekiler.map(x => h('button', { class: 'sira' + (x === bur ? ' burada' : ''), onclick: () => gt({ s: x.s }) }, h('span', { style: `padding-left:${x.d * 16}px` }, x.ad), h('em', {}, x.s))));
    g.querySelector('.burada')?.scrollIntoView({ block: 'center' });
  } else if (no === 1) {
    const L = [...o.not.ayrac].sort((a, b) => a.s - b.s || a.i - b.i);
    g.replaceChildren(...L.length ? L.map(a => h('div', { class: 'notsatir' }, h('button', { onclick: () => gt(a) }, h('span', {}, a.alinti || `Sayfa ${a.s}`), h('small', {}, `Sayfa ${a.s}`)), dugme('cop', 'Ayracı sil', () => { o.not.ayrac = o.not.ayrac.filter(x => x !== a); notYaz(); konumYaz(); listeAc(1); }))) : [h('p', { class: 'acikla' }, 'Ayraç koymak için okurken ekranın ortasına, sonra sağ üstteki ayraca dokun.')]);
  } else {
    const L = notSirala(o.not.isaret);
    if (!L.length) return g.replaceChildren(h('p', { class: 'acikla' }, 'Kitap modunda bir cümleye basılı tut, renk seç ya da not yaz. Hepsi burada toplanır.'));
    g.replaceChildren(...L.map(n => h('div', { class: 'notsatir' }, h('button', { onclick: () => gt({ s: n.s, i: n.i, o: n.a }) }, h('q', { style: `--c:${RENK[n.renk]}` }, n.t), n.not && h('p', {}, n.not), h('small', {}, `Sayfa ${n.s}`)), dugme('cop', 'Notu sil', () => { notSil(n.id); listeAc(2); }))),
      h('button', { class: 'bosd', onclick: () => paylasAc(o.k) }, 'Notları paylaş ya da kaydet'));
  }
}
async function icindekiler(doc) {
  const L = [], ag = await doc.getOutline() || [];
  const gez = async (D, d) => {
    for (const x of D) {
      if (L.length > 600) return;
      try {
        const h1 = typeof x.dest === 'string' ? await doc.getDestination(x.dest) : x.dest;
        if (h1) { const s = Number.isInteger(h1[0]) ? h1[0] + 1 : await doc.getPageIndex(h1[0]) + 1; L.push({ ad: x.title.trim() || `Sayfa ${s}`, s, d }); }
      } catch { /* kırık bağlantı */ }
      if (x.items?.length && d < 3) await gez(x.items, d + 1);
    }
  };
  await gez(ag, 0); return L;
}
const paylas = t => { if (A) A.paylas(t); else navigator.clipboard?.writeText(t).then(() => bildir('Kopyalandı.'), () => bildir('Kopyalanamadı.')); };

// ---------- Yazı seçme ----------
function secimGoster(v) {
  const o = O; if (!o) return; o.secimbar?.remove(); o.secimbar = null;
  if (!v) return;
  if (v.var) {
    const n = o.not.isaret.find(x => x.id === v.var); if (n) notDuzenle(n); return;
  }
  const P = v.yeni, metin = P.map(p => p.t).join('\n');
  const bitir = () => { getSelection().removeAllRanges(); };
  const isle = (renk, not) => {
    const Y = P.map((p, i) => ({ id: Date.now().toString(36) + i, ...p, renk, not: i ? '' : not || '', z: Date.now() }));
    // üst üste binen eski işaretlerin yerini yenisi alır
    o.not.isaret = o.not.isaret.filter(n => !Y.some(y => y.s === n.s && y.i === n.i && y.a < n.b && y.b > n.a)).concat(Y);
    notYaz(); bitir(); o.g.notlariYenile(); return Y[0];
  };
  const tut = f => e => { e.preventDefault(); f(); };
  const bar = o.secimbar = h('div', { class: 'secimbar' }, [1, 2, 3, 4].map(r => h('button', { class: 'renk', style: `--c:${RENK[r]}`, 'aria-label': ['', 'Sarı', 'Yeşil', 'Mavi', 'Pembe'][r] + ' ile işaretle', onpointerdown: tut(() => isle(r)) })),
    ...[['not', 'Not ekle', () => notDuzenle(isle(1))], ['sozluk', 'Sözlükte ara', () => { const k = metin.trim().split(/\s+/).slice(0, 3).join(' ').replace(/[.,;:!?"”“()]/g, ''); bitir(); if (A) A.sozluk(k); else open('https://sozluk.gov.tr/?ara=' + encodeURIComponent(k)); }], ['paylas', 'Paylaş', () => { bitir(); paylas(`“${metin}”\n${o.k.ad}, s. ${P[0].s}`); }]].map(([s, e, f]) => { const b = dugme(s, e); b.addEventListener('pointerdown', tut(f)); return b; }));
  OKU.append(bar);
}
function notSil(id) { O.not.isaret = O.not.isaret.filter(n => n.id !== id); notYaz(); O.g.notlariYenile(); }
function notDuzenle(n) {
  const a = h('textarea', { class: 'kutu', rows: 4, placeholder: 'Notun', 'aria-label': 'Not', value: n.not || '' });
  tabaka('Not', h('div', { class: 'notsatir', style: 'display:block;border:0' }, h('q', { style: `--c:${RENK[n.renk]}` }, n.t), a,
    h('button', { class: 'dolu', onclick: () => { n.not = a.value.trim(); notYaz(); O.g.notlariYenile(); tabakaKapat(); } }, 'Notu kaydet'),
    h('button', { class: 'bosd sil', onclick: () => { notSil(n.id); tabakaKapat(); } }, 'İşareti sil')));
}

// ---------- Kitapta arama ----------
function araAc() {
  const o = O; let no = 0; cubuklar(false);
  const son = h('div', {}), durum = h('p', { class: 'acikla' }, o.k.yazili ? 'En az iki harf yaz.' : 'Bu kitap taranmış resimlerden oluşuyor, içinde arama yapılamıyor.');
  const g = h('input', { class: 'kutu', type: 'search', placeholder: 'Kelime ya da cümle', 'aria-label': 'Kitapta ara', value: o.aranan || '', disabled: !o.k.yazili, oninput: () => { clearTimeout(o.az); o.az = setTimeout(bak, 350); } });
  const bak = async () => {
    const q = sade(g.value.trim()), b = ++no; o.aranan = g.value; son.replaceChildren(); let say = 0;
    if (q.length < 2) { durum.textContent = 'En az iki harf yaz.'; return; }
    for (let p = 1; p <= o.k.n && say < 300; p++) {
      if (b !== no || O !== o || !g.isConnected) return;
      if (p % 5 === 1) durum.textContent = `Aranıyor, sayfa ${p} / ${o.k.n}`;
      for (const x of await o.metin.paragraflar(p)) {
        if (!x.t) continue; const s = sade(x.t); let i = -1;
        while ((i = s.indexOf(q, i + 1)) >= 0 && say < 300) {
          if (b !== no) return; say++; const a = Math.max(0, i - 40), yeri = i;
          son.append(h('button', { class: 'sira', onclick: () => { o.donus = { ...o.yer, t: Date.now() }; tabakaKapat(); git({ s: x.s, i: x.i, o: yeri }).then?.(() => vurgula(x, yeri, q.length)); } },
            h('span', {}, (a ? '…' : '') + x.t.slice(a, i), h('mark', { class: 'r1' }, x.t.slice(i, i + q.length)), x.t.slice(i + q.length, i + q.length + 60)), h('em', {}, x.s)));
        }
      }
    }
    if (b === no) durum.textContent = say ? `${say}${say >= 300 ? '+' : ''} sonuç` : 'Bulunamadı.';
  };
  tabaka('Kitapta ara', h('div', {}, g, durum, son)); g.focus(); if (o.aranan) bak();
}
function vurgula(x, a, u) { // bulunan yeri kısa süre işaretler, kaydetmez
  const o = O; if (!o || o.k.mod !== 'kitap') return;
  const n = { id: 'gecici', s: x.s, i: x.i, a, b: a + u, renk: 1, t: '' }; const asil = o.g.notlar;
  o.g.notlar = () => [n, ...o.not.isaret.filter(m => !(m.s === n.s && m.i === n.i && m.a < n.b && m.b > n.a))];
  o.g.notlariYenile(); setTimeout(() => { if (O === o) { o.g.notlar = asil; o.g.notlariYenile(); } }, 2500);
}

// ---------- Sesli okuma ----------
const ses = { acik: false };
async function sesBaslat() {
  const o = O;
  if (!o.k.yazili) return bildir('Bu kitap taranmış resimlerden oluşuyor, sesli okunamıyor.');
  if (o.k.mod !== 'kitap') await modDegis();
  cubuklar(false); ses.acik = true; ses.no = (ses.no || 0) + 1; ses.oge = null;
  const hiz = h('button', { 'aria-label': 'Okuma hızı', onclick: () => { const H = [.8, 1, 1.2, 1.5, 1.8]; ayar.hiz = H[(H.indexOf(ayar.hiz) + 1) % H.length] || 1; ayarYaz(); hiz.textContent = ayar.hiz.toString().replace('.', ',') + 'x'; if (ses.acik && !ses.bekle) { ses.no++; soyle(); } } }, ayar.hiz.toString().replace('.', ',') + 'x');
  const d = dugme('dur', 'Duraklat', () => {
    if (ses.bekle) { ses.bekle = false; d.replaceChildren(simge('dur')); d.setAttribute('aria-label', 'Duraklat'); ses.no++; soyle(); }
    else { ses.bekle = true; ses.no++; A ? A.sus() : speechSynthesis.cancel(); d.replaceChildren(simge('oynat')); d.setAttribute('aria-label', 'Sürdür'); }
  });
  o.sesbar?.remove(); ses.bekle = false;
  o.sesbar = h('div', { class: 'sesbar' }, d, hiz, h('span', {}, 'Sesli okunuyor'), dugme('kapat', 'Sesli okumayı kapat', sesDur)); OKU.append(o.sesbar); kabukUygula();
  const b = o.g.sesOgesi(); if (!b) return sesDur(); ses.oge = b.e; ses.o = b.o; soyle();
}
function soyle() {
  const o = O; if (!o || !ses.oge) return;
  const t = ses.oge._t.slice(ses.o), no = ses.no; ses.bas = ses.o;
  o.g.sesGoster(ses.oge, ses.o);
  if (A) A.konus(t, ayar.hiz, String(no));
  else { const u = new SpeechSynthesisUtterance(t); u.lang = 'tr-TR'; u.rate = ayar.hiz; u.onboundary = e => sesOlay({ no, konum: e.charIndex }); u.onend = () => sesOlay({ no, bitti: 1 }); speechSynthesis.cancel(); speechSynthesis.speak(u); }
}
async function sesOlay(v) {
  if (!ses.acik || +v.no !== ses.no || !O) return;
  if (v.hata) { bildir(v.hata); return sesDur(); }
  O.hareket = Date.now();
  if (v.konum != null) { ses.o = ses.bas + v.konum; O.g.sesGoster(ses.oge, ses.o); return; }
  if (v.bitti) {
    let s = O.g.sesOgesi(ses.oge);
    if (!s && await O?.g.sesDevam()) s = O?.g.sesOgesi(ses.oge);
    if (!s || !ses.acik) return sesDur();
    ses.oge = s.e; ses.o = 0; ses.no++; soyle();
  }
}
dinle('ses', sesOlay);
function sesDur() {
  if (!ses.acik) return; ses.acik = false; ses.no++;
  A ? A.sus() : speechSynthesis.cancel(); O?.sesbar?.remove(); O?.g?.sesGoster?.(null); kabukUygula();
}

// ---------- Tuşlar ve geri ----------
dinle('tus', y => { if (O?.g && ORTU.hidden) O.g.cevir(y); });
document.addEventListener('keydown', e => {
  if (!O?.g || !ORTU.hidden || /INPUT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range') return;
  if (['ArrowRight', 'PageDown', ' '].includes(e.key)) O.g.cevir(1); else if (['ArrowLeft', 'PageUp'].includes(e.key)) O.g.cevir(-1); else if (e.key === 'Escape') kitapKapat();
});
window.KabukGeri = () => { // Android geri tuşu: true dönerse uygulama kapanmaz
  if (!ORTU.hidden) { tabakaKapat(); return true; }
  if (O) { if (O.donus && Date.now() - O.donus.t < 45000 && O.donus.s !== O.yer.s) { const d = O.donus; O.donus = null; git(d); bildir('Atladığın yere geri döndün.'); } else kitapKapat(); return true; }
  return false;
};

// Durum çubuğu ve kamera çentiği payları (Android bildirir)
dinle('pay', v => { if (![v.ust, v.alt, v.centik].every(Number.isFinite)) return; const s = document.documentElement.style; s.setProperty('--ust-pay', v.ust + 'px'); s.setProperty('--alt-pay', v.alt + 'px'); s.setProperty('--centik', v.centik + 'px'); });
// Uygulama arka planda kapatıldıysa ya da tema değiştiyse açık kitaba dön
dinle('surdur', () => { const k = kitaplar.find(x => x.id === oku('acik', '')); if (k && !O) kitapAc(k); });

// Ana ekrandaki widget'a dokunuldu
dinle('devam', () => { const k = kitaplar.filter(x => x.son && !x.bitti).sort((a, b) => b.son - a.son)[0]; tabakaKapat(); if (k && O?.k !== k) kitapAc(k); });

koyuYap(A ? A.koyu() : mq.matches); rafCiz();
if (A) A.hazir();
document.documentElement.dataset.hazir = '1';
