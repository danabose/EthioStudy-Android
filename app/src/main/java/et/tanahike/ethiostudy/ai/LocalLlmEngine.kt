package et.tanahike.ethiostudy.ai

import android.app.ActivityManager
import android.content.Context
import et.tanahike.ethiostudy.data.ChunkRow
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.ln

data class ModelTier(
    val key: String,
    val name: String,
    val persona: String,
    val accentHex: String,
    val filename: String,
    val sizeMB: Int,
    val sizeLabel: String
)

/**
 * Modular interface allowing quantized GGUF models (e.g., Hakim 0.5B / 1.5B)
 * to be plugged in via llama.cpp JNI in a future release without breaking the APK build.
 */
interface LocalLlmEngine {
    val engineName: String
    fun isNativeBackendLinked(): Boolean
    fun isModelLoaded(): Boolean
    fun activeModelKey(): String?
    fun listModels(): List<ModelTier>
    suspend fun loadModel(modelKey: String, modelFilePath: String): Result<Unit>
    suspend fun generate(
        systemPrompt: String,
        userPrompt: String,
        maxTokens: Int = 512,
        onToken: (String) -> Unit
    ): Result<String>
    fun release()
}

/**
 * Default lightweight adapter shipped in the APK (zero native .so bloat for 3-4 GB RAM devices).
 * Swap this implementation with a real llama.cpp JNI bridge when ready.
 */
class LlamaCppEngineAdapter : LocalLlmEngine {
    override val engineName: String = "BM25 Retrieval + GGUF Hook"
    private var loadedKey: String? = null

    override fun isNativeBackendLinked(): Boolean = false
    override fun isModelLoaded(): Boolean = loadedKey != null
    override fun activeModelKey(): String? = loadedKey

    override fun listModels(): List<ModelTier> = listOf(
        ModelTier(
            key = "hakim-0.5b",
            name = "1. Hakim (0.5B) — Fast",
            persona = "Lightning Mode • Best for 3–4 GB RAM phones & quick answers",
            accentHex = "#1f9d55",
            filename = "qwen2.5-0.5b-instruct-q4_k_m.gguf",
            sizeMB = 491,
            sizeLabel = "~491 MB"
        ),
        ModelTier(
            key = "hakim-0.6b",
            name = "2. Hakim (0.6B) — Think",
            persona = "Deep Thinker • Step-by-step Physics & Math reasoning",
            accentHex = "#7c3aed",
            filename = "Qwen3-0.6B-Q4_K_M.gguf",
            sizeMB = 409,
            sizeLabel = "~409 MB"
        ),
        ModelTier(
            key = "hakim-1.5b",
            name = "3. Hakim (1.5B) — Balanced",
            persona = "Balanced Scholar • Stronger English & Amharic (6 GB+ RAM)",
            accentHex = "#1d5fe0",
            filename = "qwen2.5-1.5b-instruct-q4_k_m.gguf",
            sizeMB = 1120,
            sizeLabel = "~1.1 GB"
        ),
        ModelTier(
            key = "hakim-3b",
            name = "4. Hakim (3B) — Pro",
            persona = "Pro Tier • Flagship phones (8 GB+ RAM only)",
            accentHex = "#e89b12",
            filename = "qwen2.5-3b-instruct-q4_k_m.gguf",
            sizeMB = 2050,
            sizeLabel = "~2.0 GB"
        )
    )

    override suspend fun loadModel(modelKey: String, modelFilePath: String): Result<Unit> {
        return Result.failure(
            UnsupportedOperationException(
                "llama.cpp JNI runtime is not bundled in this lightweight build. " +
                    "Use On-Device BM25 Search or Online Cloud AI, or link llama.cpp in LlamaCppEngineAdapter."
            )
        )
    }

    override suspend fun generate(
        systemPrompt: String,
        userPrompt: String,
        maxTokens: Int,
        onToken: (String) -> Unit
    ): Result<String> {
        return Result.failure(UnsupportedOperationException("No GGUF backend linked."))
    }

    override fun release() {
        loadedKey = null
    }
}

object RamSafety {
    fun getTotalRamMB(context: Context): Int {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
        val info = ActivityManager.MemoryInfo()
        am?.getMemoryInfo(info)
        val total = info.totalMem
        return if (total > 0L) (total / (1024L * 1024L)).toInt() else 4096
    }

    fun checkSafety(deviceMB: Int, modelSizeMB: Int): JSONObject {
        val estRamMB = (modelSizeMB * 1.5).toInt()
        val ratio = estRamMB.toDouble() / deviceMB.coerceAtLeast(1024).toDouble()
        val (level, msg) = when {
            ratio > 0.60 -> "block" to "Needs ~${estRamMB} MB RAM (${(ratio * 100).toInt()}% of ${"%.1f".format(deviceMB / 1024.0)} GB)."
            ratio > 0.50 -> "warn" to "Uses ~${estRamMB} MB RAM (${(ratio * 100).toInt()}%). Close background apps."
            else -> "ok" to "Fits safely (~${estRamMB} MB of ${"%.1f".format(deviceMB / 1024.0)} GB RAM)."
        }
        return JSONObject().apply {
            put("level", level)
            put("estRamMB", estRamMB)
            put("deviceMB", deviceMB)
            put("message", msg)
        }
    }
}

