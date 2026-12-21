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
import java.util.Date
import java.util.Locale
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

        fun gorunum(c: Context): RemoteViews {
            val v = RemoteViews(c.packageName, R.layout.widget_devam)
            val raf = veri(c, "kitaplar") as? JSONArray ?: JSONArray()
            val k = (0 until raf.length()).mapNotNull { raf.optJSONObject(it) }
                .filter { it.optLong("son") > 0 && !it.optBoolean("bitti") }.maxByOrNull { it.optLong("son") }

            val gun = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
            val dk = (((veri(c, "gunler") as? JSONObject)?.optJSONObject(gun)?.optDouble("sn", 0.0) ?: 0.0) / 60).roundToInt()
            val hedef = (veri(c, "ayar") as? JSONObject)?.optInt("hedef", 20) ?: 20
            v.setTextViewText(R.id.bugun, "Bugün $dk / $hedef dk")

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
