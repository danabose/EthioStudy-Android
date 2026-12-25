# Keep JavaScript bridge methods exposed to the offline WebView UI
-keepattributes JavascriptInterface
-keepclassmembers class et.tanahike.ethiostudy.bridge.EthioNativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}

# Keep PDFBox Android resources & font classes if minification is enabled later
-keep class com.tom_roush.pdfbox.** { *; }
-dontwarn com.tom_roush.pdfbox.**
-dontwarn org.bouncycastle.**

# Keep modular llama.cpp hook package for future GGUF integration
-keep class et.tanahike.ethiostudy.ai.** { *; }
-keep class com.rnllama.** { *; }

# Keep Tink / EncryptedSharedPreferences classes
-keep class androidx.security.** { *; }
-keep class com.google.crypto.tink.** { *; }
-dontwarn com.google.errorprone.annotations.**
