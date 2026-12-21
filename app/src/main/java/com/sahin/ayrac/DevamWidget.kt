package com.sahin.ayrac

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.util.Base64
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.io.File
import java.text.SimpleDateFormat
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import java.util.Date
import java.util.Locale
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.roundToInt

/** Ana ekranda son okunan kitap: kapak, ilerleme, bugünkü okuma. Dokununca kaldığın yeri açar. */
class DevamWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) = m.updateAppWidget(ids, gorunum(c))

    companion object {
        const val DEVAM = "com.sahin.ayrac.DEVAM"

        fun yenile(c: Context) {
            val m = AppWidgetManager.getInstance(c) ?: return
            val ids = m.getAppWidgetIds(ComponentName(c, DevamWidget::class.java))
            if (ids.isNotEmpty()) m.updateAppWidget(ids, gorunum(c))
        }

        private fun veri(c: Context, k: String): Any? = try {
            JSONTokener(File(c.filesDir, "veri/$k.json").readText()).nextValue()
        } catch (_: Exception) {
            null
        }

        /** Uygulamadaki planBugun ile aynı hesap; yeni günde hedefi uygulama açılmadan yeniler. */
        private fun planYazisi(k: JSONObject, p: JSONObject, gun: String): String? {
            val kalanGun = try {
                ChronoUnit.DAYS.between(LocalDate.parse(gun), LocalDate.parse(p.optString("bit"))).toInt() + 1
            } catch (_: Exception) {
                return null
            }
            if (kalanGun < 1) return "Plan süresi doldu"
            val dakika = p.optString("tur") == "dakika"
            val okunan = k.optDouble("oran", 0.0) * k.optInt("n")
            val b = p.optJSONObject("bugun")
            var hedef: Int
            var yapilan = 0
            if (b != null && b.optString("g") == gun) {
                hedef = b.optInt("hedef")
                val y = if (dakika) (k.optDouble("sure", 0.0) - b.optDouble("basSn", 0.0)) / 60 else okunan - b.optDouble("bas", 0.0)
                yapilan = max(0, floor(y + 1e-6).toInt())
            } else {
                hedef = ceil(max(1.0, ceil(k.optInt("n") - okunan - 1e-6)) / kalanGun).toInt()
                if (dakika) hedef = max(1, ceil(hedef * p.optDouble("sn", 100.0) / 60).toInt())
            }
            return if (yapilan >= hedef) "Bugünkü hedef tamam" else "Bugün $yapilan / $hedef ${if (dakika) "dk" else "sayfa"}"
        }

        fun gorunum(c: Context): RemoteViews {
            val v = RemoteViews(c.packageName, R.layout.widget_devam)
            val raf = veri(c, "kitaplar") as? JSONArray ?: JSONArray()
            val k = (0 until raf.length()).mapNotNull { raf.optJSONObject(it) }
                .filter { it.optLong("son") > 0 && !it.optBoolean("bitti") }.maxByOrNull { it.optLong("son") }

            val gun = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
            val dk = (((veri(c, "gunler") as? JSONObject)?.optJSONObject(gun)?.optDouble("sn", 0.0) ?: 0.0) / 60).roundToInt()
            val hedef = (veri(c, "ayar") as? JSONObject)?.optInt("hedef", 20) ?: 20
            v.setTextViewText(R.id.bugun, "Bugün $dk / $hedef dk")

            k?.optJSONObject("plan")?.let { p -> planYazisi(k, p, gun)?.let { v.setTextViewText(R.id.bugun, it) } }

            if (k == null) {
                v.setTextViewText(R.id.ad, if (raf.length() == 0) "PDF kitabını ekle" else "Yeni bir kitap seç")
                v.setTextViewText(R.id.yer, "Rafı açmak için dokun")
                v.setViewVisibility(R.id.ilerleme, View.GONE)
                v.setImageViewResource(R.id.kapak, R.drawable.ic_on)
            } else {
                val yuzde = max(1, (k.optDouble("oran", 0.0) * 100).roundToInt())
                v.setTextViewText(R.id.ad, k.optString("ad"))
                v.setTextViewText(R.id.yer, "Sayfa ${k.optJSONObject("yer")?.optInt("s", 1) ?: 1} / ${k.optInt("n")}")
                v.setViewVisibility(R.id.ilerleme, View.VISIBLE)
                v.setProgressBar(R.id.ilerleme, 100, yuzde, false)
                val b = (veri(c, "kapak-" + k.optString("id")) as? String)?.substringAfter(',', "")?.takeIf { it.isNotEmpty() }?.let {
                    try {
                        val d = Base64.decode(it, Base64.DEFAULT)
                        BitmapFactory.decodeByteArray(d, 0, d.size)
                    } catch (_: Exception) {
                        null
                    }
                }
                if (b != null) v.setImageViewBitmap(R.id.kapak, b) else v.setImageViewResource(R.id.kapak, R.drawable.ic_on)
            }
            val i = Intent(c, MainActivity::class.java).setAction(if (k == null) Intent.ACTION_MAIN else DEVAM).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            v.setOnClickPendingIntent(R.id.kutu, PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            return v
        }
    }
}
