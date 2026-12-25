package et.tanahike.ethiostudy.data

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject

data class ChunkRow(
    val id: Long,
    val bookId: String,
    val bookTitle: String,
    val pageNum: Int,
    val chunkIndex: Int,
    val content: String,
    val wordCount: Int
)

/**
 * Local SQLite persistence for books, page chunks, pinned notes, visuals,
 * quizzes, chat history, and non-secret app settings.
 */
class AppDatabase(context: Context) : SQLiteOpenHelper(context, DB_NAME, null, DB_VERSION) {

    override fun onConfigure(db: SQLiteDatabase) {
        super.onConfigure(db)
        db.setForeignKeyConstraintsEnabled(true)
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE books (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                mime_type TEXT NOT NULL,
                page_count INTEGER NOT NULL DEFAULT 0,
                size_bytes INTEGER NOT NULL DEFAULT 0,
                checked INTEGER NOT NULL DEFAULT 1,
                added_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE page_chunks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                book_id TEXT NOT NULL,
                page_num INTEGER NOT NULL,
                chunk_index INTEGER NOT NULL,
                content TEXT NOT NULL,
                word_count INTEGER NOT NULL DEFAULT 0,
                FOREIGN KEY(book_id) REFERENCES books(id) ON DELETE CASCADE
            )
            """.trimIndent()
        )
        db.execSQL("CREATE INDEX idx_chunks_book_page ON page_chunks(book_id, page_num)")

        db.execSQL(
            """
            CREATE TABLE notes (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                content TEXT NOT NULL,
                is_visual INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE visuals (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                html TEXT NOT NULL,
                source_query TEXT NOT NULL DEFAULT '',
                created_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE quizzes (
                id TEXT PRIMARY KEY,
                topic TEXT NOT NULL,
                content_md TEXT NOT NULL,
                source_refs TEXT NOT NULL DEFAULT '[]',
                created_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE chat_messages (
                id TEXT PRIMARY KEY,
                role TEXT NOT NULL,
                text TEXT NOT NULL,
                meta TEXT NOT NULL DEFAULT '',
                visual_html TEXT NOT NULL DEFAULT '',
                visual_title TEXT NOT NULL DEFAULT '',
                citations_json TEXT NOT NULL DEFAULT '[]',
                created_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            )
            """.trimIndent()
        )

        seedStarterData(db)
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        // Reserved for future schema migrations
    }

    private fun seedStarterData(db: SQLiteDatabase) {
        val now = System.currentTimeMillis()
        val sampleId = "starter_tanahike_guide"
        val pages = listOf(
            """
            EthioStudy Pro — Quick Start Guide (Tanahike School, Ethiopia)
            Author: Daniel Aschalew | Official Website: etyostudyal.ai.studio

            EthioStudy Pro is designed as an offline-first study companion for Ethiopian students on 3–4 GB RAM phones. Everything works in Airplane Mode with zero data cost.

            Core Study Workflow:
            1. Sources Tab: Tap "Add Local File" to import any PDF textbook, TXT note, or Markdown study guide using Android Storage Access Framework. Every page is indexed locally into SQLite for fast retrieval.
            2. Chat Tab: Ask questions in English, Amharic (አማርኛ), Afaan Oromo, Tigrigna (ትግርኛ), or Somali. Offline BM25 search returns structured explanations with clickable [p.X] page-proof citations so you can verify the exact textbook page.
            3. Studio Tab: Generate ESSLCE-style multiple-choice quizzes (A–D), structured study guides, interactive Visual HTML diagrams, use the DEG/RAD Scientific Calculator, pin notes, and export everything as a clean .md file.
            4. Online Cloud AI: When internet is available, switch to Online Cloud AI and enter your own Gemini or OpenAI API key in Settings (stored securely via Android Keystore).
            """.trimIndent(),
            """
            Grade 9–12 Chemistry Refresher: Atomic Structure & Isotopes

            Dalton's Atomic Theory proposed that all matter consists of indivisible atoms, atoms of an element are identical in mass, and compounds form in whole-number ratios. Later experiments refined this model.

            Thomson's Discovery & Plum Pudding Model: J.J. Thomson discovered the electron using cathode ray tubes, showing atoms contain negatively charged particles embedded in positive charge.

            Rutherford's Nuclear Model: From the gold foil experiment, Rutherford concluded that an atom is mostly empty space, with a dense positively charged nucleus at the center and electrons revolving around the nucleus. Limitations: Rutherford's atomic model did not explain the quantization of energy or why accelerating electrons do not spiral into the nucleus.

            Bohr Model & Quantization: Niels Bohr introduced quantized energy levels (shells K, L, M, N) around the nucleus. Electrons absorb or emit discrete photons when jumping between energy levels.

            Isotopes and Average Atomic Mass: Isotopes are atoms of the same element with the same atomic number (protons) but different mass numbers (different numbers of neutrons). Average atomic mass is the weighted average of the naturally occurring isotopes based on their percentage abundance.
            """.trimIndent(),
            """
            Grade 12 Biology Refresher: Photosynthesis & Cellular Energy

            Photosynthesis is the biochemical process by which green plants, algae, and some bacteria convert light energy into chemical energy stored in glucose. It takes place inside chloroplasts containing the green pigment chlorophyll.

            Overall Chemical Equation:
            6CO2 + 6H2O + Light Energy → C6H12O6 + 6O2

            Two Main Stages of Photosynthesis:
            1. Light-Dependent Reactions (Thylakoid Membrane): Sunlight splits water molecules (photolysis), releasing oxygen (O2) gas and generating ATP and NADPH energy carriers.
            2. Calvin Cycle / Light-Independent Reactions (Stroma): Uses ATP and NADPH to fix carbon dioxide (CO2) into glucose (C6H12O6).

            Key Factors Affecting Rate of Photosynthesis:
            - Light intensity: increases the rate until a saturation point.
            - Carbon dioxide concentration: essential substrate for the Calvin cycle.
            - Temperature: controls enzyme activity (RuBisCO); excessive heat denatures enzymes.

            አማርኛ ማጠቃለያ (Amharic Summary): ፎቶሲንተሲስ አረንጓዴ ተክሎች የፀሐይ ብርሃንን፣ ውሃን (H2O) እና ካርቦን ዳይኦክሳይድን (CO2) በክሎሮፊል በመጠቀም ምግብ (ግሉኮስ) እና ኦክስጅን (O2) የሚያመርቱበት ሂደት ነው።
            """.trimIndent()
        )

        val bookCv = ContentValues().apply {
            put("id", sampleId)
            put("title", "EthioStudy_Sample_Notes_Gr9-12.md")
            put("mime_type", "text/markdown")
            put("page_count", pages.size)
            put("size_bytes", pages.sumOf { it.toByteArray().size.toLong() })
            put("checked", 1)
            put("added_at", now)
        }
        db.insert("books", null, bookCv)

        pages.forEachIndexed { idx, text ->
            val words = text.split(Regex("\\s+")).count { it.isNotBlank() }
            val chunkCv = ContentValues().apply {
                put("book_id", sampleId)
                put("page_num", idx + 1)
                put("chunk_index", 0)
                put("content", text)
                put("word_count", words)
            }
            db.insert("page_chunks", null, chunkCv)
        }

        // Default welcome message
        val welcomeCv = ContentValues().apply {
            put("id", "welcome_msg")
            put("role", "ai")
            put(
                "text",
                """
                ### Welcome to EthioStudy Pro!
                - **100% Offline Ready:** Works in Airplane Mode on 3–4 GB RAM phones using fast on-device **BM25 search** and **SQLite** page indexing.
                - **Upload Textbooks:** Open **Sources** to import any PDF, TXT, or MD file with real page-by-page extraction and clickable **[p.1]** proof badges.
                - **Studio Tools:** Build **ESSLCE Quizzes**, **Study Guides**, **Interactive Visual HTML**, or use the **DEG/RAD Scientific Calculator**.
                - **Ethiopian Languages:** Ask in English, **አማርኛ**, Afaan Oromo, **ትግርኛ**, or Somali. Try asking: *Explain Rutherford's atomic model* [p.2] or *photosynthesis stages* [p.3]!
                """.trimIndent()
            )
            put("meta", "Offline BM25 Ready • Tanahike School")
            put("visual_html", "")
            put("visual_title", "")
            put("citations_json", JSONArray().apply {
                put(JSONObject().apply {
                    put("bookId", sampleId)
                    put("bookTitle", "EthioStudy_Sample_Notes_Gr9-12.md")
                    put("pageNum", 1)
                })
                put(JSONObject().apply {
                    put("bookId", sampleId)
                    put("bookTitle", "EthioStudy_Sample_Notes_Gr9-12.md")
                    put("pageNum", 2)
                })
                put(JSONObject().apply {
                    put("bookId", sampleId)
                    put("bookTitle", "EthioStudy_Sample_Notes_Gr9-12.md")
                    put("pageNum", 3)
                })
            }.toString())
            put("created_at", now)
        }
        db.insert("chat_messages", null, welcomeCv)

        // Default settings
        val defaults = mapOf(
            "themeKey" to "notebooklm",
            "offlineTheme" to "notebooklm",
            "language" to "Auto (Match Question)",
            "runMode" to "offline",
            "agenticMode" to "false",
            "onlineProvider" to "gemini",
            "geminiModel" to "gemini-2.5-flash",
            "openaiModel" to "gpt-4o-mini"
        )
        defaults.forEach { (k, v) ->
            val cv = ContentValues().apply {
                put("key", k)
                put("value", v)
            }
            db.insert("settings", null, cv)
        }
    }

    fun insertBookWithChunks(
        id: String,
        title: String,
        mimeType: String,
        pageCount: Int,
        sizeBytes: Long,
        chunks: List<Triple<Int, Int, String>>
    ) {
        val db = writableDatabase
        db.beginTransaction()
        try {
            val cv = ContentValues().apply {
                put("id", id)
                put("title", title)
                put("mime_type", mimeType)
                put("page_count", pageCount)
                put("size_bytes", sizeBytes)
                put("checked", 1)
                put("added_at", System.currentTimeMillis())
            }
            db.insertWithOnConflict("books", null, cv, SQLiteDatabase.CONFLICT_REPLACE)

            val stmt = db.compileStatement(
                "INSERT INTO page_chunks (book_id, page_num, chunk_index, content, word_count) VALUES (?, ?, ?, ?, ?)"
            )
            for ((pageNum, chunkIdx, text) in chunks) {
                val wordCount = text.split(Regex("\\s+")).count { it.isNotBlank() }
                stmt.clearBindings()
                stmt.bindString(1, id)
                stmt.bindLong(2, pageNum.toLong())
                stmt.bindLong(3, chunkIdx.toLong())
                stmt.bindString(4, text)
                stmt.bindLong(5, wordCount.toLong())
                stmt.executeInsert()
            }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    fun getBooksJson(): JSONArray {
        val arr = JSONArray()
        readableDatabase.rawQuery(
            "SELECT id, title, mime_type, page_count, size_bytes, checked, added_at FROM books ORDER BY added_at DESC",
            null
        ).use { c ->
            while (c.moveToNext()) {
                arr.put(
                    JSONObject().apply {
                        put("id", c.getString(0))
                        put("title", c.getString(1))
                        put("mimeType", c.getString(2))
                        put("pageCount", c.getInt(3))
                        put("sizeBytes", c.getLong(4))
                        put("checked", c.getInt(5) == 1)
                        put("addedAt", c.getLong(6))
                    }
                )
            }
        }
        return arr
    }

    fun setBookChecked(bookId: String, checked: Boolean) {
        val cv = ContentValues().apply { put("checked", if (checked) 1 else 0) }
        writableDatabase.update("books", cv, "id = ?", arrayOf(bookId))
    }

    fun deleteBook(bookId: String) {
        val db = writableDatabase
        db.delete("page_chunks", "book_id = ?", arrayOf(bookId))
        db.delete("books", "id = ?", arrayOf(bookId))
    }

    fun getBookPageJson(bookId: String, pageNum: Int): JSONObject {
        val title = readableDatabase.rawQuery(
            "SELECT title, page_count FROM books WHERE id = ? LIMIT 1",
            arrayOf(bookId)
        ).use { c ->
            if (c.moveToFirst()) c.getString(0) to c.getInt(1) else "" to 0
        }
        val sb = StringBuilder()
        readableDatabase.rawQuery(
            "SELECT content FROM page_chunks WHERE book_id = ? AND page_num = ? ORDER BY chunk_index ASC",
            arrayOf(bookId, pageNum.toString())
        ).use { c ->
            while (c.moveToNext()) {
                if (sb.isNotEmpty()) sb.append("\n\n")
                sb.append(c.getString(0))
            }
        }
        return JSONObject().apply {
            put("bookId", bookId)
            put("bookTitle", title.first)
            put("pageCount", title.second)
            put("pageNum", pageNum)
            put("content", sb.toString())
        }
    }

    fun getCheckedChunks(): List<ChunkRow> {
        val list = mutableListOf<ChunkRow>()
        readableDatabase.rawQuery(
            """
            SELECT c.id, c.book_id, b.title, c.page_num, c.chunk_index, c.content, c.word_count
            FROM page_chunks c
            INNER JOIN books b ON b.id = c.book_id
            WHERE b.checked = 1
            ORDER BY b.added_at DESC, c.page_num ASC, c.chunk_index ASC
            """.trimIndent(),
            null
        ).use { c ->
            while (c.moveToNext()) {
                list.add(
                    ChunkRow(
                        id = c.getLong(0),
                        bookId = c.getString(1),
                        bookTitle = c.getString(2),
                        pageNum = c.getInt(3),
                        chunkIndex = c.getInt(4),
                        content = c.getString(5),
                        wordCount = c.getInt(6)
                    )
                )
            }
        }
        return list
    }

    fun getTotalIndexedPages(): Int {
        readableDatabase.rawQuery("SELECT COALESCE(SUM(page_count), 0) FROM books WHERE checked = 1", null).use { c ->
            return if (c.moveToFirst()) c.getInt(0) else 0
        }
    }

    // Chat messages
    fun getMessagesJson(): JSONArray {
        val arr = JSONArray()
        readableDatabase.rawQuery(
            "SELECT id, role, text, meta, visual_html, visual_title, citations_json, created_at FROM chat_messages ORDER BY created_at ASC",
            null
        ).use { c ->
            while (c.moveToNext()) {
                arr.put(
                    JSONObject().apply {
                        put("id", c.getString(0))
                        put("role", c.getString(1))
                        put("text", c.getString(2))
                        put("meta", c.getString(3))
                        put("visualHtml", c.getString(4))
                        put("visualTitle", c.getString(5))
                        put("citations", runCatching { JSONArray(c.getString(6)) }.getOrElse { JSONArray() })
                        put("createdAt", c.getLong(7))
                    }
                )
            }
        }
        return arr
    }

    fun saveMessage(obj: JSONObject) {
        val cv = ContentValues().apply {
            put("id", obj.optString("id", "m_${System.currentTimeMillis()}"))
            put("role", obj.optString("role", "ai"))
            put("text", obj.optString("text", ""))
            put("meta", obj.optString("meta", ""))
            put("visual_html", obj.optString("visualHtml", ""))
            put("visual_title", obj.optString("visualTitle", ""))
            val citations = obj.optJSONArray("citations")?.toString() ?: "[]"
            put("citations_json", citations)
            put("created_at", obj.optLong("createdAt", System.currentTimeMillis()))
        }
        writableDatabase.insertWithOnConflict("chat_messages", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun clearMessages() {
        writableDatabase.delete("chat_messages", null, null)
    }

    // Notes
    fun getNotesJson(): JSONArray {
        val arr = JSONArray()
        readableDatabase.rawQuery(
            "SELECT id, title, content, is_visual, created_at FROM notes ORDER BY created_at DESC",
            null
        ).use { c ->
            while (c.moveToNext()) {
                arr.put(
                    JSONObject().apply {
                        put("id", c.getString(0))
                        put("title", c.getString(1))
                        put("content", c.getString(2))
                        put("isVisual", c.getInt(3) == 1)
                        put("createdAt", c.getLong(4))
                    }
                )
            }
        }
        return arr
    }

    fun saveNote(obj: JSONObject) {
        val cv = ContentValues().apply {
            put("id", obj.optString("id", "n_${System.currentTimeMillis()}"))
            put("title", obj.optString("title", "Pinned Note"))
            put("content", obj.optString("content", ""))
            put("is_visual", if (obj.optBoolean("isVisual", false)) 1 else 0)
            put("created_at", obj.optLong("createdAt", System.currentTimeMillis()))
        }
        writableDatabase.insertWithOnConflict("notes", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun deleteNote(id: String) {
        writableDatabase.delete("notes", "id = ?", arrayOf(id))
    }

    // Visuals
    fun getVisualsJson(): JSONArray {
        val arr = JSONArray()
        readableDatabase.rawQuery(
            "SELECT id, title, html, source_query, created_at FROM visuals ORDER BY created_at DESC",
            null
        ).use { c ->
            while (c.moveToNext()) {
                arr.put(
                    JSONObject().apply {
                        put("id", c.getString(0))
                        put("title", c.getString(1))
                        put("html", c.getString(2))
                        put("sourceQuery", c.getString(3))
                        put("createdAt", c.getLong(4))
                    }
                )
            }
        }
        return arr
    }

    fun saveVisual(obj: JSONObject) {
        val cv = ContentValues().apply {
            put("id", obj.optString("id", "v_${System.currentTimeMillis()}"))
            put("title", obj.optString("title", "Study Visual"))
            put("html", obj.optString("html", ""))
            put("source_query", obj.optString("sourceQuery", ""))
            put("created_at", obj.optLong("createdAt", System.currentTimeMillis()))
        }
        writableDatabase.insertWithOnConflict("visuals", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun deleteVisual(id: String) {
        writableDatabase.delete("visuals", "id = ?", arrayOf(id))
    }

    // Quizzes
    fun getQuizzesJson(): JSONArray {
        val arr = JSONArray()
        readableDatabase.rawQuery(
            "SELECT id, topic, content_md, source_refs, created_at FROM quizzes ORDER BY created_at DESC",
            null
        ).use { c ->
            while (c.moveToNext()) {
                arr.put(
                    JSONObject().apply {
                        put("id", c.getString(0))
                        put("topic", c.getString(1))
                        put("contentMd", c.getString(2))
                        put("sourceRefs", c.getString(3))
                        put("createdAt", c.getLong(4))
                    }
                )
            }
        }
        return arr
    }

    fun saveQuiz(obj: JSONObject) {
        val cv = ContentValues().apply {
            put("id", obj.optString("id", "q_${System.currentTimeMillis()}"))
            put("topic", obj.optString("topic", "Quiz"))
            put("content_md", obj.optString("contentMd", ""))
            put("source_refs", obj.optString("sourceRefs", "[]"))
            put("created_at", obj.optLong("createdAt", System.currentTimeMillis()))
        }
        writableDatabase.insertWithOnConflict("quizzes", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun deleteQuiz(id: String) {
        writableDatabase.delete("quizzes", "id = ?", arrayOf(id))
    }

    // Settings
    fun getSettingsJson(): JSONObject {
        val obj = JSONObject()
        readableDatabase.rawQuery("SELECT key, value FROM settings", null).use { c ->
            while (c.moveToNext()) {
                obj.put(c.getString(0), c.getString(1))
            }
        }
        return obj
    }

    fun saveSetting(key: String, value: String) {
        val cv = ContentValues().apply {
            put("key", key)
            put("value", value)
        }
        writableDatabase.insertWithOnConflict("settings", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun resetAll() {
        val db = writableDatabase
        db.beginTransaction()
        try {
            db.delete("page_chunks", null, null)
            db.delete("books", null, null)
            db.delete("notes", null, null)
            db.delete("visuals", null, null)
            db.delete("quizzes", null, null)
            db.delete("chat_messages", null, null)
            db.delete("settings", null, null)
            seedStarterData(db)
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    companion object {
        private const val DB_NAME = "ethiostudy.db"
        private const val DB_VERSION = 1
    }
}
