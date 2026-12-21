// Depolama ve Android köprüsü. Uygulamada dosyalar telefonun kendi klasöründe,
// tarayıcıda (deneme için) localStorage + IndexedDB içinde durur.
export const A = window.AndroidKabuk || null;

const dinleyenler = {};
export const dinle = (ad, f) => { (dinleyenler[ad] ||= []).push(f); };
export const yay = (ad, v) => { for (const f of dinleyenler[ad] || []) f(v); };
// Android tarafı buraya seslenir
window.Kabuk = (ad, v) => yay(ad, v);

export function oku(k, varsayilan) {
  try {
    const s = A ? A.oku(k) : localStorage.getItem('ayrac:' + k);
    return s ? JSON.parse(s) : varsayilan;
  } catch (e) { console.warn('okunamadı', k, e); return varsayilan; }
}
export function yaz(k, v) {
  const s = JSON.stringify(v);
  try {
    if (A) { if (!A.yaz(k, s)) throw new Error('yazılamadı'); } else localStorage.setItem('ayrac:' + k, s);
    return true;
  } catch (e) { yay('kayit-hatasi', k); return false; }
}
export function silAnahtar(k) { A ? A.sil(k) : localStorage.removeItem('ayrac:' + k); }

let _db;
const db = () => _db ||= new Promise((ok, no) => {
  const r = indexedDB.open('ayrac', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('pdf');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const islem = async (tur, f) => {
  const d = await db();
  return new Promise((ok, no) => {
    const q = f(d.transaction('pdf', tur).objectStore('pdf'));
    q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error);
  });
};

export function dosyaSec() {
  if (A) return A.dosyaSec();
  const i = document.createElement('input');
  i.type = 'file'; i.accept = 'application/pdf,.pdf'; i.multiple = true;
  i.onchange = () => webEkle(i.files);
  i.click();
}
export async function webEkle(files) {
  for (const f of files) {
    const b = await f.arrayBuffer();
    const oz = new Uint8Array(await crypto.subtle.digest('SHA-1', b));
    const id = [...oz].map(x => x.toString(16).padStart(2, '0')).join('');
    await islem('readwrite', s => s.put(new Blob([b]), id));
    yay('kitap-geldi', { id, ad: f.name, boyut: b.byteLength });
  }
}
export async function dosyaSil(id) {
  if (A) A.kitapSil(id); else await islem('readwrite', s => s.delete(id));
}

// PDF.js'e verilecek kaynak: uygulamada parça parça okunur, böylece
// yüzlerce MB'lık taranmış kitaplar belleği doldurmaz.
export async function kaynak(pdfjs, id) {
  if (!A) {
    const b = await islem('readonly', s => s.get(id));
    if (!b) throw new Error('dosya-yok');
    return { data: new Uint8Array(await b.arrayBuffer()) };
  }
  const n = Number(A.boyut(id));
  if (!(n > 0)) throw new Error('dosya-yok');
  const al = async (a, b) => {
    const r = await fetch(`/kitap/${id}?a=${a}&b=${b}`);
    if (!r.ok) throw new Error('dosya-yok');
    return new Uint8Array(await r.arrayBuffer());
  };
  const t = new pdfjs.PDFDataRangeTransport(n, await al(0, Math.min(n, 65536)), n <= 65536);
  t.requestDataRange = (a, b) => al(a, Math.min(b, n)).then(p => t.onDataRange(a, p), () => yay('parca-hatasi'));
  return { range: t, rangeChunkSize: 262144, disableAutoFetch: true, disableStream: true };
}
