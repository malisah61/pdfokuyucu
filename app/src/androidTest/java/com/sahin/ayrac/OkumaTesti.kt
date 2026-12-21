package com.sahin.ayrac

import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.SystemClock
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** Gerçek Android üzerinde: PDF ekle, kitap modunda aç, sayfa çevir, kapatıp kaldığı yerden aç. */
@RunWith(AndroidJUnit4::class)
class OkumaTesti {
    private val arac = InstrumentationRegistry.getInstrumentation()

    private fun ActivityScenario<MainActivity>.js(kod: String): String {
        val k = CountDownLatch(1)
        var s = ""
        onActivity { a -> a.web.evaluateJavascript(kod) { s = it ?: ""; k.countDown() } }
        k.await(10, TimeUnit.SECONDS)
        return s
    }

    private fun ActivityScenario<MainActivity>.bekle(ad: String, kod: String, sn: Int = 60) {
        val son = SystemClock.uptimeMillis() + sn * 1000
        while (SystemClock.uptimeMillis() < son) {
            if (js("!!($kod)") == "true") return
            SystemClock.sleep(300)
        }
        resim("hata-$ad")
        olc(this, "hata")
        onActivity { a -> android.util.Log.i("AyracOlcu", "web ${a.web.width}x${a.web.height} ust ${(a.web.parent as android.view.View).height} odak ${a.hasWindowFocus()} gorunur ${a.web.isShown}") }
        android.util.Log.i("AyracOlcu", js("JSON.stringify({gizli:document.hidden,oku:document.getElementById('oku').outerHTML.slice(0,900),olcu:[document.body.clientWidth,document.body.clientHeight]})"))
        throw AssertionError("$ad beklenirken süre doldu. Ekran: " + js("document.body.innerText.slice(0,400)"))
    }

