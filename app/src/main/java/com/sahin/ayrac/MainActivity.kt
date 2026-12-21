package com.sahin.ayrac

import android.annotation.SuppressLint
import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ComponentName
import android.content.Intent
import android.content.res.Configuration
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.OpenableColumns
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import android.window.OnBackInvokedDispatcher
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.InputStream
import java.io.RandomAccessFile
import java.security.MessageDigest
import java.util.concurrent.Executors
import kotlin.math.max

/** Arayüz assets/www içindedir; bu sınıf dosyaları, sistem çubuklarını, tuşları ve sesi sağlar. */
class MainActivity : Activity() {
    lateinit var web: WebView
        private set
    private lateinit var kok: FrameLayout
    private lateinit var seslendirici: Seslendirici
    private val el = Handler(Looper.getMainLooper())
    private val isci = Executors.newSingleThreadExecutor()
    private val kitapKlasoru by lazy { File(filesDir, "kitap").apply { mkdirs() } }
    private val veriKlasoru by lazy { File(filesDir, "veri").apply { mkdirs() } }

    private var hazir = false
    private val bekleyen = mutableListOf<String>()
    private var surdur = false
    private var kaydedilecek: File? = null
    private var sesTusu = false
    private var okuyor = false
    private var pay = JSONObject()
    private val isikSondur = Runnable { window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(durum: Bundle?) {
        super.onCreate(durum)
        surdur = durum != null
        kaydedilecek = durum?.getString("kaydedilecek")?.let { File(it) }
        seslendirici = Seslendirici(this) { gonder("ses", it) }

        kok = FrameLayout(this)
        web = WebView(this)
        web.setBackgroundColor(getColor(R.color.zemin))
        web.overScrollMode = View.OVER_SCROLL_NEVER
        web.isVerticalScrollBarEnabled = false
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            textZoom = 100
        }
        web.addJavascriptInterface(Kopru(), "AndroidKabuk")
        web.webViewClient = Istemci()
        kok.addView(web, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        setContentView(kok)
        kenardanKenara()
        web.loadUrl("$ADRES/index.html")

        if (Build.VERSION.SDK_INT >= 33) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT) { geri() }
        }
        if (durum == null) niyet(intent)
    }

    override fun onNewIntent(i: Intent) {
        super.onNewIntent(i)
        niyet(i)
    }

    /** Tema değişince ekran yeniden kurulmaz: açık kitap yerinde kalır, renkler değişir. */
    override fun onConfigurationChanged(y: Configuration) {
        super.onConfigurationChanged(y)
        web.setBackgroundColor(getColor(R.color.zemin))
        gonder("koyu", koyuMu())
    }

    private fun koyuMu() = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES

    override fun onStop() {
        super.onStop()
        isci.execute { DevamWidget.yenile(applicationContext) }
    }

    override fun onSaveInstanceState(d: Bundle) {
        super.onSaveInstanceState(d)
        d.putString("kaydedilecek", kaydedilecek?.path)
    }

    override fun onDestroy() {
        seslendirici.kapat()
        el.removeCallbacks(isikSondur)
        kok.removeView(web)
        web.destroy()
        super.onDestroy()
    }

    // ---- Kitap alma ----

    @Suppress("DEPRECATION")
    private fun niyet(i: Intent?) {
        when (i?.action) {
            DevamWidget.DEVAM -> gonder("devam", true)
            Intent.ACTION_VIEW -> i.data?.let { al(listOf(it), true) }
            Intent.ACTION_SEND -> (i.getParcelableExtra(Intent.EXTRA_STREAM) as? Uri)?.let { al(listOf(it), true) }
            Intent.ACTION_SEND_MULTIPLE -> i.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)?.let { al(it, false) }
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(istek: Int, sonuc: Int, veri: Intent?) {
        super.onActivityResult(istek, sonuc, veri)
        if (istek == KAYDET) return kaydet(if (sonuc == RESULT_OK) veri?.data else null)
        if (istek != DOSYA_SEC || sonuc != RESULT_OK || veri == null) return
        val c = veri.clipData
        val liste = if (c != null) (0 until c.itemCount).mapNotNull { c.getItemAt(it).uri } else listOfNotNull(veri.data)
        al(liste, false)
    }

    /** PDF'i uygulamanın klasörüne kopyalar; orijinali silinse de kitap rafta kalır. */
    private fun al(liste: List<Uri>, ac: Boolean) {
        for (u in liste) isci.execute {
            val gecici = File(cacheDir, "alinan.pdf")
            try {
                val oz = MessageDigest.getInstance("SHA-1")
                val giris = contentResolver.openInputStream(u) ?: throw IllegalStateException("açılamadı")
                giris.use { g ->
                    gecici.outputStream().use { c ->
                        val t = ByteArray(1 shl 16)
                        while (true) {
                            val n = g.read(t)
                            if (n < 0) break
                            oz.update(t, 0, n)
                            c.write(t, 0, n)
                        }
                    }
                }
                val id = oz.digest().joinToString("") { "%02x".format(it) }
                val hedef = File(kitapKlasoru, "$id.pdf")
                if (!hedef.exists() && !gecici.renameTo(hedef)) {
                    gecici.copyTo(hedef, true)
                }
                gonder("kitap-geldi", JSONObject().put("id", id).put("ad", adi(u)).put("boyut", hedef.length()).put("ac", ac))
            } catch (e: Exception) {
                gonder("mesaj", "Dosya alınamadı. Telefonda yer olduğundan emin olup tekrar dene.")
            } finally {
                gecici.delete()
            }
        }
    }

    // ---- PDF verme ----

    private fun kaydet(u: Uri?) {
        val d = kaydedilecek
        kaydedilecek = null
        if (u == null || d == null) return
        isci.execute {
            try {
                (contentResolver.openOutputStream(u, "w") ?: throw IllegalStateException()).use { c -> d.inputStream().use { it.copyTo(c, 1 shl 16) } }
                gonder("mesaj", "PDF kaydedildi.")
            } catch (_: Exception) {
                gonder("mesaj", "PDF kaydedilemedi. Başka bir klasör seçip tekrar dene.")
            }
        }
    }

    /** ne: "paylas" WhatsApp, Drive, e-posta gibi uygulamaları; "kaydet" klasör seçiciyi açar. */
    @Suppress("DEPRECATION")
    private fun ver(ne: String, tur: String, id: String, ad: String) {
        val d = PdfSaglayici.dosya(this, tur, id)
        if (d == null || !d.exists()) return gonder("mesaj", "Kitabın dosyası bulunamadı.")
        if (ne == "kaydet") {
            kaydedilecek = d
            val i = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/pdf").putExtra(Intent.EXTRA_TITLE, ad)
            try {
                startActivityForResult(i, KAYDET)
            } catch (_: ActivityNotFoundException) {
                gonder("mesaj", "Telefonda klasör seçici bulunamadı.")
            }
            return
        }
        baslat(Intent.createChooser(paylasNiyeti(tur, id, ad), "PDF’i paylaş"))
    }

    fun paylasNiyeti(tur: String, id: String, ad: String): Intent {
        val u = PdfSaglayici.adres(tur, id, ad)
        return Intent(Intent.ACTION_SEND).setType("application/pdf").putExtra(Intent.EXTRA_STREAM, u).putExtra(Intent.EXTRA_SUBJECT, ad.removeSuffix(".pdf"))
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).apply { clipData = ClipData.newRawUri(ad, u) }
    }

    private fun adi(u: Uri): String {
        try {
            contentResolver.query(u, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
                if (it.moveToFirst()) it.getString(0)?.let { a -> return a }
            }
        } catch (_: Exception) {
        }
        return u.lastPathSegment?.substringAfterLast('/') ?: "Kitap"
    }

    // ---- Arayüzle konuşma ----

    private fun gonder(ad: String, veri: Any) {
        val v = if (veri is String) JSONObject.quote(veri) else veri.toString()
        val kod = "window.Kabuk(${JSONObject.quote(ad)},$v)"
        el.post { if (hazir) web.evaluateJavascript(kod, null) else bekleyen.add(kod) }
    }

    private fun geri() {
        web.evaluateJavascript("window.KabukGeri ? window.KabukGeri() : false") { if (it != "true") moveTaskToBack(true) }
    }

    @SuppressLint("GestureBackNavigation")
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() = geri()

    override fun dispatchKeyEvent(e: KeyEvent): Boolean {
        val yon = when (e.keyCode) {
            KeyEvent.KEYCODE_VOLUME_DOWN -> 1
            KeyEvent.KEYCODE_VOLUME_UP -> -1
            else -> 0
        }
        if (yon != 0 && sesTusu) {
            if (e.action == KeyEvent.ACTION_DOWN && e.repeatCount == 0) {
                ekraniAcikTut()
                gonder("tus", yon)
            }
            return true
        }
        return super.dispatchKeyEvent(e)
    }

    override fun dispatchTouchEvent(e: MotionEvent): Boolean {
        if (e.action == MotionEvent.ACTION_DOWN) ekraniAcikTut()
        return super.dispatchTouchEvent(e)
    }

    /** Okurken ekran 6 dakika dokunulmadan açık kalır. */
    private fun ekraniAcikTut() {
        el.removeCallbacks(isikSondur)
        if (!okuyor) return isikSondur.run()
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        el.postDelayed(isikSondur, 6 * 60_000L)
    }

    // ---- Ekran ----

    /** Sayfa hep tam ekran dizilir; çubuklar açılıp kapanınca yazı yerinden oynamaz. */
    @Suppress("DEPRECATION")
    private fun kenardanKenara() {
        if (Build.VERSION.SDK_INT >= 28) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        if (Build.VERSION.SDK_INT >= 29) window.isNavigationBarContrastEnforced = false
        if (Build.VERSION.SDK_INT >= 30) window.setDecorFitsSystemWindows(false)
        else window.decorView.systemUiVisibility = YERLESIM
        kok.setOnApplyWindowInsetsListener { _, w ->
            val y = resources.displayMetrics.density
            var ust: Int; var alt: Int; var sol: Int; var sag: Int; var klavye = 0
            if (Build.VERSION.SDK_INT >= 30) {
                val s = w.getInsetsIgnoringVisibility(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                ust = s.top; alt = s.bottom; sol = s.left; sag = s.right
                klavye = w.getInsets(WindowInsets.Type.ime()).bottom
            } else {
                ust = max(w.stableInsetTop, w.systemWindowInsetTop); alt = w.stableInsetBottom
                sol = w.stableInsetLeft; sag = w.stableInsetRight
                if (w.systemWindowInsetBottom > alt + 100 * y) klavye = w.systemWindowInsetBottom
            }
            val centik = if (Build.VERSION.SDK_INT >= 28) w.displayCutout?.safeInsetTop ?: 0 else 0
            kok.setPadding(sol, 0, sag, klavye)
            if (klavye > 0) alt = 0
            pay = JSONObject().put("ust", (ust / y).toDouble()).put("alt", (alt / y).toDouble()).put("centik", (centik / y).toDouble())
            if (hazir) gonder("pay", pay)
            w
        }
    }

    @Suppress("DEPRECATION")
    private fun kabukUygula(a: JSONObject) {
        okuyor = a.optBoolean("okuyor")
        sesTusu = a.optBoolean("sesTusu")
        val gizli = a.optBoolean("tamEkran")
        val ustKoyu = a.optBoolean("ustKoyuSimge")
        val altKoyu = a.optBoolean("altKoyuSimge")
        if (Build.VERSION.SDK_INT >= 30) window.insetsController?.apply {
            systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            val u = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
            val n = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            setSystemBarsAppearance((if (ustKoyu) u else 0) or (if (altKoyu) n else 0), u or n)
            if (gizli) hide(WindowInsets.Type.systemBars()) else show(WindowInsets.Type.systemBars())
        } else {
            var b = YERLESIM
            if (ustKoyu) b = b or View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
            if (altKoyu) b = b or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
            if (gizli) b = b or View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            window.decorView.systemUiVisibility = b
        }
        val isik = a.optInt("isik")
        window.attributes = window.attributes.apply {
            screenBrightness = if (isik <= 0) WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE else (isik / 100f).coerceIn(.01f, 1f)
        }
        ekraniAcikTut()
    }

    private fun baslat(i: Intent) {
        try {
            startActivity(i)
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, "Bunu açacak bir uygulama bulunamadı.", Toast.LENGTH_LONG).show()
        }
    }

    /** JavaScript'in çağırdığı işlevler. */
    @Suppress("unused")
    inner class Kopru {
        private fun dosya(k: String) = if (ANAHTAR.matches(k)) File(veriKlasoru, "$k.json") else null

        @JavascriptInterface
        fun oku(k: String): String? = try {
            dosya(k)?.takeIf { it.exists() }?.readText()
        } catch (_: Exception) {
            null
        }

        // Önce yan dosyaya yazılır: yazarken telefon kapanırsa eski kayıt bozulmaz
        @JavascriptInterface
        @Synchronized
        fun yaz(k: String, v: String): Boolean = try {
            val d = dosya(k)!!
            val y = File(veriKlasoru, "$k.yeni")
            y.outputStream().use { it.write(v.toByteArray()); it.fd.sync() }
            y.renameTo(d)
        } catch (_: Exception) {
            false
        }

        @JavascriptInterface
        fun sil(k: String) {
            dosya(k)?.delete()
        }

        @JavascriptInterface
        fun kitapSil(id: String) {
            if (KIMLIK.matches(id)) File(kitapKlasoru, "$id.pdf").delete()
        }

        @JavascriptInterface
        fun boyut(id: String): String = (if (KIMLIK.matches(id)) File(kitapKlasoru, "$id.pdf").length() else 0L).toString()

        @JavascriptInterface
        fun dosyaSec() = runOnUiThread {
            val i = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/pdf")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
            try {
                @Suppress("DEPRECATION")
                startActivityForResult(i, DOSYA_SEC)
            } catch (_: ActivityNotFoundException) {
                gonder("mesaj", "Telefonda dosya seçici bulunamadı. PDF'i dosya yöneticisinden Ayraç ile aç.")
            }
        }

        @JavascriptInterface
        fun kabuk(j: String) = runOnUiThread { kabukUygula(JSONObject(j)) }

        @JavascriptInterface
        fun koyu(): Boolean = koyuMu()

        @JavascriptInterface
        fun paylas(t: String) = runOnUiThread {
            baslat(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, t.take(200_000)), "Paylaş"))
        }

        @JavascriptInterface
        fun pdfVer(ne: String, id: String, ad: String) = runOnUiThread { ver(ne, "kitap", id, ad) }

        @JavascriptInterface
        fun notPdf(ne: String, id: String, ad: String, j: String) {
            if (!KIMLIK.matches(id)) return
            isci.execute {
                try {
                    NotPdf.yaz(JSONObject(j), PdfSaglayici.dosya(this@MainActivity, "not", id)!!)
                    runOnUiThread { ver(ne, "not", id, ad) }
                } catch (_: Exception) {
                    gonder("mesaj", "Not PDF’i hazırlanamadı.")
                }
            }
        }

        /** Desteklenmiyorsa false döner; o zaman kullanıcı widget listesinden ekler. */
        @JavascriptInterface
        fun widgetEkle(): Boolean {
            val m = getSystemService(AppWidgetManager::class.java) ?: return false
            if (!m.isRequestPinAppWidgetSupported) return false
            return m.requestPinAppWidget(ComponentName(this@MainActivity, DevamWidget::class.java), null, null)
        }

        @JavascriptInterface
        fun sozluk(k: String) = runOnUiThread {
            baslat(Intent(Intent.ACTION_VIEW, Uri.parse("https://sozluk.gov.tr/?ara=" + Uri.encode(k))))
        }

        @JavascriptInterface
        fun konus(t: String, hiz: Double, no: String) = runOnUiThread { seslendirici.konus(t, hiz.toFloat(), no) }

        @JavascriptInterface
        fun sus() = runOnUiThread { seslendirici.sus() }

        @JavascriptInterface
        fun hazir() = runOnUiThread {
            hazir = true
            if (pay.length() > 0) gonder("pay", pay) else kok.requestApplyInsets()
            if (surdur && bekleyen.isEmpty()) gonder("surdur", true)
            surdur = false
            bekleyen.forEach { web.evaluateJavascript(it, null) }
            bekleyen.clear()
        }
    }

    /** Bütün istekleri uygulamanın içinden karşılar; dışarıya hiçbir şey gitmez. */
    private inner class Istemci : WebViewClient() {
        override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest) = !r.url.toString().startsWith("$ADRES/")

        override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse {
            val u = r.url
            if (u.scheme != "https" || u.host != "ayrac.local") return yok()
            val yol = (u.path ?: "/").trimStart('/').ifEmpty { "index.html" }
            return try {
                if (yol.startsWith("kitap/")) parca(u, yol.removePrefix("kitap/"))
                else if (".." in yol) yok()
                else yanit(200, "OK", tur(yol), assets.open("www/$yol"))
            } catch (_: Exception) {
                yok()
            }
        }

        private fun parca(u: Uri, id: String): WebResourceResponse {
            if (!KIMLIK.matches(id)) return yok()
            val d = RandomAccessFile(File(kitapKlasoru, "$id.pdf"), "r")
            d.use {
                val a = (u.getQueryParameter("a")?.toLongOrNull() ?: 0).coerceIn(0, it.length())
                val b = (u.getQueryParameter("b")?.toLongOrNull() ?: it.length()).coerceIn(a, it.length())
                val t = ByteArray((b - a).coerceAtMost(64L shl 20).toInt())
                it.seek(a)
                it.readFully(t)
                return yanit(200, "OK", "application/octet-stream", ByteArrayInputStream(t))
            }
        }

        private fun yanit(kod: Int, neden: String, tur: String, g: InputStream) =
            WebResourceResponse(tur, if (tur.startsWith("text/")) "utf-8" else null, kod, neden, mapOf("Cache-Control" to "no-store"), g)

        private fun yok() = yanit(404, "Not Found", "text/plain", ByteArrayInputStream(ByteArray(0)))

        private fun tur(y: String) = when (y.substringAfterLast('.')) {
            "html" -> "text/html"
            "css" -> "text/css"
            "js", "mjs" -> "text/javascript"
            "wasm" -> "application/wasm"
            "woff" -> "font/woff"
            else -> "application/octet-stream"
        }
    }

    @Suppress("DEPRECATION")
    companion object {
        const val ADRES = "https://ayrac.local"
        private const val DOSYA_SEC = 7
        private const val KAYDET = 8
        val KIMLIK = Regex("[0-9a-f]{40}")
        private val ANAHTAR = Regex("[a-z0-9-]{1,64}")
        private const val YERLESIM = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
    }
}
