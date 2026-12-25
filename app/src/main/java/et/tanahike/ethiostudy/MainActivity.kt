package et.tanahike.ethiostudy

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.webkit.ConsoleMessage
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.lifecycleScope
import androidx.webkit.WebViewAssetLoader
import et.tanahike.ethiostudy.bridge.EthioNativeBridge
import et.tanahike.ethiostudy.pdf.DocumentExtractor
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.json.JSONObject

class MainActivity : AppCompatActivity() {

    private lateinit var rootContainer: FrameLayout
    private lateinit var webView: WebView
    private lateinit var splashOverlay: LinearLayout
    private lateinit var assetLoader: WebViewAssetLoader
    private var pendingMarkdownContent: String? = null
    private var splashDismissed = false

    private val openDocLauncher = registerForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri: Uri? ->
        if (uri != null) {
            handleSelectedDocument(uri)
        }
    }

    private val saveDocLauncher = registerForActivityResult(
        ActivityResultContracts.CreateDocument("text/markdown")
    ) { uri: Uri? ->
        val content = pendingMarkdownContent
        pendingMarkdownContent = null
        if (uri != null && content != null) {
            lifecycleScope.launch(Dispatchers.IO) {
                try {
                    contentResolver.openOutputStream(uri)?.use { out ->
                        out.write(content.toByteArray(Charsets.UTF_8))
                        out.flush()
                    }
                    runOnUiThread {
                        Toast.makeText(this@MainActivity, "Saved Markdown notes!", Toast.LENGTH_SHORT).show()
                    }
                } catch (t: Throwable) {
                    runOnUiThread {
                        Toast.makeText(this@MainActivity, "Save failed: ${t.message}", Toast.LENGTH_LONG).show()
                    }
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)

        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.parseColor("#f7f0df")
        window.navigationBarColor = Color.parseColor("#fffdf7")

        setContentView(R.layout.activity_main)
        rootContainer = findViewById(R.id.root_container)
        webView = findViewById(R.id.web_view)
        splashOverlay = findViewById(R.id.splash_overlay)

        applyEdgeInsets()

        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        val app = application as EthioStudyApp
        val bridge = EthioNativeBridge(
            activity = this,
            app = app,
            ioScope = lifecycleScope,
            emitEvent = ::emitJsEvent
        )

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = false
            allowFileAccess = false
            allowContentAccess = false
            builtInZoomControls = false
            displayZoomControls = false
            useWideViewPort = true
            loadWithOverviewMode = true
            cacheMode = WebSettings.LOAD_NO_CACHE
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            mediaPlaybackRequiresUserGesture = true
            textZoom = 100
        }

        webView.addJavascriptInterface(bridge, "EthioNative")
        webView.setBackgroundColor(Color.parseColor("#f7f0df"))

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                return assetLoader.shouldInterceptRequest(request.url)
            }

            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean {
                val url = request.url.toString()
                if (url.startsWith(LOCAL_ORIGIN)) return false
                // Route external clicks through JS confirmation dialog instead of navigating WebView away
                emitJsEvent("onExternalLinkRequested", JSONObject().put("url", url).toString())
                return true
            }

            override fun onPageFinished(view: WebView, url: String) {
                super.onPageFinished(view, url)
                dismissSplash()
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(consoleMessage: ConsoleMessage): Boolean {
                return true
            }
        }

        // Safety timeout so splash never sticks even if a slow device delays onPageFinished
        rootContainer.postDelayed({ dismissSplash() }, 2500L)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                webView.evaluateJavascript(
                    "(function(){ return window.EthioApp && typeof window.EthioApp.handleBack === 'function' ? window.EthioApp.handleBack() : false; })();"
                ) { result ->
                    if (result != "true") {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                        isEnabled = true
                    }
                }
            }
        })

        webView.loadUrl(APP_URL)
    }

    private fun applyEdgeInsets() {
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, windowInsets ->
            val systemBars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars())
            val ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime())
            val bottom = maxOf(systemBars.bottom, ime.bottom)
            view.setPadding(systemBars.left, systemBars.top, systemBars.right, bottom)
            windowInsets
        }
    }

    private fun dismissSplash() {
        if (splashDismissed) return
        splashDismissed = true
        splashOverlay.animate()
            .alpha(0f)
            .setDuration(240L)
            .withEndAction {
                splashOverlay.visibility = View.GONE
            }
            .start()
    }

    fun launchDocumentPicker() {
        try {
            openDocLauncher.launch(
                arrayOf(
                    "application/pdf",
                    "text/plain",
                    "text/markdown",
                    "text/*"
                )
            )
        } catch (_: Throwable) {
            Toast.makeText(this, "No file picker found on device.", Toast.LENGTH_SHORT).show()
        }
    }

    fun launchSaveMarkdown(filename: String, content: String) {
        pendingMarkdownContent = content
        try {
            saveDocLauncher.launch(filename)
        } catch (_: Throwable) {
            pendingMarkdownContent = null
            Toast.makeText(this, "No save location picker found.", Toast.LENGTH_SHORT).show()
        }
    }

    private fun handleSelectedDocument(uri: Uri) {
        runCatching {
            contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        val app = application as EthioStudyApp
        lifecycleScope.launch(Dispatchers.IO) {
            try {
                emitJsEvent(
                    "onImportProgress",
                    JSONObject().put("percent", 2).put("message", "Preparing file...").put("done", false).toString()
                )
                val bookJson = DocumentExtractor.importFromUri(this@MainActivity, app.database, uri) { pct, msg ->
                    emitJsEvent(
                        "onImportProgress",
                        JSONObject().put("percent", pct).put("message", msg).put("done", false).toString()
                    )
                }
                emitJsEvent(
                    "onImportComplete",
                    JSONObject().put("ok", true).put("book", bookJson).toString()
                )
            } catch (t: Throwable) {
                emitJsEvent(
                    "onImportComplete",
                    JSONObject().put("ok", false).put("error", t.message ?: "Failed to index file.").toString()
                )
            }
        }
    }

    private fun emitJsEvent(eventName: String, jsonPayload: String) {
        val quoted = JSONObject.quote(jsonPayload)
        runOnUiThread {
            if (!isDestroyed && !isFinishing) {
                webView.evaluateJavascript(
                    "window.EthioApp && typeof window.EthioApp.$eventName === 'function' && window.EthioApp.$eventName(JSON.parse($quoted));",
                    null
                )
            }
        }
    }

    override fun onDestroy() {
        webView.stopLoading()
        webView.removeJavascriptInterface("EthioNative")
        webView.destroy()
        super.onDestroy()
    }

    companion object {
        private const val LOCAL_ORIGIN = "https://appassets.androidplatform.net/"
        private const val APP_URL = "https://appassets.androidplatform.net/assets/www/index.html"
    }
}
