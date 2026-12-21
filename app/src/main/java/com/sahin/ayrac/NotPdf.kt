package com.sahin.ayrac

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import org.json.JSONObject
import java.io.File

/** İşaretlenen yerleri ve notları A4 bir PDF'e döker. */
object NotPdf {
    private const val GEN = 595
    private const val YUK = 842
    private const val PAY = 56f

    fun yaz(j: JSONObject, hedef: File) {
        val belge = PdfDocument()
        var no = 0
        var sayfa: PdfDocument.Page? = null
        var y = 0f
        fun yeni(): Canvas {
            sayfa?.let { belge.finishPage(it) }
            no++
            val s = belge.startPage(PdfDocument.PageInfo.Builder(GEN, YUK, no).create())
            sayfa = s
            y = PAY
            s.canvas.drawText(no.toString(), GEN / 2f, YUK - 28f, kalem(9f, Color.GRAY).apply { textAlign = Paint.Align.CENTER })
            return s.canvas
        }
        fun blok(t: String, k: TextPaint, sol: Float, renk: Int?, alt: Float) {
            if (t.isEmpty()) return
            val d = StaticLayout.Builder.obtain(t, 0, t.length, k, (GEN - PAY - sol).toInt())
                .setLineSpacing(0f, 1.25f).setAlignment(Layout.Alignment.ALIGN_NORMAL).build()
            // Uzun alıntılar satır satır sonraki sayfaya taşar
            for (i in 0 until d.lineCount) {
                val u = (d.getLineBottom(i) - d.getLineTop(i)).toFloat()
                if (sayfa == null || y + u > YUK - PAY) yeni()
                val c = sayfa!!.canvas
                if (renk != null) c.drawRect(PAY, y, PAY + 4, y + u, Paint().apply { color = renk })
                c.save()
                c.clipRect(0f, y, GEN.toFloat(), y + u)
                c.translate(sol, y - d.getLineTop(i))
                d.draw(c)
                c.restore()
                y += u
            }
            y += alt
        }
        blok(j.optString("ad"), kalem(22f, Color.BLACK, true), PAY, null, 4f)
        blok(j.optString("yazar"), kalem(13f, Color.DKGRAY), PAY, null, 20f)
        val n = j.getJSONArray("notlar")
        for (i in 0 until n.length()) {
            val x = n.getJSONObject(i)
            blok(x.optString("t"), kalem(12f, Color.BLACK), PAY + 16, Color.parseColor(x.optString("renk", "#ffcd3c")), 4f)
            blok(x.optString("not"), kalem(12f, Color.BLACK, true), PAY + 16, null, 4f)
            blok("Sayfa ${x.optInt("s")}", kalem(10f, Color.GRAY), PAY + 16, null, 18f)
        }
        sayfa?.let { belge.finishPage(it) }
        hedef.parentFile?.mkdirs()
        hedef.outputStream().use { belge.writeTo(it) }
        belge.close()
    }

    private fun kalem(b: Float, r: Int, kalin: Boolean = false) = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        textSize = b
        color = r
        typeface = Typeface.create(Typeface.SERIF, if (kalin) Typeface.BOLD else Typeface.NORMAL)
    }
}
