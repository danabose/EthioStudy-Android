package et.tanahike.ethiostudy.ai

import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets

/**
 * Native HTTPS client for user-configured Google Gemini or OpenAI API keys.
 * Executing calls in Kotlin keeps API keys inside EncryptedSharedPreferences
 * and avoids WebView CORS restrictions.
 */
object CloudAiClient {

    fun sendRequest(
        provider: String,
        model: String,
        apiKey: String,
        systemPrompt: String,
        userPrompt: String,
        maxTokens: Int
    ): String {
        val cleanKey = apiKey.trim()
        if (cleanKey.isEmpty()) {
            throw IllegalArgumentException(
                if (provider == "gemini") {
                    "Add your Google Gemini API key in Settings first."
                } else {
                    "Add your OpenAI API key in Settings first."
                }
            )
        }

        return if (provider.equals("openai", ignoreCase = true)) {
            callOpenAi(model.ifBlank { "gpt-4o-mini" }, cleanKey, systemPrompt, userPrompt, maxTokens)
        } else {
            callGemini(model.ifBlank { "gemini-2.5-flash" }, cleanKey, systemPrompt, userPrompt, maxTokens)
        }
    }

    private fun callGemini(
        model: String,
        apiKey: String,
        systemPrompt: String,
        userPrompt: String,
        maxTokens: Int
    ): String {
        val url = URL("https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent")
        val body = JSONObject().apply {
            put("systemInstruction", JSONObject().apply {
                put("parts", JSONArray().put(JSONObject().put("text", systemPrompt)))
            })
            put("contents", JSONArray().put(JSONObject().apply {
                put("role", "user")
                put("parts", JSONArray().put(JSONObject().put("text", userPrompt)))
            }))
            put("generationConfig", JSONObject().apply {
                put("temperature", 0.25)
                put("maxOutputTokens", maxTokens.coerceIn(128, 8192))
            })
        }

        val (code, raw) = postJson(url, body.toString(), mapOf("x-goog-api-key" to apiKey))
        val json = runCatching { JSONObject(raw) }.getOrNull()
        if (code !in 200..299) {
            val msg = json?.optJSONObject("error")?.optString("message")?.ifBlank { null }
                ?: "Gemini HTTP $code"
            throw RuntimeException(msg)
        }

        val candidates = json?.optJSONArray("candidates") ?: return "(Empty Gemini response)"
        if (candidates.length() == 0) return "(No candidate returned by Gemini)"
        val parts = candidates.getJSONObject(0).optJSONObject("content")?.optJSONArray("parts")
            ?: return "(Empty content)"
        val sb = StringBuilder()
        for (i in 0 until parts.length()) {
            sb.append(parts.getJSONObject(i).optString("text", ""))
        }
        return sb.toString().trim().ifEmpty { "(Empty response)" }
    }

    private fun callOpenAi(
        model: String,
        apiKey: String,
        systemPrompt: String,
        userPrompt: String,
        maxTokens: Int
    ): String {
        val url = URL("https://api.openai.com/v1/chat/completions")
        val body = JSONObject().apply {
            put("model", model)
            put("messages", JSONArray().apply {
                put(JSONObject().put("role", "system").put("content", systemPrompt))
                put(JSONObject().put("role", "user").put("content", userPrompt))
            })
            put("temperature", 0.25)
            put("max_tokens", maxTokens.coerceIn(128, 4096))
        }

        val (code, raw) = postJson(url, body.toString(), mapOf("Authorization" to "Bearer $apiKey"))
        val json = runCatching { JSONObject(raw) }.getOrNull()
        if (code !in 200..299) {
            val msg = json?.optJSONObject("error")?.optString("message")?.ifBlank { null }
                ?: "OpenAI HTTP $code"
            throw RuntimeException(msg)
        }

        val choices = json?.optJSONArray("choices") ?: return "(Empty OpenAI response)"
        if (choices.length() == 0) return "(No choice returned by OpenAI)"
        return choices.getJSONObject(0)
            .optJSONObject("message")
            ?.optString("content", "")
            ?.trim()
            .orEmpty()
            .ifEmpty { "(Empty response)" }
    }

    private fun postJson(
        url: URL,
        jsonBody: String,
        extraHeaders: Map<String, String>
    ): Pair<Int, String> {
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 20000
            readTimeout = 45000
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=UTF-8")
            extraHeaders.forEach { (k, v) -> setRequestProperty(k, v) }
        }
        return try {
            OutputStreamWriter(conn.outputStream, StandardCharsets.UTF_8).use { writer ->
                writer.write(jsonBody)
                writer.flush()
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val responseText = stream?.use { s ->
                BufferedReader(InputStreamReader(s, StandardCharsets.UTF_8)).readText()
            }.orEmpty()
            code to responseText
        } finally {
            conn.disconnect()
        }
    }
}