    private fun resim(ad: String) {
        SystemClock.sleep(900)
        val b = arac.uiAutomation.takeScreenshot() ?: return
        File(arac.targetContext.getExternalFilesDir(null), "$ad.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 90, it) }
    }

    /** Yerleşim ölçülerini günlüğe yazar (çentik, çubuk payı, taşma denetimi). */
    private fun olc(s: ActivityScenario<MainActivity>, ad: String) {
        val r = s.js(
            "(()=>{const k=q=>{const e=document.querySelector(q);if(!e)return null;const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(Math.round)};" +
                "return JSON.stringify({ekran:[innerWidth,innerHeight],pay:document.documentElement.getAttribute('style'),pencere:k('.pencere'),taban:k('.taban'),baslik:k('.kapaklik h1'),ekle:k('.ekle'),yazi:getComputedStyle(document.body).fontFamily,surum:navigator.userAgent.match(/Chrome.[0-9]+/)[0]})})()"
        )
        android.util.Log.i("AyracOlcu", "$ad $r")
    }

    @Test
    fun kitapEkleOkuSurdur() {
        val d = File(arac.targetContext.cacheDir, "deneme.pdf")
        arac.context.assets.open("roman.pdf").use { g -> d.outputStream().use { g.copyTo(it) } }
        val i = Intent(arac.targetContext, MainActivity::class.java).setAction(Intent.ACTION_VIEW).setData(Uri.fromFile(d))
        ActivityScenario.launch<MainActivity>(i).use { s ->
            s.bekle("yazi", "document.querySelectorAll('.akis p').length > 3")
            // İlk açılışta plan sorulur: 7 gün, sayfa hedefi
            s.bekle("plan-sorusu", "document.querySelector('.plan')", 20)
            s.js("[...document.querySelectorAll('.plan .secenek button')].find(b => b.textContent === '7').click(); document.querySelector('.plan .dolu').click()")
            s.bekle("plan-kaydi", "JSON.parse(AndroidKabuk.oku('kitaplar'))[0].plan.bugun.hedef === 4 && document.getElementById('ortu').hidden", 10)
            resim("1-acilis")
            olc(s, "acilis")
            repeat(6) { s.js("window.Kabuk('tus',1)"); SystemClock.sleep(500) }
            s.bekle("ilerleme", "parseInt(document.querySelector('.taban').textContent) >= 3")
            resim("2-okuma")
            olc(s, "okuma")
            assertEquals("false", s.js("JSON.parse(AndroidKabuk.oku('kitaplar'))[0].bitti === true"))
            val yer = s.js("document.querySelector('.taban').textContent")
            val boy = s.js("innerHeight")
            // Kitap açıkken gece moduna geçiş: yer ve tam ekran korunmalı
            arac.uiAutomation.executeShellCommand("cmd uimode night yes").close()
            s.bekle("gece", "'koyu' in document.documentElement.dataset", 20)
            SystemClock.sleep(800)
            assertEquals(boy, s.js("innerHeight"))
            assertEquals(yer, s.js("document.querySelector('.taban').textContent"))
            olc(s, "gece")
            arac.uiAutomation.executeShellCommand("cmd uimode night no").close()
            s.bekle("gunduz", "!('koyu' in document.documentElement.dataset)", 20)
            s.recreate()
            s.bekle("surdurme", "document.querySelector('.taban') && document.querySelector('.taban').textContent === $yer")
            s.js("document.querySelector('.cubuk.alt .araclar button:last-child').click()")
            s.bekle("ozgun", "document.querySelector('.sayfa canvas')")
            resim("3-ozgun")
            assertEquals("true", s.js("window.KabukGeri()"))
            s.bekle("raf", "document.querySelector('.devam .ad')")
            assertTrue(s.js("document.querySelector('.devam .ad').textContent").contains("Mektup"))
            resim("4-raf")
            olc(s, "raf")

            // Paylaşılan PDF, başka uygulamanın okuyacağı adresten bire bir aynı gelmeli
            val id = s.js("JSON.parse(AndroidKabuk.oku('kitaplar'))[0].id").trim('"')
            val c = arac.targetContext
            val u = PdfSaglayici.adres("kitap", id, "Mektup.pdf")
            assertTrue(c.contentResolver.openInputStream(u)!!.use { it.readBytes() }.contentEquals(d.readBytes()))
            c.contentResolver.query(u, null, null, null, null)!!.use { assertTrue(it.moveToFirst()); assertEquals("Mektup.pdf", it.getString(0)) }
            s.onActivity { a -> assertEquals("application/pdf", a.paylasNiyeti("kitap", id, "Mektup.pdf").type) }

            // Notlardan PDF: geçerli ve birden çok sayfalı
            val n = org.json.JSONArray()
            repeat(40) { n.put(org.json.JSONObject().put("t", "Sabah vapuru iskeleye yanaştığında deniz hâlâ uykuluydu. ".repeat(4)).put("not", "Şu ığüöç").put("s", it + 1).put("renk", "#ffcd3c")) }
            val np = File(c.cacheDir, "not/$id.pdf")
            NotPdf.yaz(org.json.JSONObject().put("ad", "Üç Yıl Önceki Mektup").put("yazar", "Deneme").put("notlar", n), np)
            android.graphics.pdf.PdfRenderer(android.os.ParcelFileDescriptor.open(np, android.os.ParcelFileDescriptor.MODE_READ_ONLY)).use { assertTrue(it.pageCount > 2) }

            // Widget gerçek kitap verisiyle çizilebilmeli
            s.onActivity { a ->
                val w = DevamWidget.gorunum(a).apply(a, android.widget.FrameLayout(a))
                assertTrue(w.findViewById<android.widget.TextView>(R.id.ad).text.contains("Mektup"))
                assertTrue(w.findViewById<android.widget.TextView>(R.id.yer).text.toString().endsWith("/ 24"))
                val bugun = w.findViewById<android.widget.TextView>(R.id.bugun).text.toString()
                assertTrue(bugun, bugun.contains("/ 4 sayfa") || bugun == "Bugünkü hedef tamam")
                assertTrue(w.findViewById<android.widget.ImageView>(R.id.kapak).drawable is android.graphics.drawable.BitmapDrawable)
            }
            // Widget'a dokununca kitap açılmalı
            c.startActivity(Intent(c, MainActivity::class.java).setAction(DevamWidget.DEVAM).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            s.bekle("widgettan-acma", "!document.getElementById('oku').hidden && document.querySelector('.sayfa canvas, .akis p')")
        }
    }
}
