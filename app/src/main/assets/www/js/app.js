/* EthioStudy Pro — Main Hybrid Controller (Kotlin EthioNative Bridge + Crayon Capital UI) */
(function () {
  "use strict";

  const { THEMES, LANGUAGES, escapeHtml, renderFormattedMarkdown, evalScientific } = window.EthioData;
  const Engine = window.EthioOfflineEngine;

  const hasNative = typeof window.EthioNative !== "undefined" && window.EthioNative !== null;

  /* Safe bridge wrapper with lightweight browser fallback so UI works everywhere */
  const Native = {
    getDeviceInfo() {
      if (hasNative) return JSON.parse(window.EthioNative.getDeviceInfo());
      return {
        appName: "EthioStudy Pro",
        versionName: "1.6.0",
        versionCode: 16,
        ramGB: "4.0",
        ramMB: 4096,
        keystoreEncrypted: true,
        ggufLinked: false,
        online: navigator.onLine,
      };
    },
    checkConnectivity() {
      if (hasNative) return JSON.parse(window.EthioNative.checkConnectivity());
      return { online: navigator.onLine, transport: navigator.onLine ? "Browser" : "offline" };
    },
    pickSourceFile() {
      if (hasNative) window.EthioNative.pickSourceFile();
      else showToast("Android SAF file picker runs on device APK.");
    },
    getBooks() {
      return hasNative ? JSON.parse(window.EthioNative.getBooks()) : state.books;
    },
    getTotalPages() {
      return hasNative
        ? window.EthioNative.getTotalIndexedPages()
        : state.books.filter((b) => b.checked).reduce((a, b) => a + (b.pageCount || 0), 0);
    },
    setBookChecked(id, checked) {
      if (hasNative) window.EthioNative.setBookChecked(id, checked);
    },
    deleteBook(id) {
      if (hasNative) window.EthioNative.deleteBook(id);
    },
    getBookPage(bookId, pageNum) {
      if (hasNative) return JSON.parse(window.EthioNative.getBookPage(bookId, pageNum));
      return { bookId, bookTitle: "Sample Notes", pageCount: 3, pageNum, content: "Open on Android APK for real SQLite page proof." };
    },
    searchPages(query, limit) {
      if (hasNative) return JSON.parse(window.EthioNative.searchPages(query, limit));
      return { query, totalCheckedChunks: 0, totalCheckedPages: 0, hits: [] };
    },
    getLocalModels() {
      return hasNative ? JSON.parse(window.EthioNative.getLocalModels()) : [];
    },
    getMessages() {
      return hasNative ? JSON.parse(window.EthioNative.getMessages()) : [];
    },
    saveMessage(msg) {
      if (hasNative) window.EthioNative.saveMessage(JSON.stringify(msg));
    },
    clearMessages() {
      if (hasNative) window.EthioNative.clearMessages();
    },
    getNotes() {
      return hasNative ? JSON.parse(window.EthioNative.getNotes()) : [];
    },
    saveNote(note) {
      if (hasNative) window.EthioNative.saveNote(JSON.stringify(note));
    },
    deleteNote(id) {
      if (hasNative) window.EthioNative.deleteNote(id);
    },
    getVisuals() {
      return hasNative ? JSON.parse(window.EthioNative.getVisuals()) : [];
    },
    saveVisual(vis) {
      if (hasNative) window.EthioNative.saveVisual(JSON.stringify(vis));
    },
    getQuizzes() {
      return hasNative ? JSON.parse(window.EthioNative.getQuizzes()) : [];
    },
    saveQuiz(q) {
      if (hasNative) window.EthioNative.saveQuiz(JSON.stringify(q));
    },
    deleteQuiz(id) {
      if (hasNative) window.EthioNative.deleteQuiz(id);
    },
    getSettings() {
      return hasNative ? JSON.parse(window.EthioNative.getSettings()) : {};
    },
    saveSetting(key, val) {
      if (hasNative) window.EthioNative.saveSetting(key, String(val));
    },
    getApiKeyStatus() {
      if (hasNative) return JSON.parse(window.EthioNative.getApiKeyStatus());
      return { hasGemini: false, geminiMasked: "", hasOpenai: false, openaiMasked: "", encrypted: true };
    },
    saveApiKeys(g, o) {
      if (hasNative) return JSON.parse(window.EthioNative.saveApiKeys(g, o));
      return { hasGemini: g && g !== "__KEEP__", hasOpenai: o && o !== "__KEEP__", encrypted: true };
    },
    clearApiKeys() {
      if (hasNative) return JSON.parse(window.EthioNative.clearApiKeys());
      return { hasGemini: false, hasOpenai: false, encrypted: true };
    },
    callCloudAi(requestId, provider, model, sysPrompt, userPrompt, maxTokens) {
      if (hasNative) {
        window.EthioNative.callCloudAi(requestId, provider, model, sysPrompt, userPrompt, maxTokens);
      } else {
        setTimeout(() => {
          window.EthioApp.onCloudAiResult({ requestId, ok: false, error: "Cloud AI requires the native Android APK bridge." });
        }, 200);
      }
    },
    exportMarkdown(filename, content) {
      if (hasNative) window.EthioNative.exportMarkdown(filename, content);
      else showToast("Export .md sheet opens on Android.");
    },
    saveMarkdownToDevice(filename, content) {
      if (hasNative) window.EthioNative.saveMarkdownToDevice(filename, content);
      else showToast("Save .md picker opens on Android.");
    },
    openExternalUrl(url) {
      if (hasNative) window.EthioNative.openExternalUrl(url);
      else window.open(url, "_blank", "noopener");
    },
    copyText(text) {
      if (hasNative) window.EthioNative.copyText(text);
      else if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => showToast("Copied!"));
      else showToast("Copied!");
    },
    resetDatabase() {
      if (hasNative) window.EthioNative.resetDatabase();
    },
  };

  /* App State */
  const state = {
    activeTab: "chat",
    runMode: "offline",
    agenticMode: false,
    themeKey: "notebooklm",
    offlineTheme: "notebooklm",
    language: LANGUAGES[0],
    onlineProvider: "gemini",
    geminiModel: "gemini-2.5-flash",
    openaiModel: "gpt-4o-mini",
    deviceInfo: {},
    keyStatus: {},
    books: [],
    models: [],
    messages: [],
    notes: [],
    quizzes: [],
    busy: false,
    calcDeg: true,
    calcOut: "",
    activeProof: null,
    activeVisual: null,
    pendingCloud: {},
    confirmCallback: null,
    settingsOverlayOpen: false,
  };

  const $ = (id) => document.getElementById(id);

  let toastTimer = null;
  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2500);
  }

  /* Confirmation Modal (used for Agentic actions, external apps, deletes, exports, reset DB) */
  function askConfirm(title, message, okLabel, onConfirm) {
    $("confirm-title").textContent = title;
    $("confirm-message").textContent = message;
    $("confirm-ok").textContent = okLabel || "Confirm";
    state.confirmCallback = onConfirm;
    $("modal-confirm").classList.remove("hidden");
  }

  function closeModal(id) {
    const el = $(id);
    if (el) el.classList.add("hidden");
    if (id === "modal-confirm") state.confirmCallback = null;
    if (id === "modal-visual") $("visual-iframe").srcdoc = "";
  }

  function setTab(tabName) {
    state.activeTab = tabName;
    const wide = window.innerWidth >= 960;

    if (wide && tabName === "settings") {
      state.settingsOverlayOpen = true;
      $("panel-settings").classList.add("overlay-open");
      return;
    }

    state.settingsOverlayOpen = false;
    $("panel-settings").classList.remove("overlay-open");

    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    const target = $("panel-" + tabName);
    if (target) target.classList.add("active");

    document.querySelectorAll(".nav-tab").forEach((t) => {
      t.classList.toggle("active", t.dataset.tab === tabName);
    });
  }

  function applyTheme(key) {
    state.themeKey = THEMES.some((t) => t.id === key) ? key : "notebooklm";
    document.documentElement.setAttribute("data-theme", state.themeKey);
    Native.saveSetting("themeKey", state.themeKey);
    renderThemesGrid();
  }

  function applyLanguage(lang) {
    state.language = LANGUAGES.includes(lang) ? lang : LANGUAGES[0];
    Native.saveSetting("language", state.language);
    $("header-lang-select").value = state.language;
    const shortTag = state.language.startsWith("Auto") ? "AUTO" : state.language.split(" ")[0].toUpperCase();
    $("chat-lang-tag").textContent = shortTag;
    $("chat-input").placeholder = state.language.startsWith("Auto")
      ? "Ask in English, አማርኛ, Afaan Oromo, or ትግርኛ..."
      : `Ask in ${state.language.split(" ")[0]}...`;
    renderLanguagesGrid();
  }

  function updateModeUI() {
    const isOnline = state.runMode === "online";
    $("btn-mode-offline").classList.toggle("active", !isOnline);
    $("btn-mode-online").classList.toggle("active", isOnline);
    $("online-panel").classList.toggle("hidden", !isOnline);
    $("offline-models-list").classList.toggle("hidden", isOnline);
    $("mode-dot").classList.toggle("online", isOnline);

    const mp = $("mode-pill");
    if (isOnline) {
      const mName = state.onlineProvider === "gemini" ? state.geminiModel : state.openaiModel;
      mp.textContent = `ONLINE: ${mName}`;
      mp.className = "pill-badge pill-blue";
      $("chat-status-label").textContent = `🌐 Cloud Mode • ${mName}`;
      $("engine-status-text").textContent = "Online Cloud Ready";
    } else {
      mp.textContent = "OFFLINE: BM25 • Fast";
      mp.className = "pill-badge pill-green";
      $("chat-status-label").textContent = "⚡ Lightning Mode • BM25 + [p.X] Proof";
      $("engine-status-text").textContent = "BM25 On-Device Ready ($0)";
    }

    $("btn-provider-gemini").classList.toggle("active", state.onlineProvider === "gemini");
    $("btn-provider-openai").classList.toggle("active", state.onlineProvider === "openai");

    // Agentic badges
    const agLabel = `Agentic: ${state.agenticMode ? "ON" : "OFF"}`;
    const agBtn = $("agentic-toggle");
    agBtn.textContent = agLabel;
    agBtn.classList.toggle("on", state.agenticMode);
    const cab = $("chat-agentic-badge");
    cab.textContent = agLabel;
    cab.className = state.agenticMode ? "mini-pill pill-purple" : "mini-pill pill-green";

    // Pages count
    const totalPages = Native.getTotalPages();
    $("pages-pill").textContent = `${totalPages} Page${totalPages === 1 ? "" : "s"}`;

    // Key status
    const ks = state.keyStatus || {};
    const hasActiveKey = state.onlineProvider === "gemini" ? ks.hasGemini : ks.hasOpenai;
    $("online-key-status").textContent = hasActiveKey
      ? `Key saved (${state.onlineProvider === "gemini" ? ks.geminiMasked : ks.openaiMasked})`
      : `No ${state.onlineProvider === "gemini" ? "Gemini" : "OpenAI"} key yet`;
    $("keystore-pill").textContent = ks.encrypted ? "Keystore Encrypted" : "Private Storage";
  }

  function renderModels() {
    const host = $("offline-models-list");
    host.innerHTML = "";
    const models = state.models || [];
    if (!models.length) {
      const p = document.createElement("div");
      p.className = "muted-small";
      p.textContent = "On-device BM25 search is active ($0). Modular llama.cpp GGUF slots ready.";
      host.appendChild(p);
      return;
    }

    const head = document.createElement("div");
    head.className = "sub-label";
    head.textContent = `Modular GGUF Slots (RAM: ${state.deviceInfo.ramGB || "?"} GB)`;
    host.appendChild(head);

    models.forEach((m) => {
      const row = document.createElement("div");
      row.className = "model-row";

      const info = document.createElement("div");
      info.style.flex = "1";
      info.style.minWidth = "0";
      const nm = document.createElement("div");
      nm.className = "model-name";
      nm.textContent = m.name;
      const meta = document.createElement("div");
      meta.className = "model-meta";
      const ramLevel = m.ramSafety ? m.ramSafety.level : "ok";
      meta.textContent = `${m.sizeLabel} • ${ramLevel === "block" ? "Needs more RAM" : "GGUF Hook Ready"}`;
      info.appendChild(nm);
      info.appendChild(meta);

      const badge = document.createElement("span");
      badge.className = "mini-pill " + (ramLevel === "block" ? "pill-red" : ramLevel === "warn" ? "pill-gold" : "pill-green");
      badge.textContent = ramLevel === "block" ? "Too Large" : "Hook";
      badge.title = m.ramSafety ? m.ramSafety.message : "";
      row.appendChild(info);
      row.appendChild(badge);
      host.appendChild(row);
    });
  }

  function renderBooks() {
    state.books = Native.getBooks();
    $("books-count-badge").textContent = String(state.books.length);
    $("pages-pill").textContent = `${Native.getTotalPages()} Page${Native.getTotalPages() === 1 ? "" : "s"}`;

    const list = $("books-list");
    list.innerHTML = "";
    if (!state.books.length) {
      const empty = document.createElement("div");
      empty.className = "muted-small center";
      empty.textContent = "No books indexed yet. Tap + Add Local File above!";
      list.appendChild(empty);
      return;
    }

    state.books.forEach((book) => {
      const item = document.createElement("div");
      item.className = "book-item";

      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "book-check";
      cb.checked = !!book.checked;
      cb.addEventListener("change", () => {
        Native.setBookChecked(book.id, cb.checked);
        book.checked = cb.checked;
        $("pages-pill").textContent = `${Native.getTotalPages()} Page${Native.getTotalPages() === 1 ? "" : "s"}`;
      });

      const info = document.createElement("div");
      info.className = "book-info";
      const t = document.createElement("div");
      t.className = "book-title";
      t.textContent = book.title;
      const m = document.createElement("div");
      m.className = "book-meta";
      const kb = book.sizeBytes ? `${Math.max(1, Math.round(book.sizeBytes / 1024))} KB • ` : "";
      const kind = (book.mimeType || "").includes("pdf") ? "PDF" : "NOTE";
      m.textContent = `${kind} • ${book.pageCount} page(s) • ${kb}Tap to read`;
      info.appendChild(t);
      info.appendChild(m);
      info.addEventListener("click", () => openPageProof(1, { bookId: book.id, bookTitle: book.title }, ""));

      const del = document.createElement("button");
      del.type = "button";
      del.className = "btn-icon-del";
      del.textContent = "×";
      del.setAttribute("aria-label", `Delete ${book.title}`);
      del.addEventListener("click", () => {
        askConfirm(
          "Delete Indexed Book?",
          `Remove "${book.title}" and all ${book.pageCount} indexed page(s) from local SQLite?`,
          "Delete",
          () => {
            Native.deleteBook(book.id);
            renderBooks();
            showToast("Book removed from index.");
          }
        );
      });

      item.appendChild(cb);
      item.appendChild(info);
      item.appendChild(del);
      list.appendChild(item);
    });
  }

  function renderMessages() {
    const box = $("chat-messages");
    box.innerHTML = "";

    state.messages.forEach((m) => {
      const card = document.createElement("div");
      card.className = "msg-card " + (m.role === "user" ? "msg-user" : "msg-ai");

      if (m.role === "ai") {
        if (!m.text) {
          const cur = document.createElement("span");
          cur.className = "typing-cursor";
          cur.textContent = "Thinking ▍";
          card.appendChild(cur);
        } else {
          const mdDom = renderFormattedMarkdown(m.text, m.citations || [], (pageNum, cit) => {
            openPageProof(pageNum, cit, m.queryHint || "");
          });
          card.appendChild(mdDom);
        }

        if (m.visualHtml) {
          const cta = document.createElement("div");
          cta.className = "visual-preview-cta";
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "btn-crayon btn-purple btn-xs";
          btn.textContent = "📊 Open Interactive Visual HTML";
          btn.addEventListener("click", () => openVisualModal(m.visualTitle || "Study Visual", m.visualHtml));
          cta.appendChild(btn);
          card.appendChild(cta);
        }
      } else {
        card.textContent = m.text;
      }

      const actions = document.createElement("div");
      actions.className = "msg-actions";

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "btn-crayon btn-cream btn-xs";
      copyBtn.textContent = "Copy";
      copyBtn.addEventListener("click", () => Native.copyText(m.visualHtml || m.text || ""));
      actions.appendChild(copyBtn);

      if (m.role === "ai" && m.text) {
        const pinBtn = document.createElement("button");
        pinBtn.type = "button";
        pinBtn.className = "btn-crayon btn-gold btn-xs";
        pinBtn.textContent = "+ Pin";
        pinBtn.addEventListener("click", () => {
          const title = m.visualTitle || (m.text.match(/^###\s+(.+)$/m)?.[1] || "Pinned Study Note").replace(/\*/g, "").slice(0, 48);
          addNote(title, m.visualHtml || m.text, !!m.visualHtml);
        });
        actions.appendChild(pinBtn);
      }

      if (m.meta) {
        const meta = document.createElement("span");
        meta.className = "msg-meta";
        meta.textContent = m.meta;
        actions.appendChild(meta);
      }

      card.appendChild(actions);
      box.appendChild(card);
    });

    box.scrollTop = box.scrollHeight;
  }

  function renderNotesAndQuizzes() {
    state.notes = Native.getNotes();
    $("notes-count-badge").textContent = String(state.notes.length);
    const nList = $("notes-list");
    nList.innerHTML = "";
    if (!state.notes.length) {
      nList.innerHTML = `<div class="muted-small center">Tap <strong>+ Pin</strong> on any answer, visual, or calculation to save it here.</div>`;
    } else {
      state.notes.forEach((n) => {
        const card = document.createElement("div");
        card.className = "note-card";

        const head = document.createElement("div");
        head.className = "card-head-row";
        const t = document.createElement("div");
        t.className = "note-title";
        t.textContent = n.title;
        const btns = document.createElement("div");
        btns.className = "btn-inline-group";
        const cp = document.createElement("button");
        cp.type = "button";
        cp.className = "btn-crayon btn-cream btn-xs";
        cp.textContent = "Copy";
        cp.addEventListener("click", () => Native.copyText(n.content));
        const dx = document.createElement("button");
        dx.type = "button";
        dx.className = "btn-crayon btn-red btn-xs";
        dx.textContent = "×";
        dx.addEventListener("click", () => {
          askConfirm("Delete Note?", `Remove "${n.title}" from pinned notes?`, "Delete", () => {
            Native.deleteNote(n.id);
            renderNotesAndQuizzes();
          });
        });
        btns.appendChild(cp);
        btns.appendChild(dx);
        head.appendChild(t);
        head.appendChild(btns);
        card.appendChild(head);

        if (n.isVisual) {
          const ov = document.createElement("button");
          ov.type = "button";
          ov.className = "btn-crayon btn-purple btn-xs";
          ov.textContent = "📊 Open Visual HTML";
          ov.addEventListener("click", () => openVisualModal(n.title, n.content));
          card.appendChild(ov);
        } else {
          const body = document.createElement("div");
          body.className = "note-body";
          body.appendChild(renderFormattedMarkdown(n.content, [], openPageProof));
          card.appendChild(body);
        }
        nList.appendChild(card);
      });
    }

    state.quizzes = Native.getQuizzes();
    $("quizzes-count-badge").textContent = String(state.quizzes.length);
    const qList = $("quizzes-list");
    qList.innerHTML = "";
    if (!state.quizzes.length) {
      qList.innerHTML = `<div class="muted-small center">Generated ESSLCE quizzes save here automatically.</div>`;
    } else {
      state.quizzes.forEach((q) => {
        const card = document.createElement("div");
        card.className = "note-card";
        const head = document.createElement("div");
        head.className = "card-head-row";
        const t = document.createElement("div");
        t.className = "note-title";
        t.textContent = `Quiz: ${q.topic}`;
        const dx = document.createElement("button");
        dx.type = "button";
        dx.className = "btn-crayon btn-red btn-xs";
        dx.textContent = "×";
        dx.addEventListener("click", () => {
          Native.deleteQuiz(q.id);
          renderNotesAndQuizzes();
        });
        head.appendChild(t);
        head.appendChild(dx);
        card.appendChild(head);
        const body = document.createElement("div");
        body.className = "note-body";
        body.appendChild(renderFormattedMarkdown(q.contentMd, [], openPageProof));
        card.appendChild(body);
        qList.appendChild(card);
      });
    }
  }

  function renderThemesGrid() {
    const grid = $("themes-grid");
    grid.innerHTML = "";
    THEMES.forEach((t) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "theme-chip" + (state.themeKey === t.id ? " active" : "");
      const sw = document.createElement("span");
      sw.className = "theme-swatch";
      sw.style.background = t.swatch;
      const lbl = document.createElement("span");
      lbl.textContent = t.label;
      btn.appendChild(sw);
      btn.appendChild(lbl);
      btn.addEventListener("click", () => {
        applyTheme(t.id);
        if (state.runMode === "offline") {
          state.offlineTheme = t.id;
          Native.saveSetting("offlineTheme", t.id);
        }
      });
      grid.appendChild(btn);
    });
  }

  function renderLanguagesGrid() {
    const select = $("header-lang-select");
    if (!select.options.length) {
      LANGUAGES.forEach((l) => {
        const opt = document.createElement("option");
        opt.value = l;
        opt.textContent = l.startsWith("Auto") ? "Lang: Auto" : l;
        select.appendChild(opt);
      });
      select.value = state.language;
    }

    const grid = $("languages-grid");
    grid.innerHTML = "";
    LANGUAGES.forEach((l) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lang-chip" + (state.language === l ? " active" : "");
      btn.textContent = l;
      btn.addEventListener("click", () => applyLanguage(l));
      grid.appendChild(btn);
    });
  }

  function addNote(title, content, isVisual) {
    const note = {
      id: "n_" + Date.now(),
      title: String(title || "Pinned Note"),
      content: String(content || ""),
      isVisual: !!isVisual,
      createdAt: Date.now(),
    };
    Native.saveNote(note);
    renderNotesAndQuizzes();
    showToast("Pinned to Studio Notes!");
  }

  function buildMarkdownExport() {
    const lines = [
      "# EthioStudy Pro — Exported Study Notes",
      `- **Author:** Daniel Aschalew (Tanahike School, Ethiopia)`,
      `- **Exported:** ${new Date().toISOString().slice(0, 10)}`,
      `- **Website:** etyostudyal.ai.studio`,
      "",
    ];
    state.notes.forEach((n, idx) => {
      lines.push(`## ${idx + 1}. ${n.title}`);
      lines.push(n.isVisual ? "```html\n" + n.content + "\n```" : n.content);
      lines.push("");
    });
    if (state.quizzes.length) {
      lines.push("---", "# Saved Quizzes", "");
      state.quizzes.forEach((q) => {
        lines.push(`## Quiz: ${q.topic}`, q.contentMd, "");
      });
    }
    return lines.join("\n");
  }

  /* Page Proof Modal [p.X] */
  function openPageProof(pageNum, citation, highlightQuery) {
    const bookId = citation && citation.bookId ? citation.bookId : (state.books[0] && state.books[0].id);
    if (!bookId) {
      showToast("No indexed book available.");
      return;
    }
    const data = Native.getBookPage(bookId, Math.max(1, Number(pageNum) || 1));
    state.activeProof = {
      bookId: data.bookId,
      bookTitle: data.bookTitle || "Indexed Book",
      pageNum: data.pageNum || 1,
      pageCount: data.pageCount || 1,
      content: data.content || "(No text stored on this page.)",
      highlightQuery: highlightQuery || "",
    };
    renderProofModal();
    $("modal-page-proof").classList.remove("hidden");
  }

  function renderProofModal() {
    const p = state.activeProof;
    if (!p) return;
    $("proof-title").textContent = p.bookTitle;
    $("proof-subtitle").textContent = `Exact SQLite page text • Page ${p.pageNum} of ${p.pageCount}`;
    $("proof-page-badge").textContent = `p.${p.pageNum}`;
    $("proof-prev").disabled = p.pageNum <= 1;
    $("proof-next").disabled = p.pageNum >= p.pageCount;

    let html = escapeHtml(p.content);
    const terms = (p.highlightQuery.match(/[A-Za-z\u1200-\u137F]{3,}/g) || []).slice(0, 6);
    terms.forEach((t) => {
      const safe = escapeHtml(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      html = html.replace(new RegExp(`(${safe})`, "gi"), "<mark>$1</mark>");
    });
    $("proof-content").innerHTML = html;
  }

  /* Sandboxed Visual HTML Modal */
  function openVisualModal(title, html) {
    state.activeVisual = { title, html };
    $("visual-modal-title").textContent = title || "Interactive Study Visual";
    // sandbox="allow-scripts" (without allow-same-origin) keeps visuals isolated from EthioNative
    $("visual-iframe").srcdoc = html;
    $("modal-visual").classList.remove("hidden");
  }

  /* Agentic Helper Safety Router */
  function tryAgenticIntent(query) {
    if (!state.agenticMode) return false;
    const low = query.toLowerCase();

    if (/^(open|show)\s+(files?|sources?|books?)/.test(low)) {
      setTab("sources");
      showToast("Agentic: Opened Sources");
      return true;
    }
    if (/^(open|show)\s+(calc|calculator)/.test(low)) {
      setTab("studio");
      $("calc-card").scrollIntoView({ behavior: "smooth" });
      showToast("Agentic: Opened Scientific Calculator");
      return true;
    }
    if (/^(export|share)\s+(notes|md|markdown)/.test(low)) {
      askConfirm("Agentic Export", "Export your pinned Studio notes as a Markdown (.md) file?", "Export .md", () => {
        Native.exportMarkdown("EthioStudy_Notes.md", buildMarkdownExport());
      });
      return true;
    }
    if (/(youtube|video)\s+(.+)/.test(low)) {
      const term = query.replace(/^.*?(youtube|video)\s+/i, "").trim() || "Ethiopian curriculum";
      const url = "https://www.youtube.com/results?search_query=" + encodeURIComponent(term);
      askConfirm("Open External App (YouTube)?", `Agentic Helper wants to open YouTube search for:\n"${term}"`, "Open YouTube", () => {
        Native.openExternalUrl(url);
      });
      return true;
    }
    return false;
  }

  /* Send Chat Message (Offline BM25 or Online Cloud AI) */
  function sendChat(overridePrompt, modeHint) {
    const input = $("chat-input");
    const q = (overridePrompt != null ? overridePrompt : input.value).trim();
    if (!q || state.busy) return;
    if (overridePrompt == null) input.value = "";

    if (window.innerWidth < 960 && state.activeTab !== "chat") setTab("chat");
    if (!modeHint && tryAgenticIntent(q)) return;

    const userMsg = { id: "u_" + Date.now(), role: "user", text: q, meta: "", createdAt: Date.now() };
    const aiId = "a_" + (Date.now() + 1);
    const aiMsg = { id: aiId, role: "ai", text: "", meta: "", citations: [], createdAt: Date.now() + 1 };
    state.messages.push(userMsg, aiMsg);
    Native.saveMessage(userMsg);
    renderMessages();

    const searchRes = Native.searchPages(q, 5);
    const hits = searchRes.hits || [];
    const totalPages = searchRes.totalCheckedPages || Native.getTotalPages();
    const isVisual = modeHint === "visual" || /\b(visual|chart|diagram|html|infographic|simulate)\b/i.test(q);
    const isQuiz = modeHint === "quiz" || /\b(quiz|mcq|esslce)\b/i.test(q);
    const isGuide = modeHint === "guide" || /\b(study guide|outline|summary guide)\b/i.test(q);

    // Offline Mode ($0 always works in Airplane Mode)
    if (state.runMode === "offline") {
      let result;
      let visHtml = "";
      let visTitle = "";
      if (isVisual) {
        const cleanTopic = q.replace(/create an interactive html visual( bar chart)?( of)?/i, "").trim() || q;
        visHtml = Engine.buildOfflineVisualHtml(cleanTopic, hits, state.books);
        visTitle = cleanTopic.slice(0, 48);
        Native.saveVisual({ id: "v_" + Date.now(), title: visTitle, html: visHtml, sourceQuery: q, createdAt: Date.now() });
        result = {
          text: `### Interactive Visual Ready: ${cleanTopic}\nGenerated 100% offline using Canvas 2D / SVG from your indexed textbook sources. Tap **Open Interactive Visual HTML** below!`,
          citations: hits.slice(0, 3).map((h) => ({ bookId: h.bookId, bookTitle: h.bookTitle, pageNum: h.pageNum })),
          meta: "Offline Visual HTML • Sandboxed",
        };
      } else if (isQuiz) {
        result = Engine.buildOfflineQuiz(q.replace(/create.*?about:/i, "").trim() || q, hits);
        Native.saveQuiz({
          id: "q_" + Date.now(),
          topic: q.slice(0, 42),
          contentMd: result.text,
          sourceRefs: JSON.stringify(result.citations || []),
          createdAt: Date.now(),
        });
        renderNotesAndQuizzes();
      } else if (isGuide) {
        result = Engine.buildOfflineStudyGuide(q.replace(/create.*?on:/i, "").trim() || q, hits);
      } else {
        result = Engine.buildStructuredAnswer(q, hits, state.language, totalPages);
      }

      aiMsg.text = result.text;
      aiMsg.meta = result.meta;
      aiMsg.citations = result.citations || [];
      aiMsg.visualHtml = visHtml;
      aiMsg.visualTitle = visTitle;
      aiMsg.queryHint = q;
      Native.saveMessage(aiMsg);
      renderMessages();
      return;
    }

    // Online Cloud AI Mode
    state.busy = true;
    const reqId = "req_" + Date.now();
    const srcContext = hits.map((h) => `[${h.bookTitle} | p.${h.pageNum}]\n${h.snippet}`).join("\n\n");
    const langRule = state.language.startsWith("Auto")
      ? "Reply in the same language used by the student."
      : `Reply clearly in ${state.language}.`;

    const sysPrompt = isVisual
      ? `Return ONLY a complete self-contained HTML5 document (<!DOCTYPE html>...</html>) with embedded CSS and Canvas/SVG JS visualization. Zero external CDN links. ${langRule}\n\nTextbook context:\n${srcContext}`
      : `You are EthioStudy Pro by Daniel Aschalew (Tanahike School, Ethiopia). ${langRule}\nFormat answers with ### Overview, ### Detailed Explanation, ### Key Takeaways, **bold key terms**, bullet/numbered lists, and preserve [p.X] page citations from the textbook context below:\n\n${srcContext}`;

    state.pendingCloud[reqId] = { aiMsg, query: q, isVisual, isQuiz, hits };
    const model = state.onlineProvider === "gemini" ? state.geminiModel : state.openaiModel;
    Native.callCloudAi(reqId, state.onlineProvider, model, sysPrompt, q, isVisual ? 2200 : 1200);
  }

  /* Build Scientific Calculator Keys */
  function initCalculator() {
    const keys = [
      ["sin(", "cos(", "tan(", "log(", "ln("],
      ["√(", "^", "(", ")", "!"],
      ["asin(", "acos(", "atan(", "π", "E"],
      ["7", "8", "9", "×", "÷"],
      ["4", "5", "6", "+", "-"],
      ["1", "2", "3", "⌫", "%"],
      ["0", ".", "abs(", "C", "="],
    ];
    const grid = $("calc-keys");
    grid.innerHTML = "";
    keys.flat().forEach((k) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "calc-key" + (k === "=" ? " eq" : k === "C" ? " clr" : /[+\-×÷^]/.test(k) ? " op" : "");
      btn.textContent = k;
      btn.addEventListener("click", () => {
        const exprEl = $("calc-expr");
        if (k === "C") {
          exprEl.value = "";
          state.calcOut = "";
          $("calc-result").textContent = "";
        } else if (k === "⌫") {
          exprEl.value = exprEl.value.slice(0, -1);
        } else if (k === "=") {
          try {
            const val = evalScientific(exprEl.value, state.calcDeg);
            state.calcOut = val;
            $("calc-result").textContent = "= " + val;
          } catch (e) {
            state.calcOut = "";
            $("calc-result").textContent = e.message || "Error";
          }
        } else {
          exprEl.value += k;
        }
      });
      grid.appendChild(btn);
    });

    $("btn-calc-deg").addEventListener("click", () => {
      state.calcDeg = !state.calcDeg;
      $("btn-calc-deg").textContent = state.calcDeg ? "DEG" : "RAD";
    });
    $("btn-calc-pin").addEventListener("click", () => {
      const expr = $("calc-expr").value.trim();
      if (!expr || !state.calcOut) {
        showToast("Tap = to evaluate first.");
        return;
      }
      addNote("Calculation", `**Expression:** \`${expr}\`\n**Result (${state.calcDeg ? "DEG" : "RAD"}):** **${state.calcOut}**`, false);
    });
  }

  function refreshConnectivity() {
    const c = Native.checkConnectivity();
    $("settings-net-status").textContent = c.online ? `Online (${c.transport})` : "Offline (Airplane Mode)";
    showToast(c.online ? `Connected via ${c.transport}` : "Offline — using local BM25 mode");
    return c;
  }

  /* Bind DOM Events */
  function bindEvents() {
    // Bottom Tabs
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => setTab(btn.dataset.tab));
    });

    // Header Controls
    $("header-settings-btn").addEventListener("click", () => setTab("settings"));
    $("btn-close-settings-overlay").addEventListener("click", () => {
      state.settingsOverlayOpen = false;
      $("panel-settings").classList.remove("overlay-open");
    });
    $("header-lang-select").addEventListener("change", (e) => applyLanguage(e.target.value));
    $("agentic-toggle").addEventListener("click", toggleAgentic);
    $("chat-agentic-badge").addEventListener("click", toggleAgentic);
    $("mode-pill").addEventListener("click", () => switchRunMode(state.runMode === "offline" ? "online" : "offline"));

    // Sources Mode Switch
    $("btn-mode-offline").addEventListener("click", () => switchRunMode("offline"));
    $("btn-mode-online").addEventListener("click", () => switchRunMode("online"));
    $("btn-provider-gemini").addEventListener("click", () => {
      state.onlineProvider = "gemini";
      Native.saveSetting("onlineProvider", "gemini");
      updateModeUI();
    });
    $("btn-provider-openai").addEventListener("click", () => {
      state.onlineProvider = "openai";
      Native.saveSetting("onlineProvider", "openai");
      updateModeUI();
    });
    $("btn-open-keys").addEventListener("click", () => setTab("settings"));
    $("btn-check-net").addEventListener("click", refreshConnectivity);
    $("btn-settings-check-net").addEventListener("click", refreshConnectivity);
    $("btn-add-file").addEventListener("click", () => Native.pickSourceFile());

    // Chat
    $("btn-send").addEventListener("click", () => sendChat());
    $("chat-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        sendChat();
      }
    });
    $("btn-clear-chat").addEventListener("click", () => {
      askConfirm("Clear Chat History?", "Delete all saved chat messages from local SQLite?", "Clear", () => {
        Native.clearMessages();
        state.messages = [];
        renderMessages();
        showToast("Chat cleared.");
      });
    });

    // Prompt Chips
    $("chip-visual").addEventListener("click", () => {
      const topic = $("studio-topic").value.trim() || "states of matter";
      sendChat(`Create an interactive HTML visual chart of ${topic}`, "visual");
    });
    $("chip-youtube").addEventListener("click", () => {
      const topic = $("studio-topic").value.trim() || "Ethiopian Grade 12 Biology photosynthesis";
      const url = "https://www.youtube.com/results?search_query=" + encodeURIComponent(topic);
      askConfirm("Open YouTube Search?", `Open external YouTube app/browser for:\n"${topic}"`, "Open YouTube", () => {
        Native.openExternalUrl(url);
      });
    });
    $("chip-files").addEventListener("click", () => setTab("sources"));
    $("chip-amharic").addEventListener("click", () => {
      applyLanguage("Amharic (አማርኛ)");
      sendChat("ፎቶሲንተሲስ ምንድን ነው? በአማርኛ አብራራ።");
    });

    // Quick Menu (+)
    $("btn-quick-menu").addEventListener("click", () => $("modal-quick-menu").classList.remove("hidden"));
    document.querySelectorAll("[data-quick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        closeModal("modal-quick-menu");
        const act = btn.dataset.quick;
        if (act === "upload") Native.pickSourceFile();
        else if (act === "quiz") triggerStudio("quiz");
        else if (act === "guide") triggerStudio("guide");
        else if (act === "visual") triggerStudio("visual");
        else if (act === "calc") {
          setTab("studio");
          setTimeout(() => $("calc-card").scrollIntoView({ behavior: "smooth" }), 120);
        } else if (act === "youtube") {
          const term = $("studio-topic").value.trim() || "ESSLCE exam preparation";
          askConfirm("Open YouTube Search?", `Search YouTube externally for "${term}"?`, "Open", () => {
            Native.openExternalUrl("https://www.youtube.com/results?search_query=" + encodeURIComponent(term));
          });
        }
      });
    });

    // Studio Controls
    $("btn-studio-quiz").addEventListener("click", () => triggerStudio("quiz"));
    $("btn-studio-visual").addEventListener("click", () => triggerStudio("visual"));
    $("btn-studio-guide").addEventListener("click", () => triggerStudio("guide"));
    $("btn-studio-calc").addEventListener("click", () => $("calc-card").scrollIntoView({ behavior: "smooth" }));
    $("btn-export-md").addEventListener("click", () => {
      askConfirm("Export Notes (.md)", "Share your pinned notes and saved quizzes as a Markdown file?", "Export", () => {
        Native.exportMarkdown("EthioStudy_Notes.md", buildMarkdownExport());
      });
    });
    $("btn-save-md-device").addEventListener("click", () => {
      askConfirm("Save .md to Device", "Choose a folder on your phone to save EthioStudy_Notes.md?", "Save", () => {
        Native.saveMarkdownToDevice("EthioStudy_Notes.md", buildMarkdownExport());
      });
    });

    // Settings Keys & Reset
    $("btn-save-keys").addEventListener("click", () => {
      const gm = $("gemini-model-input").value.trim() || "gemini-2.5-flash";
      const om = $("openai-model-input").value.trim() || "gpt-4o-mini";
      state.geminiModel = gm;
      state.openaiModel = om;
      Native.saveSetting("geminiModel", gm);
      Native.saveSetting("openaiModel", om);
      const gk = $("gemini-key-input").value.trim() || "__KEEP__";
      const ok = $("openai-key-input").value.trim() || "__KEEP__";
      state.keyStatus = Native.saveApiKeys(gk, ok);
      $("gemini-key-input").value = "";
      $("openai-key-input").value = "";
      updateModeUI();
      showToast("Settings & API keys saved securely!");
    });
    $("btn-clear-keys").addEventListener("click", () => {
      askConfirm("Clear Saved API Keys?", "Remove both Gemini and OpenAI keys from Android Keystore?", "Clear Keys", () => {
        state.keyStatus = Native.clearApiKeys();
        updateModeUI();
        showToast("API keys cleared.");
      });
    });
    $("btn-open-website").addEventListener("click", () => {
      askConfirm("Open External Website?", "Open https://etyostudyal.ai.studio in your browser?", "Open Website", () => {
        Native.openExternalUrl("https://etyostudyal.ai.studio");
      });
    });
    $("btn-reset-db").addEventListener("click", () => {
      askConfirm("Reset Local Database?", "This will erase all imported books, chat history, pinned notes, and quizzes, restoring the starter guide.", "Reset DB", () => {
        Native.resetDatabase();
        loadFromNative();
        showToast("Database reset to clean starter state.");
      });
    });

    // Modal Controls
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });
    $("proof-prev").addEventListener("click", () => {
      if (state.activeProof && state.activeProof.pageNum > 1) {
        openPageProof(state.activeProof.pageNum - 1, state.activeProof, state.activeProof.highlightQuery);
      }
    });
    $("proof-next").addEventListener("click", () => {
      if (state.activeProof && state.activeProof.pageNum < state.activeProof.pageCount) {
        openPageProof(state.activeProof.pageNum + 1, state.activeProof, state.activeProof.highlightQuery);
      }
    });
    $("proof-copy").addEventListener("click", () => {
      if (state.activeProof) Native.copyText(state.activeProof.content);
    });
    $("proof-pin").addEventListener("click", () => {
      if (state.activeProof) {
        addNote(`${state.activeProof.bookTitle} [p.${state.activeProof.pageNum}]`, state.activeProof.content.slice(0, 800), false);
      }
    });

    $("visual-copy-btn").addEventListener("click", () => {
      if (state.activeVisual) Native.copyText(state.activeVisual.html);
    });
    $("visual-pin-btn").addEventListener("click", () => {
      if (state.activeVisual) addNote(state.activeVisual.title, state.activeVisual.html, true);
    });

    $("confirm-cancel").addEventListener("click", () => closeModal("modal-confirm"));
    $("confirm-ok").addEventListener("click", () => {
      const fn = state.confirmCallback;
      closeModal("modal-confirm");
      if (typeof fn === "function") fn();
    });
  }

  function toggleAgentic() {
    state.agenticMode = !state.agenticMode;
    Native.saveSetting("agenticMode", String(state.agenticMode));
    updateModeUI();
    showToast(state.agenticMode ? "Agentic Helper ON (always asks confirmation)" : "Agentic Helper OFF");
  }

  function switchRunMode(next) {
    if (next === "online") {
      if (state.runMode !== "online" && state.themeKey !== "onlinedark") {
        state.offlineTheme = state.themeKey;
        Native.saveSetting("offlineTheme", state.offlineTheme);
      }
      state.runMode = "online";
      applyTheme("onlinedark");
    } else {
      state.runMode = "offline";
      applyTheme(state.offlineTheme || "notebooklm");
    }
    Native.saveSetting("runMode", state.runMode);
    updateModeUI();
  }

  function triggerStudio(kind) {
    const topic = $("studio-topic").value.trim() || "atomic structure";
    if (kind === "quiz") sendChat(`Create 3 Ethiopian Grade 9-12 ESSLCE MCQs (A-D) with Answer Key about: ${topic}`, "quiz");
    else if (kind === "guide") sendChat(`Create a structured Study Guide on: ${topic}`, "guide");
    else if (kind === "visual") sendChat(`Create an interactive HTML visual chart of ${topic}`, "visual");
  }

  function loadFromNative() {
    state.deviceInfo = Native.getDeviceInfo();
    state.keyStatus = Native.getApiKeyStatus();
    state.models = Native.getLocalModels();
    const s = Native.getSettings();

    state.runMode = s.runMode === "online" ? "online" : "offline";
    state.agenticMode = s.agenticMode === "true";
    state.offlineTheme = s.offlineTheme || "notebooklm";
    state.themeKey = s.themeKey || "notebooklm";
    state.language = s.language || LANGUAGES[0];
    state.onlineProvider = s.onlineProvider === "openai" ? "openai" : "gemini";
    state.geminiModel = s.geminiModel || "gemini-2.5-flash";
    state.openaiModel = s.openaiModel || "gpt-4o-mini";

    $("gemini-model-input").value = state.geminiModel;
    $("openai-model-input").value = state.openaiModel;
    $("ram-badge").textContent = `RAM: ${state.deviceInfo.ramGB || "—"} GB`;
    $("settings-ram-status").textContent = `${state.deviceInfo.ramGB || "—"} GB (${state.deviceInfo.ramMB || 0} MB)`;
    $("settings-net-status").textContent = state.deviceInfo.online ? "Online" : "Offline (Airplane Mode)";
    $("settings-gguf-status").textContent = state.deviceInfo.ggufLinked ? "llama.cpp Active" : "Modular Adapter Ready";

    state.messages = Native.getMessages();

    applyTheme(state.themeKey);
    applyLanguage(state.language);
    renderModels();
    renderBooks();
    renderMessages();
    renderNotesAndQuizzes();
    updateModeUI();
  }

  /* Native Kotlin -> JS callbacks */
  window.EthioApp = {
    handleBack() {
      const modals = ["modal-confirm", "modal-quick-menu", "modal-visual", "modal-page-proof"];
      for (const id of modals) {
        if (!$(id).classList.contains("hidden")) {
          closeModal(id);
          return true;
        }
      }
      if (state.settingsOverlayOpen) {
        state.settingsOverlayOpen = false;
        $("panel-settings").classList.remove("overlay-open");
        return true;
      }
      if (window.innerWidth < 960 && state.activeTab !== "chat") {
        setTab("chat");
        return true;
      }
      return false;
    },

    onImportProgress(ev) {
      $("import-progress-box").classList.remove("hidden");
      $("import-progress-bar").style.width = Math.min(100, Math.max(0, ev.percent || 0)) + "%";
      $("import-progress-text").textContent = ev.message || "Indexing...";
    },

    onImportComplete(ev) {
      setTimeout(() => $("import-progress-box").classList.add("hidden"), 900);
      if (ev && ev.ok) {
        renderBooks();
        showToast(`Indexed ${ev.book.title} (${ev.book.pageCount} pages)!`);
      } else {
        showToast((ev && ev.error) || "Import failed.");
      }
    },

    onCloudAiResult(ev) {
      state.busy = false;
      const ctx = state.pendingCloud[ev.requestId];
      if (!ctx) return;
      delete state.pendingCloud[ev.requestId];

      const { aiMsg, query, isVisual, isQuiz, hits } = ctx;
      if (ev.ok) {
        const raw = ev.text || "";
        const vis = isVisual ? Engine.extractHtmlDocument(raw, query) : null;
        aiMsg.text = vis ? `### Interactive Visual Ready\nLive Cloud AI visualization for **${query}** is ready. Tap below to launch it in a sandboxed viewer!` : raw;
        aiMsg.visualHtml = vis || "";
        aiMsg.visualTitle = vis ? query.slice(0, 48) : "";
        aiMsg.citations = (hits || []).slice(0, 4).map((h) => ({ bookId: h.bookId, bookTitle: h.bookTitle, pageNum: h.pageNum }));
        aiMsg.meta = `Online • ${state.onlineProvider === "gemini" ? state.geminiModel : state.openaiModel}`;
        if (vis) {
          Native.saveVisual({ id: "v_" + Date.now(), title: aiMsg.visualTitle, html: vis, sourceQuery: query, createdAt: Date.now() });
        } else if (isQuiz) {
          Native.saveQuiz({ id: "q_" + Date.now(), topic: query.slice(0, 42), contentMd: raw, sourceRefs: "[]", createdAt: Date.now() });
          renderNotesAndQuizzes();
        }
      } else {
        aiMsg.text = `### Online AI Error\n${ev.error || "Request failed."}\n\nTip: Switch back to **Offline AI** to continue studying with zero data cost.`;
        aiMsg.meta = "Online Error";
      }
      Native.saveMessage(aiMsg);
      renderMessages();
    },

    onExternalLinkRequested(ev) {
      if (ev && ev.url) {
        askConfirm("Open External Link?", `Open this link outside EthioStudy Pro?\n${ev.url}`, "Open Link", () => {
          Native.openExternalUrl(ev.url);
        });
      }
    },
  };

  /* Boot */
  initCalculator();
  bindEvents();
  loadFromNative();
  setTab("chat");
})();
