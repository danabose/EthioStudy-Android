package et.tanahike.ethiostudy.pdf

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.text.PDFTextStripper
import et.tanahike.ethiostudy.data.AppDatabase
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.nio.charset.StandardCharsets
import java.util.UUID

/**
 * Extracts local PDF / TXT / MD documents selected through Android Storage Access Framework
 * page-by-page into SQLite chunks for offline BM25 retrieval and exact [p.X] page proof.
 */
object DocumentExtractor {

    private const val MAX_CHUNK_CHARS = 1050
    private const val CHUNK_OVERLAP = 120
    private const val VIRTUAL_PAGE_CHARS = 2200

    fun importFromUri(
        context: Context,
        db: AppDatabase,
        uri: Uri,
        onProgress: (percent: Int, message: String) -> Unit
    ): JSONObject {
        val resolver = context.contentResolver
        val (displayName, sizeBytes) = resolveFileMeta(context, uri)
        val rawMime = resolver.getType(uri).orEmpty()
        val lower = displayName.lowercase()

        val isPdf = lower.endsWith(".pdf") || rawMime.contains("pdf", ignoreCase = true)
        val bookId = "book_${UUID.randomUUID().toString().take(12)}"

        val chunks = mutableListOf<Triple<Int, Int, String>>()
        val pageCount: Int

        if (isPdf) {
            onProgress(5, "Opening PDF...")
            resolver.openInputStream(uri)?.use { stream ->
                PDDocument.load(stream).use { doc ->
                    val total = doc.numberOfPages.coerceAtLeast(0)
                    if (total == 0) {
                        throw IllegalArgumentException("This PDF contains 0 readable pages.")
                    }
                    pageCount = total
                    val stripper = PDFTextStripper()
                    var extractedChars = 0

                    for (page in 1..total) {
                        stripper.startPage = page
                        stripper.endPage = page
                        val rawText = runCatching { stripper.getText(doc) }.getOrDefault("")
                        val cleaned = normalizeText(rawText)
                        if (cleaned.isNotBlank()) {
                            extractedChars += cleaned.length
                            chunkPageText(cleaned).forEachIndexed { idx, part ->
                                chunks.add(Triple(page, idx, part))
                            }
                        } else {
                            // Keep page placeholder so page count & proof notice stay accurate
                            chunks.add(
                                Triple(
                                    page,
                                    0,
                                    "[Page $page contains scanned images or no extractable text layer.]"
                                )
                            )
                        }
                        if (page == 1 || page == total || page % 3 == 0) {
                            val pct = 10 + ((page * 80) / total)
                            onProgress(pct, "Indexing page $page / $total...")
                        }
                    }

                    if (extractedChars == 0) {
                        onProgress(92, "Warning: Scanned PDF detected (no text layer).")
                    }
                }
            } ?: throw IllegalStateException("Could not open selected PDF file.")
        } else {
            onProgress(15, "Reading text note...")
            val text = resolver.openInputStream(uri)?.use { stream ->
                BufferedReader(InputStreamReader(stream, StandardCharsets.UTF_8)).readText()
            } ?: throw IllegalStateException("Could not read selected file.")

            val normalized = normalizeTextWithBreaks(text)
            if (normalized.isBlank()) {
                throw IllegalArgumentException("The selected file appears to be empty.")
            }

            val virtualPages = splitIntoVirtualPages(normalized)
            pageCount = virtualPages.size
            virtualPages.forEachIndexed { pIdx, pText ->
                val pageNum = pIdx + 1
                chunkPageText(pText).forEachIndexed { cIdx, part ->
                    chunks.add(Triple(pageNum, cIdx, part))
                }
            }
            onProgress(85, "Saving $pageCount page(s) to SQLite...")
        }

        val effectiveMime = if (isPdf) "application/pdf" else if (lower.endsWith(".md")) "text/markdown" else "text/plain"
        db.insertBookWithChunks(
            id = bookId,
            title = displayName,
            mimeType = effectiveMime,
            pageCount = pageCount,
            sizeBytes = sizeBytes,
            chunks = chunks
        )

        onProgress(100, "Indexed $displayName ($pageCount pages).")
        return JSONObject().apply {
            put("id", bookId)
            put("title", displayName)
            put("mimeType", effectiveMime)
            put("pageCount", pageCount)
            put("sizeBytes", sizeBytes)
            put("checked", true)
            put("chunkCount", chunks.size)
        }
    }

