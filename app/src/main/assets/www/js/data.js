/* EthioStudy Pro — Themes, Languages, Markdown Renderer, and Safe Scientific Calculator */
(function () {
  "use strict";

  const THEMES = [
    { id: "notebooklm", label: "Crayon Sketchbook", swatch: "#f7f0df", accent: "#1d5fe0", dark: false },
    { id: "classic", label: "EthioStudy Classic", swatch: "#15803d", accent: "#15803d", dark: false },
    { id: "instagram", label: "Instagram", swatch: "#e1306c", accent: "#e1306c", dark: false },
    { id: "facebook", label: "Facebook", swatch: "#1877f2", accent: "#1877f2", dark: false },
    { id: "whatsapp", label: "WhatsApp", swatch: "#008069", accent: "#008069", dark: false },
    { id: "chatgpt", label: "ChatGPT Dark", swatch: "#212121", accent: "#10a37f", dark: true },
    { id: "onlinedark", label: "Online Dark", swatch: "#0b1120", accent: "#38bdf8", dark: true },
    { id: "youtube", label: "YouTube Dark", swatch: "#ff0000", accent: "#ff0000", dark: true },
  ];

  const LANGUAGES = [
    "Auto (Match Question)",
    "Amharic (አማርኛ)",
    "Afaan Oromo",
    "Tigrigna (ትግርኛ)",
    "Somali (Af-Soomaali)",
    "Sidama (Sidaamu Afoo)",
    "Wolaytta",
    "Hadiyya",
    "Afar (Qafar af)",
    "Gurage (Guragigna)",
    "English",
    "Arabic",
    "French",
    "Swahili",
  ];

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function appendInlineNodes(parent, rawText, citations, onCiteClick) {
    const tokenRe = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|\[[^\]]*p\.(\d+)[^\]]*\])/gi;
    let lastIndex = 0;
    let match;

    while ((match = tokenRe.exec(rawText)) !== null) {
      if (match.index > lastIndex) {
        parent.appendChild(document.createTextNode(rawText.slice(lastIndex, match.index)));
      }
      const part = match[0];
      if (part.startsWith("**") && part.endsWith("**")) {
        const strong = document.createElement("strong");
        strong.className = "md-term";
        strong.textContent = part.slice(2, -2);
        parent.appendChild(strong);
      } else if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
        const em = document.createElement("em");
        em.textContent = part.slice(1, -1);
        parent.appendChild(em);
      } else if (part.startsWith("`") && part.endsWith("`")) {
        const code = document.createElement("code");
        code.className = "md-code";
        code.textContent = part.slice(1, -1);
        parent.appendChild(code);
      } else if (match[2]) {
        const pageNum = parseInt(match[2], 10);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cite-badge";
        btn.textContent = part;
        const matchedCit = (citations || []).find((c) => Number(c.pageNum) === pageNum) || (citations || [])[0] || null;
        btn.addEventListener("click", () => {
          if (typeof onCiteClick === "function") onCiteClick(pageNum, matchedCit);
        });
        parent.appendChild(btn);
      } else {
        parent.appendChild(document.createTextNode(part));
      }
      lastIndex = tokenRe.lastIndex;
    }

    if (lastIndex < rawText.length) {
      parent.appendChild(document.createTextNode(rawText.slice(lastIndex)));
    }
  }

  function renderFormattedMarkdown(text, citations, onCiteClick) {
    const wrap = document.createElement("div");
    wrap.className = "md-body";

    let body = String(text || "");
    let thinkText = "";
    const tm = body.match(/<think>([\s\S]*?)<\/think>/i);
    if (tm) {
      thinkText = tm[1].trim();
      body = body.replace(tm[0], "").trim();
    } else if (/<think>/i.test(body)) {
      const sp = body.split(/<think>/i);
      body = sp[0].trim();
      thinkText = sp.slice(1).join("").trim();
    }

    if (thinkText) {
      const tBtn = document.createElement("button");
      tBtn.type = "button";
      tBtn.className = "think-toggle";
      let open = false;
      const label = document.createElement("span");
      label.textContent = "▶ Thinking Process";
      const tBody = document.createElement("div");
      tBody.className = "think-body hidden";
      tBody.textContent = thinkText;
      tBtn.appendChild(label);
      tBtn.appendChild(tBody);
      tBtn.addEventListener("click", () => {
        open = !open;
        label.textContent = open ? "▼ Thinking Process" : "▶ Thinking Process";
        tBody.classList.toggle("hidden", !open);
      });
      wrap.appendChild(tBtn);
    }

    const lines = body.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trimEnd();
      if (!line.trim()) {
        const spacer = document.createElement("div");
        spacer.style.height = "4px";
        wrap.appendChild(spacer);
        continue;
      }

      const hm = line.match(/^(#{1,4})\s+(.+)$/);
      if (hm) {
        const h = document.createElement("div");
        h.className = hm[1].length <= 2 ? "md-h h2" : "md-h";
        h.textContent = hm[2].replace(/\*/g, "").trim();
        wrap.appendChild(h);
        continue;
      }

      if (/^>\s*/.test(line)) {
        const q = document.createElement("div");
        q.className = "md-quote";
        appendInlineNodes(q, line.replace(/^>\s*/, ""), citations, onCiteClick);
        wrap.appendChild(q);
        continue;
      }

      const bl = line.match(/^\s*([-*•]|\d+\.)\s+(.+)$/);
      if (bl) {
        const row = document.createElement("div");
        row.className = "md-list-row";
        const bullet = document.createElement("span");
        bullet.className = "md-bullet";
        bullet.textContent = bl[1].endsWith(".") ? bl[1] : "•";
        const content = document.createElement("span");
        content.style.flex = "1";
        appendInlineNodes(content, bl[2], citations, onCiteClick);
        row.appendChild(bullet);
        row.appendChild(content);
        wrap.appendChild(row);
        continue;
      }

      const p = document.createElement("div");
      p.className = "md-p";
      appendInlineNodes(p, line, citations, onCiteClick);
      wrap.appendChild(p);
    }

    return wrap;
  }

  /* Safe recursive-descent Scientific Calculator parser (zero eval / zero new Function) */
  function evalScientific(raw, isDeg) {
    const src = String(raw || "")
      .replace(/×/g, "*")
      .replace(/÷/g, "/")
      .replace(/√\(/g, "sqrt(")
      .replace(/π/g, "PI")
      .replace(/\s+/g, "");

    if (!src) throw new Error("Empty");

    const tokens = [];
    let i = 0;
    while (i < src.length) {
      const ch = src[i];
      if (/[0-9.]/.test(ch)) {
        let numStr = "";
        while (i < src.length && /[0-9.]/.test(src[i])) numStr += src[i++];
        const val = parseFloat(numStr);
        if (isNaN(val)) throw new Error("Invalid number");
        tokens.push({ type: "num", val });
      } else if (/[A-Za-z]/.test(ch)) {
        let id = "";
        while (i < src.length && /[A-Za-z]/.test(src[i])) id += src[i++];
        tokens.push({ type: "id", val: id });
      } else if ("+-*/^()!%".includes(ch)) {
        tokens.push({ type: "op", val: ch });
        i++;
      } else {
        throw new Error("Bad symbol: " + ch);
      }
    }

    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];
    const radFactor = isDeg ? Math.PI / 180 : 1;
    const degFactor = isDeg ? 180 / Math.PI : 1;

    function fact(n) {
      const m = Math.floor(n);
      if (m < 0 || m > 170 || Math.abs(n - m) > 1e-9) throw new Error("Invalid !");
      let r = 1;
      for (let k = 2; k <= m; k++) r *= k;
      return r;
    }

    function applyFn(name, x) {
      switch (name) {
        case "sin": return Math.sin(x * radFactor);
        case "cos": return Math.cos(x * radFactor);
        case "tan": return Math.tan(x * radFactor);
        case "asin": return Math.asin(x) * degFactor;
        case "acos": return Math.acos(x) * degFactor;
        case "atan": return Math.atan(x) * degFactor;
        case "log": return Math.log10(x);
        case "ln": return Math.log(x);
        case "sqrt": return Math.sqrt(x);
        case "abs": return Math.abs(x);
        default: throw new Error("Unknown fn: " + name);
      }
    }

    function parseExpr() {
      let left = parseTerm();
      while (peek() && peek().type === "op" && (peek().val === "+" || peek().val === "-")) {
        const op = consume().val;
        const right = parseTerm();
        left = op === "+" ? left + right : left - right;
      }
      return left;
    }

    function parseTerm() {
      let left = parseUnary();
      while (peek() && peek().type === "op" && (peek().val === "*" || peek().val === "/")) {
        const op = consume().val;
        const right = parseUnary();
        if (op === "/" && right === 0) throw new Error("Divide by 0");
        left = op === "*" ? left * right : left / right;
      }
      return left;
    }

    function parseUnary() {
      if (peek() && peek().type === "op" && (peek().val === "+" || peek().val === "-")) {
        const op = consume().val;
        const val = parseUnary();
        return op === "-" ? -val : val;
      }
      return parsePower();
    }

    function parsePower() {
      let base = parsePostfix();
      if (peek() && peek().type === "op" && peek().val === "^") {
        consume();
        const exp = parseUnary();
        base = Math.pow(base, exp);
      }
      return base;
    }

    function parsePostfix() {
      let val = parsePrimary();
      while (peek() && peek().type === "op" && (peek().val === "!" || peek().val === "%")) {
        const op = consume().val;
        val = op === "!" ? fact(val) : val / 100;
      }
      return val;
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error("Incomplete");
      if (tok.type === "num") {
        consume();
        return tok.val;
      }
      if (tok.type === "id") {
        consume();
        if (tok.val === "PI") return Math.PI;
        if (tok.val === "E") return Math.E;
        if (peek() && peek().type === "op" && peek().val === "(") {
          consume();
          const arg = parseExpr();
          if (!peek() || peek().type !== "op" || peek().val !== ")") throw new Error("Missing )");
          consume();
          return applyFn(tok.val, arg);
        }
        throw new Error("Expected ( after " + tok.val);
      }
      if (tok.type === "op" && tok.val === "(") {
        consume();
        const val = parseExpr();
        if (!peek() || peek().type !== "op" || peek().val !== ")") throw new Error("Missing )");
        consume();
        return val;
      }
      throw new Error("Syntax Error");
    }

    const res = parseExpr();
    if (pos !== tokens.length) throw new Error("Syntax Error");
    if (typeof res !== "number" || !isFinite(res)) throw new Error("Math Error");
    return String(Number(res.toPrecision(12)));
  }

  window.EthioData = {
    THEMES,
    LANGUAGES,
    escapeHtml,
    renderFormattedMarkdown,
    evalScientific,
  };
})();
