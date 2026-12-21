# Ayraç

Telefonda PDF kitap okumak için Android uygulaması. Reklamsız, üyeliksiz, internet izni istemez.

**Kurulum:** [Ayrac.apk](https://github.com/malisah61/pdfokuyucu/releases/download/son-surum/Ayrac.apk) dosyasını indirip aç.

## Ne yapar

- **Kitap modu:** PDF’in yazısını ekrana göre yeniden dizer. Tireyle bölünmüş kelimeleri birleştirir, sayfa numaralarını ve üst başlıkları atar, Türkçe heceler.
- **Özgün sayfa:** PDF’i olduğu gibi gösterir, kenar boşluklarını kırpar. Resimlerden oluşan PDF’ler (tarama, çizgi roman, dergi) kendiliğinden burada, sayfa sayfa ve kendi renkleriyle açılır.
- Beş sayfa rengi, üç yazı tipi, yazı boyu, satır aralığı, kenar boşluğu ve ekran ışığı.
- Ayraç, dört renk işaret, not, kitapta arama, TDK sözlüğü.
- PDF’i WhatsApp, Drive ve diğer uygulamalara gönderme, istediğin klasöre kaydetme; notları PDF yapma.
- Ana ekran widget’ı: son kitap, ilerleme ve bugünkü okuma; dokununca kaldığın yer açılır.
- Telefonun Türkçe sesiyle sesli okuma, ses tuşlarıyla sayfa çevirme.
- Kaldığın yer, okuma günlüğü, kalan süre tahmini.
- Okuma planı: kitabı ilk açışta kaç günde bitirmek istediğini ve hedefin sayfa mı dakika mı olacağını sorar, günlük hedefi hesaplar.

## Bilinen sınırlar

- Taranmış (resim) PDF’lerde yazı tanıma yoktur; kitap modu, arama ve sesli okuma çalışmaz.
- Tablo ve formül ağırlıklı kitaplarda özgün sayfa daha doğrudur.

## Yapı

- `app/src/main/assets/www`: arayüz ve okuma motoru (düz HTML/CSS/JS, PDF.js)
- `app/src/main/java`: Android kabuğu (dosyalar, sistem çubukları, ses)
- `app/src/androidTest`: emülatörde açma, okuma ve kaldığı yerden sürdürme testi

`main` dalına her gönderimde APK derlenir, emülatörde denenir ve geçerse yayınlanır.

PDF.js Apache 2.0, yazı tipleri (Lora, Bitter, Source Sans 3) SIL OFL lisanslıdır.