    private fun resolveFileMeta(context: Context, uri: Uri): Pair<String, Long> {
        var name = "Study_Document.txt"
        var size = 0L
        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)
            ?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                    if (nameIdx >= 0 && !cursor.isNull(nameIdx)) name = cursor.getString(nameIdx)
                    if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) size = cursor.getLong(sizeIdx)
                }
            }
        return name to size
    }

    private fun normalizeText(input: String): String {
        return input
            .replace("\u0000", "")
            .replace("\r\n", "\n")
            .replace("\r", "\n")
            .replace(Regex("[ \\t]+"), " ")
            .replace(Regex("\\n{3,}"), "\n\n")
            .trim()
    }

    private fun normalizeTextWithBreaks(input: String): String {
        return input
            .replace("\u0000", "")
            .replace("\r\n", "\n")
            .replace("\r", "\n")
            .replace(Regex("[ \\t]+"), " ")
            .trim()
    }

    private fun splitIntoVirtualPages(text: String): List<String> {
        // Honor explicit form-feed characters first if present
        if (text.contains('\u000C')) {
            return text.split('\u000C').map { it.trim() }.filter { it.isNotBlank() }.ifEmpty { listOf(text) }
        }
        // Split by Markdown horizontal rule markers when present with multiple sections
        if (Regex("(?m)^---+$").containsMatchIn(text)) {
            val parts = text.split(Regex("(?m)^---+$")).map { it.trim() }.filter { it.isNotBlank() }
            if (parts.size >= 2) return parts
        }
        // Otherwise slice smoothly along paragraph boundaries around VIRTUAL_PAGE_CHARS
        val pages = mutableListOf<String>()
        val paragraphs = text.split(Regex("\\n\\s*\\n"))
        val buf = StringBuilder()
        for (p in paragraphs) {
            val cleanP = p.trim()
            if (cleanP.isEmpty()) continue
            if (buf.isNotEmpty() && buf.length + cleanP.length > VIRTUAL_PAGE_CHARS) {
                pages.add(buf.toString().trim())
                buf.clear()
            }
            if (cleanP.length > VIRTUAL_PAGE_CHARS) {
                if (buf.isNotEmpty()) {
                    pages.add(buf.toString().trim())
                    buf.clear()
                }
                var start = 0
                while (start < cleanP.length) {
                    val end = (start + VIRTUAL_PAGE_CHARS).coerceAtMost(cleanP.length)
                    pages.add(cleanP.substring(start, end).trim())
                    start = end
                }
            } else {
                if (buf.isNotEmpty()) buf.append("\n\n")
                buf.append(cleanP)
            }
        }
        if (buf.isNotEmpty()) pages.add(buf.toString().trim())
        return pages.ifEmpty { listOf(text) }
    }

    private fun chunkPageText(text: String): List<String> {
        if (text.length <= MAX_CHUNK_CHARS) return listOf(text)
        val result = mutableListOf<String>()
        var start = 0
        while (start < text.length) {
            var end = (start + MAX_CHUNK_CHARS).coerceAtMost(text.length)
            if (end < text.length) {
                val boundary = text.lastIndexOf(' ', end)
                if (boundary > start + MAX_CHUNK_CHARS / 2) end = boundary
            }
            val slice = text.substring(start, end).trim()
            if (slice.isNotEmpty()) result.add(slice)
            if (end >= text.length) break
            start = (end - CHUNK_OVERLAP).coerceAtLeast(start + 1)
        }
        return result
    }
}
