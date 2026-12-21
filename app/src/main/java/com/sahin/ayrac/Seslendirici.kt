package com.sahin.ayrac

import android.content.Context
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import org.json.JSONObject
import java.util.Locale

/** Telefonun kendi sesiyle Türkçe okur. */
class Seslendirici(private val c: Context, private val olay: (JSONObject) -> Unit) {
    private var tts: TextToSpeech? = null
    private var hazir = false
    private var bekleyen: Triple<String, Float, String>? = null

    fun konus(metin: String, hiz: Float, no: String) {
        val t = tts
        if (t == null) {
            bekleyen = Triple(metin, hiz, no)
            tts = TextToSpeech(c) { d -> kuruldu(d) }
            return
        }
        if (!hazir) {
            bekleyen = Triple(metin, hiz, no)
            return
        }
        t.setSpeechRate(hiz)
        // Motorun tek seferde alabildiği uzunluk sınırlı; uzun paragrafı parçala
        val parcalar = mutableListOf<Pair<Int, String>>()
        var a = 0
        while (a < metin.length) {
            var b = minOf(metin.length, a + 3000)
            if (b < metin.length) metin.lastIndexOf(' ', b).let { if (it > a) b = it + 1 }
            parcalar += a to metin.substring(a, b)
            a = b
        }
        if (parcalar.isEmpty()) return olay(JSONObject().put("no", no).put("bitti", 1))
        parcalar.forEachIndexed { i, (yer, s) ->
            val kimlik = "$no:$yer:${if (i == parcalar.lastIndex) 1 else 0}"
            t.speak(s, if (i == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD, Bundle(), kimlik)
        }
    }

    private fun kuruldu(durum: Int) {
        val t = tts ?: return
        val b = bekleyen
        val dil = if (durum == TextToSpeech.SUCCESS) t.setLanguage(Locale.forLanguageTag("tr-TR")) else TextToSpeech.LANG_NOT_SUPPORTED
        if (dil < 0) {
            t.shutdown()
            tts = null
            bekleyen = null
            if (b != null) olay(JSONObject().put("no", b.third).put("hata", "Telefonda Türkçe ses yok. Ayarlar’da “Metin okuma” bölümünden Türkçe sesi indir."))
            return
        }
        t.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(id: String) {}
            override fun onDone(id: String) {
                val (no, _, son) = id.split(":")
                if (son == "1") olay(JSONObject().put("no", no).put("bitti", 1))
            }

            @Deprecated("Deprecated in Java")
            override fun onError(id: String) {
                olay(JSONObject().put("no", id.substringBefore(":")).put("hata", "Sesli okuma durdu. Tekrar dene."))
            }

            override fun onRangeStart(id: String, a: Int, b: Int, f: Int) {
                val (no, yer) = id.split(":")
                olay(JSONObject().put("no", no).put("konum", yer.toInt() + a))
            }
        })
        hazir = true
        bekleyen = null
        if (b != null) konus(b.first, b.second, b.third)
    }

    fun sus() {
        bekleyen = null
        tts?.stop()
    }

    fun kapat() {
        tts?.shutdown()
        tts = null
        hazir = false
    }
}
