package et.tanahike.ethiostudy

import android.app.Application
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import et.tanahike.ethiostudy.ai.LlamaCppEngineAdapter
import et.tanahike.ethiostudy.ai.LocalLlmEngine
import et.tanahike.ethiostudy.data.AppDatabase
import et.tanahike.ethiostudy.data.SecureSettingsStore

class EthioStudyApp : Application() {

    lateinit var database: AppDatabase
        private set

    lateinit var secureStore: SecureSettingsStore
        private set

    /** Modular hook where llama.cpp / GGUF inference can be attached later. */
    lateinit var localLlmEngine: LocalLlmEngine
        private set

    override fun onCreate() {
        super.onCreate()
        // Required once before PDFBox text extraction works on Android
        runCatching { PDFBoxResourceLoader.init(applicationContext) }
        database = AppDatabase(this)
        secureStore = SecureSettingsStore(this)
        localLlmEngine = LlamaCppEngineAdapter()
    }
}
