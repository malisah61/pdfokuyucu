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
            resim("1-acilis")
            olc(s, "acilis")
            repeat(6) { s.js("window.Kabuk('tus',1)"); SystemClock.sleep(500) }
            s.bekle("ilerleme", "parseInt(document.querySelector('.taban').textContent) >= 3")
            resim("2-okuma")
            olc(s, "okuma")
            assertEquals("false", s.js("JSON.parse(AndroidKabuk.oku('kitaplar'))[0].bitti === true"))
            val yer = s.js("document.querySelector('.taban').textContent")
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
        }
    }
}