/**
 * Fast on-device Okapi BM25 ranking over SQLite textbook page chunks.
 * Supports Latin scripts (English, Afaan Oromo, Somali) AND Ethiopic Unicode (Amharic, Tigrigna).
 */
object Bm25SearchEngine {

    private val STOP_WORDS = setOf(
        "the", "and", "for", "that", "this", "with", "from", "are", "was", "were",
        "what", "when", "where", "which", "who", "how", "why", "into", "about",
        "explain", "tell", "give", "show", "make", "create", "list", "define",
        "please", "can", "you", "your", "our", "their", "have", "has", "had",
        "not", "but", "all", "can", "will", "would", "could", "should", "its",
        "in", "on", "of", "to", "is", "it", "as", "at", "by", "be", "an", "or"
    )

    private val TOKEN_REGEX = Regex("[\\p{L}\\p{N}\\u1200-\\u137F]+")

    fun tokenize(text: String, dropStops: Boolean = true): List<String> {
        return TOKEN_REGEX.findAll(text.lowercase())
            .map { it.value }
            .filter { token ->
                val isEthiopic = token.any { ch -> ch in '\u1200'..'\u137F' }
                val longEnough = if (isEthiopic) token.isNotEmpty() else token.length >= 2
                longEnough && (!dropStops || token !in STOP_WORDS)
            }
            .toList()
    }

    fun search(query: String, chunks: List<ChunkRow>, limit: Int = 5): JSONArray {
        val out = JSONArray()
        if (chunks.isEmpty()) return out

        var qTokens = tokenize(query, dropStops = true).distinct()
        if (qTokens.isEmpty()) {
            qTokens = tokenize(query, dropStops = false).distinct()
        }

        // If query is empty/generic (e.g. "study guide"), return leading chunks
        if (qTokens.isEmpty()) {
            chunks.take(limit).forEach { row ->
                out.put(chunkToJson(row, 1.0, emptyList()))
            }
            return out
        }

        val docTokensList = ArrayList<Map<String, Int>>(chunks.size)
        val docLens = IntArray(chunks.size)
        val df = HashMap<String, Int>()
        var totalLen = 0.0

        chunks.forEachIndexed { idx, row ->
            val toks = tokenize(row.content, dropStops = false)
            docLens[idx] = toks.size.coerceAtLeast(1)
            totalLen += docLens[idx]
            val freq = HashMap<String, Int>()
            for (t in toks) freq[t] = (freq[t] ?: 0) + 1
            docTokensList.add(freq)

            val seen = HashSet<String>()
            for (qt in qTokens) {
                if (freq.containsKey(qt)) {
                    seen.add(qt)
                } else if (qt.length >= 4 && toks.any { it.contains(qt) || (it.length >= 4 && qt.contains(it)) }) {
                    seen.add(qt)
                }
            }
            for (qt in seen) df[qt] = (df[qt] ?: 0) + 1
        }

        val n = chunks.size.toDouble()
        val avgDl = (totalLen / n).coerceAtLeast(1.0)
        val k1 = 1.5
        val b = 0.75

        val scored = mutableListOf<Triple<ChunkRow, Double, List<String>>>()
        chunks.forEachIndexed { idx, row ->
            val freq = docTokensList[idx]
            val dl = docLens[idx].toDouble()
            var score = 0.0
            val matchedTerms = mutableListOf<String>()

            for (qt in qTokens) {
                var tf = (freq[qt] ?: 0).toDouble()
                if (tf == 0.0 && qt.length >= 4) {
                    // Partial prefix/substring match helps morphological Ethiopian languages
                    val partial = freq.entries.firstOrNull { (k, _) -> k.startsWith(qt) || qt.startsWith(k) && k.length >= 4 }
                    if (partial != null) tf = partial.value * 0.65
                }
                if (tf > 0.0) {
                    val docFreq = (df[qt] ?: 0).toDouble()
                    val idf = ln(((n - docFreq + 0.5) / (docFreq + 0.5)) + 1.0)
                    val norm = tf * (k1 + 1.0) / (tf + k1 * (1.0 - b + b * (dl / avgDl)))
                    score += idf * norm
                    matchedTerms.add(qt)
                }
            }

            // Slight boost if query term appears in document title
            val lowerTitle = row.bookTitle.lowercase()
            if (qTokens.any { lowerTitle.contains(it) }) score += 0.35

            if (score > 0.0) {
                scored.add(Triple(row, score, matchedTerms))
            }
        }

        scored.sortByDescending { it.second }
        scored.take(limit).forEach { (row, score, terms) ->
            out.put(chunkToJson(row, score, terms))
        }
        return out
    }

    private fun chunkToJson(row: ChunkRow, score: Double, matchedTerms: List<String>): JSONObject {
        return JSONObject().apply {
            put("id", row.id)
            put("bookId", row.bookId)
            put("bookTitle", row.bookTitle)
            put("pageNum", row.pageNum)
            put("chunkIndex", row.chunkIndex)
            put("snippet", row.content)
            put("wordCount", row.wordCount)
            put("score", "%.3f".format(score).toDoubleOrNull() ?: score)
            put("matchedTerms", JSONArray(matchedTerms))
        }
    }
}
