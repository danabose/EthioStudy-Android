# EthioStudy Pro — Android

Offline-first Android study companion built in **Kotlin + Gradle** with a zero-CDN **Crayon Capital Sketchbook** hybrid WebView UI (`app/src/main/assets/www/`).

- **Author:** Daniel Aschalew, Tanahike School, Ethiopia
- **Package Name:** `et.tanahike.ethiostudy`
- **Version:** `1.6.0` (`versionCode 16`)
- **Android SDK:** `minSdk 26` (Android 8.0) • `targetSdk 35` / `compileSdk 35`
- **Official Website:** [etyostudyal.ai.studio](https://etyostudyal.ai.studio)

## Key Features

- **100% Offline-First (Zero CDN):** Runs smoothly in Airplane Mode on 3–4 GB RAM phones.
- **On-Device PDF / TXT / MD Indexing:** Pick local files via Android Storage Access Framework (no broad storage permissions). Real page-by-page PDF text extraction via `pdfbox-android` stored in local SQLite (`books`, `page_chunks`, `notes`, `visuals`, `quizzes`, `chat_messages`, `settings`).
- **BM25 Search + `[p.X]` Proof Citations:** Okapi BM25 ranking supporting English, Amharic (`አማርኛ`), Afaan Oromo, Tigrigna (`ትግርኛ`), Somali, and more. Tap any `[p.X]` badge to verify the exact textbook page.
- **Modular Offline LLM Hook:** Clean `LocalLlmEngine` / `LlamaCppEngineAdapter` interface ready to plug in quantized Hakim GGUF models (`0.5B` / `0.6B` / `1.5B` / `3B`) via `llama.cpp` later without breaking the APK build.
- **Optional Online Cloud AI:** Bring your own Google Gemini or OpenAI API key, stored safely with `EncryptedSharedPreferences` (Android Keystore).
- **Agentic Study Helper (`Agentic: ON/OFF`):** Mobile-safe shortcuts (open files, calculator, interactive Visual HTML, YouTube search intent) with mandatory user confirmation before opening external apps, exporting, deleting files, or resetting the database.
- **Studio Suite:** ESSLCE A–D quiz generator, study guide builder, interactive Canvas 2D/SVG Visual HTML viewer (sandboxed `iframe` without `allow-same-origin`), DEG/RAD scientific calculator (safe recursive-descent parser), pinned notes, and `.md` share/export sheet.
- **8 Selectable Themes:** Crayon Sketchbook (default), EthioStudy Classic, Instagram, Facebook, WhatsApp, ChatGPT Dark, Online Dark, and YouTube Dark.

## How to Trigger the APK Build on GitHub Actions

1. Push any commit to the `main` branch, **or**
2. Open your repository on GitHub → **Actions** tab → select **Build EthioStudy Pro APK** → click **Run workflow** (`workflow_dispatch`).

## Where to Download the APK & SHA-256

1. Open the finished green run under **Actions** → **Build EthioStudy Pro APK**.
2. Scroll to **Artifacts** and download:
   - `EthioStudy-Pro-debug-apk` (always built)
   - `EthioStudy-Pro-release-apk` (built automatically when signing secrets are configured)
3. Copy the **SHA-256** checksum printed directly in the run's **Summary** tab and paste it into the **Verify Download** section of `etyostudyal.ai.studio`.

## Adding Release Signing Secrets (Optional)

In your GitHub repository go to **Settings → Secrets and variables → Actions → New repository secret** and add all 4 secrets:

| Secret Name | Value |
| --- | --- |
| `KEYSTORE_BASE64` | Base64-encoded `.jks` / `.keystore` file (`base64 -w0 release.keystore`) |
| `KEYSTORE_PASSWORD` | Keystore password |
| `KEY_ALIAS` | Key alias inside the keystore |
| `KEY_PASSWORD` | Private key password |

Once all four secrets are set, the workflow automatically decodes the keystore and builds a signed `EthioStudy-Pro-release.apk`.

## Testing in Airplane Mode

1. Install the downloaded APK on any Android 8.0+ phone (enable *Install unknown apps* if prompted).
2. Turn **Airplane Mode ON** (Wi-Fi and mobile data OFF).
3. Launch **EthioStudy Pro** — the starter Ethiopian Grade 9–12 sample notes load immediately from SQLite.
4. Test asking *"Rutherford atomic model"* or *"photosynthesis"* in **Chat**, tap any **`[p.2]`** / **`[p.3]`** badge to inspect exact page text, generate an **ESSLCE Quiz** / **Visual HTML** / **Study Guide** in **Studio**, try the **DEG/RAD Scientific Calculator**, and import any local PDF textbook from **Sources → + Add Local File**.

## Replacing the App Icon

Place your custom `icon.png` at `assets/icon.png` and regenerate all launcher densities, round icons, adaptive icon foregrounds, Android 12+ splash icon, and Web UI badge icon:

```bash
python3 scripts/generate_icons.py assets/icon.png
```
