package et.tanahike.ethiostudy.bridge

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.webkit.JavascriptInterface
import android.widget.Toast
import androidx.core.content.FileProvider
import et.tanahike.ethiostudy.BuildConfig
import et.tanahike.ethiostudy.EthioStudyApp
import et.tanahike.ethiostudy.MainActivity
import et.tanahike.ethiostudy.ai.Bm25SearchEngine
import et.tanahike.ethiostudy.ai.CloudAiClient
import et.tanahike.ethiostudy.ai.RamSafety
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Native Kotlin ↔ WebView JavaScript bridge exposed as `window.EthioNative`.
 */
class EthioNativeBridge(
    private val activity: MainActivity,
    private val app: EthioStudyApp,
    private val ioScope: CoroutineScope,
    private val emitEvent: (eventName: String, jsonPayload: String) -> Unit
) {
    private val db get() = app.database
    private val secureStore get() = app.secureStore

    @JavascriptInterface
    fun getDeviceInfo(): String {
        val ramMb = RamSafety.getTotalRamMB(activity)
        return JSONObject().apply {
            put("appName", "EthioStudy Pro")
            put("author", "Daniel Aschalew")
            put("school", "Tanahike School, Ethiopia")
            put("website", "etyostudyal.ai.studio")
            put("packageName", BuildConfig.APPLICATION_ID)
            put("versionName", BuildConfig.VERSION_NAME)
            put("versionCode", BuildConfig.VERSION_CODE)
            put("androidVersion", Build.VERSION.RELEASE)
            put("sdkInt", Build.VERSION.SDK_INT)
            put("deviceModel", "${Build.MANUFACTURER} ${Build.MODEL}")
            put("ramMB", ramMb)
            put("ramGB", "%.1f".format(ramMb / 1024.0))
            put("keystoreEncrypted", secureStore.isEncrypted())
            put("ggufLinked", app.localLlmEngine.isNativeBackendLinked())
            put("online", isInternetAvailable())
        }.toString()
    }

    @JavascriptInterface
    fun checkConnectivity(): String {
        val online = isInternetAvailable()
        val transport = getNetworkTransport()
        return JSONObject().apply {
            put("online", online)
            put("transport", transport)
        }.toString()
    }

    private fun isInternetAvailable(): Boolean {
        val cm = activity.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return false
        val network = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(network) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    }

    private fun getNetworkTransport(): String {
        val cm = activity.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return "offline"
        val network = cm.activeNetwork ?: return "offline"
        val caps = cm.getNetworkCapabilities(network) ?: return "offline"
        return when {
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "Wi-Fi"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "Mobile Data"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "Ethernet"
            else -> if (caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) "Connected" else "offline"
        }
    }

    @JavascriptInterface
    fun pickSourceFile() {
        activity.runOnUiThread { activity.launchDocumentPicker() }
    }

    @JavascriptInterface
    fun getBooks(): String = db.getBooksJson().toString()

    @JavascriptInterface
    fun getTotalIndexedPages(): Int = db.getTotalIndexedPages()

    @JavascriptInterface
    fun setBookChecked(bookId: String, checked: Boolean) {
        db.setBookChecked(bookId, checked)
    }

    @JavascriptInterface
    fun deleteBook(bookId: String) {
        db.deleteBook(bookId)
    }

    @JavascriptInterface
    fun getBookPage(bookId: String, pageNum: Int): String {
        return db.getBookPageJson(bookId, pageNum).toString()
    }

    @JavascriptInterface
    fun searchPages(query: String, limit: Int): String {
        val chunks = db.getCheckedChunks()
        val hits = Bm25SearchEngine.search(query, chunks, limit.coerceIn(1, 15))
        return JSONObject().apply {
            put("query", query)
            put("totalCheckedChunks", chunks.size)
            put("totalCheckedPages", db.getTotalIndexedPages())
            put("hits", hits)
        }.toString()
    }

    @JavascriptInterface
    fun getLocalModels(): String {
        val ramMb = RamSafety.getTotalRamMB(activity)
        val arr = JSONArray()
        for (m in app.localLlmEngine.listModels()) {
            arr.put(JSONObject().apply {
                put("key", m.key)
                put("name", m.name)
                put("persona", m.persona)
                put("accent", m.accentHex)
                put("filename", m.filename)
                put("sizeMB", m.sizeMB)
                put("sizeLabel", m.sizeLabel)
                put("ramSafety", RamSafety.checkSafety(ramMb, m.sizeMB))
                put("backendLinked", app.localLlmEngine.isNativeBackendLinked())
            })
        }
        return arr.toString()
    }

    @JavascriptInterface
    fun getMessages(): String = db.getMessagesJson().toString()

    @JavascriptInterface
    fun saveMessage(jsonStr: String) {
        runCatching { db.saveMessage(JSONObject(jsonStr)) }
    }

    @JavascriptInterface
    fun clearMessages() {
        db.clearMessages()
    }

    @JavascriptInterface
    fun getNotes(): String = db.getNotesJson().toString()

    @JavascriptInterface
    fun saveNote(jsonStr: String) {
        runCatching { db.saveNote(JSONObject(jsonStr)) }
    }

    @JavascriptInterface
    fun deleteNote(id: String) {
        db.deleteNote(id)
    }

    @JavascriptInterface
    fun getVisuals(): String = db.getVisualsJson().toString()

    @JavascriptInterface
    fun saveVisual(jsonStr: String) {
        runCatching { db.saveVisual(JSONObject(jsonStr)) }
    }

    @JavascriptInterface
    fun deleteVisual(id: String) {
        db.deleteVisual(id)
    }

    @JavascriptInterface
    fun getQuizzes(): String = db.getQuizzesJson().toString()

    @JavascriptInterface
    fun saveQuiz(jsonStr: String) {
        runCatching { db.saveQuiz(JSONObject(jsonStr)) }
    }

    @JavascriptInterface
    fun deleteQuiz(id: String) {
        db.deleteQuiz(id)
    }

    @JavascriptInterface
    fun getSettings(): String = db.getSettingsJson().toString()

    @JavascriptInterface
    fun saveSetting(key: String, value: String) {
        if (key.isNotBlank() && key.length <= 64) {
            db.saveSetting(key, value)
        }
    }

    @JavascriptInterface
    fun getApiKeyStatus(): String {
        val g = secureStore.getGeminiKey()
        val o = secureStore.getOpenAiKey()
        return JSONObject().apply {
            put("hasGemini", g.isNotBlank())
            put("geminiMasked", secureStore.maskKey(g))
            put("hasOpenai", o.isNotBlank())
            put("openaiMasked", secureStore.maskKey(o))
            put("encrypted", secureStore.isEncrypted())
        }.toString()
    }

    @JavascriptInterface
    fun saveApiKeys(geminiKey: String, openaiKey: String): String {
        // Empty sentinel "__KEEP__" preserves existing key if user didn't retype it
        val g = if (geminiKey == "__KEEP__") null else geminiKey
        val o = if (openaiKey == "__KEEP__") null else openaiKey
        secureStore.saveApiKeys(g, o)
        return getApiKeyStatus()
    }

    @JavascriptInterface
    fun clearApiKeys(): String {
        secureStore.clearAllKeys()
        return getApiKeyStatus()
    }

    @JavascriptInterface
    fun callCloudAi(
        requestId: String,
        provider: String,
        model: String,
        systemPrompt: String,
        userPrompt: String,
        maxTokens: Int
    ) {
        ioScope.launch(Dispatchers.IO) {
            val payload = JSONObject().put("requestId", requestId)
            try {
                val key = if (provider.equals("openai", ignoreCase = true)) {
                    secureStore.getOpenAiKey()
                } else {
                    secureStore.getGeminiKey()
                }
                val answer = CloudAiClient.sendRequest(
                    provider = provider,
                    model = model,
                    apiKey = key,
                    systemPrompt = systemPrompt,
                    userPrompt = userPrompt,
                    maxTokens = maxTokens
                )
                payload.put("ok", true)
                payload.put("text", answer)
            } catch (t: Throwable) {
                payload.put("ok", false)
                payload.put("error", t.message ?: "Cloud AI request failed.")
            }
            emitEvent("onCloudAiResult", payload.toString())
        }
    }

    @JavascriptInterface
    fun exportMarkdown(filename: String, content: String) {
        activity.runOnUiThread {
            try {
                val safeName = sanitizeFilename(filename, ".md")
                val exportDir = File(activity.cacheDir, "exports").apply { mkdirs() }
                val file = File(exportDir, safeName)
                file.writeText(content, Charsets.UTF_8)

                val uri = FileProvider.getUriForFile(
                    activity,
                    "${BuildConfig.APPLICATION_ID}.fileprovider",
                    file
                )
                val intent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/markdown"
                    putExtra(Intent.EXTRA_SUBJECT, safeName)
                    putExtra(Intent.EXTRA_STREAM, uri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                activity.startActivity(Intent.createChooser(intent, "Export $safeName"))
            } catch (t: Throwable) {
                Toast.makeText(activity, "Export failed: ${t.message}", Toast.LENGTH_LONG).show()
            }
        }
    }

    @JavascriptInterface
    fun saveMarkdownToDevice(filename: String, content: String) {
        val safeName = sanitizeFilename(filename, ".md")
        activity.runOnUiThread { activity.launchSaveMarkdown(safeName, content) }
    }

    @JavascriptInterface
    fun openExternalUrl(url: String): Boolean {
        val clean = url.trim()
        val parsed = runCatching { Uri.parse(clean) }.getOrNull() ?: return false
        val scheme = parsed.scheme?.lowercase().orEmpty()
        if (scheme != "https" && scheme != "http") return false

        activity.runOnUiThread {
            try {
                val intent = Intent(Intent.ACTION_VIEW, parsed).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                activity.startActivity(intent)
            } catch (_: Throwable) {
                Toast.makeText(activity, "No browser or app found to open link.", Toast.LENGTH_SHORT).show()
            }
        }
        return true
    }

    @JavascriptInterface
    fun copyText(text: String) {
        activity.runOnUiThread {
            val cm = activity.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
            cm?.setPrimaryClip(ClipData.newPlainText("EthioStudy Pro", text))
            Toast.makeText(activity, "Copied to clipboard", Toast.LENGTH_SHORT).show()
        }
    }

    @JavascriptInterface
    fun showToast(message: String) {
        activity.runOnUiThread {
            Toast.makeText(activity, message, Toast.LENGTH_SHORT).show()
        }
    }

    @JavascriptInterface
    fun resetDatabase(): String {
        db.resetAll()
        return JSONObject().put("ok", true).toString()
    }

    private fun sanitizeFilename(raw: String, ext: String): String {
        val stripped = raw.replace(Regex("[^A-Za-z0-9._-]"), "_").trim('_').ifEmpty { "EthioStudy_Notes" }
        val base = stripped.replace("..", "_")
        return if (base.endsWith(ext, ignoreCase = true)) base else "$base$ext"
    }
}
