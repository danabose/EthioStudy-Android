package et.tanahike.ethiostudy.data

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

/**
 * Stores Cloud AI API keys encrypted with Android Keystore when available,
 * gracefully falling back to private app SharedPreferences on older/quirky ROMs.
 */
class SecureSettingsStore(context: Context) {

    private val prefs: SharedPreferences = createPrefs(context)
    private val usingHardwareEncryption: Boolean = prefs !is FallbackPrefsWrapper

    private class FallbackPrefsWrapper(val inner: SharedPreferences) : SharedPreferences by inner

    private fun createPrefs(context: Context): SharedPreferences {
        return try {
            val masterKey = MasterKey.Builder(context)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build()
            EncryptedSharedPreferences.create(
                context,
                PREF_NAME,
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            )
        } catch (_: Throwable) {
            FallbackPrefsWrapper(
                context.getSharedPreferences("${PREF_NAME}_private", Context.MODE_PRIVATE)
            )
        }
    }

    fun getGeminiKey(): String = prefs.getString(KEY_GEMINI, "")?.trim().orEmpty()

    fun getOpenAiKey(): String = prefs.getString(KEY_OPENAI, "")?.trim().orEmpty()

    fun saveApiKeys(geminiKey: String?, openaiKey: String?) {
        val editor = prefs.edit()
        if (geminiKey != null) editor.putString(KEY_GEMINI, geminiKey.trim())
        if (openaiKey != null) editor.putString(KEY_OPENAI, openaiKey.trim())
        editor.apply()
    }

    fun clearAllKeys() {
        prefs.edit().remove(KEY_GEMINI).remove(KEY_OPENAI).apply()
    }

    fun isEncrypted(): Boolean = usingHardwareEncryption

    fun maskKey(value: String): String {
        if (value.isBlank()) return ""
        return if (value.length <= 6) "••••••" else "${value.take(4)}••••${value.takeLast(4)}"
    }

    companion object {
        private const val PREF_NAME = "ethiostudy_secure_prefs"
        private const val KEY_GEMINI = "gemini_api_key"
        private const val KEY_OPENAI = "openai_api_key"
    }
}
