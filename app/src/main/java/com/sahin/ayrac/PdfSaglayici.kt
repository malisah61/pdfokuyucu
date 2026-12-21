package com.sahin.ayrac

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import java.io.File
import java.io.FileNotFoundException

/** Paylaşılan PDF'i WhatsApp, Drive gibi uygulamalara yalnızca okunur olarak verir. */
class PdfSaglayici : ContentProvider() {
    companion object {
        /** tur: "kitap" (PDF'in kendisi) ya da "not" (notlardan hazırlanan PDF) */
        fun adres(tur: String, id: String, ad: String): Uri =
            Uri.Builder().scheme("content").authority("com.sahin.ayrac.pdf").appendPath(tur).appendPath(id).appendPath(ad).build()

        fun dosya(c: Context, tur: String, id: String): File? = when {
            !MainActivity.KIMLIK.matches(id) -> null
            tur == "kitap" -> File(c.filesDir, "kitap/$id.pdf")
            tur == "not" -> File(c.cacheDir, "not/$id.pdf")
            else -> null
        }
    }

    private fun bul(u: Uri): File? {
        val p = u.pathSegments
        return if (p.size == 3) dosya(context!!, p[0], p[1])?.takeIf { it.exists() } else null
    }

    override fun onCreate() = true
    override fun getType(u: Uri) = "application/pdf"

    override fun openFile(u: Uri, mod: String): ParcelFileDescriptor {
        if (mod != "r") throw SecurityException("salt okunur")
        return ParcelFileDescriptor.open(bul(u) ?: throw FileNotFoundException(), ParcelFileDescriptor.MODE_READ_ONLY)
    }

    override fun query(u: Uri, sutun: Array<String>?, s: String?, a: Array<String>?, o: String?): Cursor {
        val c = (sutun ?: arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE))
            .filter { it == OpenableColumns.DISPLAY_NAME || it == OpenableColumns.SIZE }.toTypedArray()
        val m = MatrixCursor(c)
        bul(u)?.let { f -> m.addRow(c.map { if (it == OpenableColumns.SIZE) f.length() else u.lastPathSegment }) }
        return m
    }

    override fun insert(u: Uri, v: ContentValues?): Uri? = null
    override fun delete(u: Uri, s: String?, a: Array<String>?) = 0
    override fun update(u: Uri, v: ContentValues?, s: String?, a: Array<String>?) = 0
}
