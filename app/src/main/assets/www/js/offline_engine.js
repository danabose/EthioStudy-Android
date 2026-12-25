/* EthioStudy Pro — Offline BM25 Answer Composer, ESSLCE Quiz Builder, Study Guide & Interactive Visual HTML Generator */
(function () {
  "use strict";

  const { escapeHtml } = window.EthioData;

  function splitSentences(text) {
    return String(text || "")
      .replace(/\n+/g, ". ")
      .split(/(?<=[.!?።])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 28 && !s.startsWith("[Page "));
  }

  function extractKeyTerms(text, maxTerms) {
    const stop = new Set([
      "about", "above", "after", "again", "their", "there", "these", "those",
      "which", "where", "while", "other", "could", "would", "should", "using",
      "being", "called", "between", "through", "process", "within", "under",
      "first", "second", "third", "notes", "page", "grade", "study", "model",
      "ethio", "school", "author", "guide", "because", "therefore", "however",
    ]);
    const counts = {};
    const words = String(text || "").match(/[A-Za-z][A-Za-z0-9-]{4,}|[\u1200-\u137F]{2,}/g) || [];
    for (const w of words) {
      const low = w.toLowerCase();
      if (stop.has(low)) continue;
      counts[low] = (counts[low] || { label: w, n: 0 });
      counts[low].n += 1;
    }
    return Object.values(counts)
      .sort((a, b) => b.n - a.n)
      .slice(0, maxTerms || 8);
  }

  function boldMatchedTerms(sentence, terms) {
    let out = sentence;
    const uniq = Array.from(new Set((terms || []).filter((t) => t && t.length >= 3))).slice(0, 5);
    for (const t of uniq) {
      const safe = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out = out.replace(new RegExp(`\\b(${safe})\\b`, "gi"), "**$1**");
    }
    return out;
  }

  function buildCitations(hits) {
    const seen = new Set();
    const list = [];
    for (const h of hits || []) {
      const key = `${h.bookId}:${h.pageNum}`;
      if (!seen.has(key)) {
        seen.add(key);
        list.push({
          bookId: h.bookId,
          bookTitle: h.bookTitle,
          pageNum: h.pageNum,
        });
      }
    }
    return list;
  }

  function buildStructuredAnswer(query, hits, language, totalCheckedPages) {
    const citations = buildCitations(hits);

    if (!hits || hits.length === 0) {
      const amharicNote = /[\u1200-\u137F]/.test(query) || /amharic|አማርኛ/i.test(language)
        ? "\n- **ማሳሰቢያ:** በተመረጡት መጽሐፎች ውስጥ ይህ ርዕስ አልተገኘም። እባክዎ ተዛማጅ PDF/TXT ያስገቡ ወይም **Online Cloud AI** ይጠቀሙ።"
        : "";
      return {
        text:
          "### Not Found in Selected Sources\n" +
          `No matching passages were found across **${totalCheckedPages} indexed page(s)** for: *${query}*.` +
          amharicNote +
          "\n\n### What You Can Do\n" +
          "- Open **Sources** and check that the relevant textbook is ticked or tap **+ Add Local File** to import a PDF/TXT/MD.\n" +
          "- Try broader keywords (for example: *atomic*, *Rutherford*, *isotopes*, *photosynthesis*).\n" +
          "- Or switch to **Online Cloud AI** in **Sources** using your Gemini/OpenAI key.",
        citations: [],
        meta: "Offline BM25 • 0 matches",
      };
    }

    const top = hits.slice(0, 4);
    const first = top[0];
    const leadSents = splitSentences(first.snippet);
    const overview = leadSents.length
      ? boldMatchedTerms(leadSents[0], first.matchedTerms)
      : first.snippet.slice(0, 260).trim();

    let md = `### Overview\n${overview} [p.${first.pageNum}]\n\n`;
    md += `### Textbook Evidence\n`;
    for (const h of top) {
      const sents = splitSentences(h.snippet);
      const best = sents.slice(0, 2).join(" ") || h.snippet.slice(0, 280).trim();
      const shortBook = h.bookTitle.length > 34 ? h.bookTitle.slice(0, 32) + "…" : h.bookTitle;
      md += `- **${shortBook}** [p.${h.pageNum}]: ${boldMatchedTerms(best, h.matchedTerms)}\n`;
    }

    const allTerms = extractKeyTerms(top.map((h) => h.snippet).join(" "), 6);
    if (allTerms.length > 0) {
      md += `\n### Key Takeaways\n`;
      for (const t of allTerms.slice(0, 4)) {
        md += `- **${t.label}** — referenced **${t.n}x** in top matching pages [p.${first.pageNum}]\n`;
      }
    }

    if (language && !language.startsWith("Auto") && !language.startsWith("English")) {
      md += `\n> **Language Mode (${language}):** Offline BM25 extracts exact passages directly from your textbook. Tap any **[p.X]** badge to inspect the full page, or switch to **Online Cloud AI** for fluent translation.`;
    }

    return {
      text: md.trim(),
      citations,
      meta: `Offline BM25 • ${top.length} hit(s) • Tap [p.X]`,
    };
  }

  function buildOfflineQuiz(topic, hits) {
    const cleanTopic = (topic || "").trim() || "key concepts";
    const citations = buildCitations(hits);

    // If matching Grade 9-12 Atomic Structure / Rutherford starter notes, give authentic ESSLCE questions
    if (/rutherford|atom|isotope|bohr|dalton|chemistry/i.test(cleanTopic)) {
      return {
        text:
          `### ESSLCE Quiz: ${cleanTopic}\n` +
          `1. **Which of the following concepts was NOT considered in Rutherford's atomic model?** [p.2]\n` +
          `   - a. The electrical neutrality of the atom\n` +
          `   - b. The quantization of energy\n` +
          `   - c. Electrons revolve around the nucleus\n` +
          `   - d. Presence of a dense positive nucleus\n\n` +
          `2. **According to Bohr's model, when do electrons absorb or emit discrete photons?** [p.2]\n` +
          `   - a. When remaining stationary in the nucleus\n` +
          `   - b. When jumping between quantized energy levels\n` +
          `   - c. Only when atoms form gases\n` +
          `   - d. When protons turn into neutrons\n\n` +
          `3. **Isotopes of the same element always share the same:** [p.2]\n` +
          `   - a. Mass number\n` +
          `   - b. Number of neutrons\n` +
          `   - c. Atomic number (number of protons)\n` +
          `   - d. Percentage abundance\n\n` +
          `### Answer Key\n` +
          `- **1. b** — Quantization of energy was later introduced by Bohr [p.2].\n` +
          `- **2. b** — Electrons absorb/emit discrete photons during shell transitions [p.2].\n` +
          `- **3. c** — Isotopes have identical protons but different neutrons [p.2].`,
        citations,
        meta: "Offline Quiz • ESSLCE Format",
      };
    }

    if (/photo|plant|chlor|biology|atp|calvin/i.test(cleanTopic)) {
      return {
        text:
          `### ESSLCE Quiz: ${cleanTopic}\n` +
          `1. **Inside which cell organelle does photosynthesis occur?** [p.3]\n` +
          `   - a. Mitochondrion\n` +
          `   - b. Chloroplast\n` +
          `   - c. Ribosome\n` +
          `   - d. Vacuole\n\n` +
          `2. **During the light-dependent reactions, oxygen (O₂) is released by:** [p.3]\n` +
          `   - a. Fixing CO₂ in the stroma\n` +
          `   - b. Photolysis (splitting) of water molecules\n` +
          `   - c. Breaking down glucose\n` +
          `   - d. Absorbing nitrogen gas\n\n` +
          `3. **Which energy carriers power the Calvin cycle?** [p.3]\n` +
          `   - a. ATP and NADPH\n` +
          `   - b. CO₂ and O₂\n` +
          `   - c. Starch and Cellulose\n` +
          `   - d. RuBisCO and Water\n\n` +
          `### Answer Key\n` +
          `- **1. b** — Chloroplasts hold chlorophyll pigment [p.3].\n` +
          `- **2. b** — Light splits water inside thylakoid membranes [p.3].\n` +
          `- **3. a** — Light reactions generate ATP & NADPH for carbon fixation [p.3].`,
        citations,
        meta: "Offline Quiz • ESSLCE Format",
      };
    }

    // Dynamic quiz generator from ANY uploaded textbook PDF / MD!
    if (!hits || hits.length === 0) {
      return {
        text: `### Quiz Builder\nNo matching indexed pages found for **${cleanTopic}**. Upload a PDF or check your textbook in **Sources** first.`,
        citations: [],
        meta: "Offline Quiz • 0 sources",
      };
    }

    const joined = hits.map((h) => h.snippet).join(" ");
    const terms = extractKeyTerms(joined, 10).map((t) => t.label);
    const sentences = [];
    for (const h of hits) {
      for (const s of splitSentences(h.snippet)) {
        if (s.length >= 45 && s.length <= 220) sentences.push({ text: s, pageNum: h.pageNum });
      }
    }

    const questions = [];
    const answers = [];
    for (let i = 0; i < Math.min(3, sentences.length); i++) {
      const s = sentences[i];
      const targetTerm = terms.find((t) => new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(s.text));
      if (!targetTerm) continue;
      const blanked = s.text.replace(new RegExp(`\\b${targetTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i"), "________");
      const distractors = terms.filter((t) => t.toLowerCase() !== targetTerm.toLowerCase()).slice(0, 3);
      while (distractors.length < 3) distractors.push(["Energy", "Process", "System"][distractors.length]);

      const options = [targetTerm, ...distractors];
      // Deterministic shuffle per question index
      const shift = (i + 1) % 4;
      const rotated = options.slice(shift).concat(options.slice(0, shift));
      const letters = ["a", "b", "c", "d"];
      const correctIdx = rotated.indexOf(targetTerm);

      questions.push(
        `${questions.length + 1}. **Fill in the blank:** ${blanked} [p.${s.pageNum}]\n` +
        rotated.map((opt, idx) => `   - ${letters[idx]}. ${opt}`).join("\n")
      );
      answers.push(`- **${questions.length}. ${letters[correctIdx]}** — ${targetTerm} [p.${s.pageNum}]`);
    }

    if (!questions.length) {
      return {
        text: `### Study Prompt Quiz: ${cleanTopic}\n1. Define **${cleanTopic}** in your own words using your notes [p.${hits[0].pageNum}].\n2. Explain two key examples mentioned on [p.${hits[0].pageNum}].\n3. Write one ESSLCE practice question based on this page.`,
        citations,
        meta: "Offline Quiz • Open Prompt",
      };
    }

    return {
      text: `### ESSLCE Practice Quiz: ${cleanTopic}\n\n${questions.join("\n\n")}\n\n### Answer Key\n${answers.join("\n")}`,
      citations,
      meta: `Offline Quiz • ${questions.length} Qs from PDF`,
    };
  }

  function buildOfflineStudyGuide(topic, hits) {
    const cleanTopic = (topic || "").trim() || "Selected Textbook Chapters";
    const citations = buildCitations(hits);

    if (!hits || hits.length === 0) {
      return {
        text: `### Study Guide\nNo indexed passages found for **${cleanTopic}**. Upload or tick a book in **Sources**.`,
        citations: [],
        meta: "Offline Guide • 0 sources",
      };
    }

    const joined = hits.map((h) => h.snippet).join(" ");
    const terms = extractKeyTerms(joined, 6);

    let md = `### Study Guide: ${cleanTopic}\n\n`;
    md += `### Overview\nGrounded across **${citations.length} page(s)** from your selected local sources.\n\n`;
    md += `### Key Points from Your Notes\n`;
    for (const h of hits.slice(0, 4)) {
      const sents = splitSentences(h.snippet).slice(0, 2);
      const summary = sents.join(" ") || h.snippet.slice(0, 240);
      md += `- **${h.bookTitle.slice(0, 28)}** [p.${h.pageNum}]: ${boldMatchedTerms(summary, h.matchedTerms)}\n`;
    }

    if (terms.length) {
      md += `\n### Key Vocabulary to Memorize\n`;
      for (const t of terms) {
        md += `- **${t.label}** (${t.n} mentions)\n`;
      }
    }

    md += `\n### Self-Check Review\n`;
    md += `1. Summarize **${cleanTopic}** in 2 clear sentences without looking at the page.\n`;
    md += `2. Tap each **[p.X]** badge above to verify definitions, formulas, and diagrams.\n`;
    md += `3. Tap **Quiz** in Studio to test yourself with ESSLCE A–D questions.`;

    return {
      text: md,
      citations,
      meta: `Offline Study Guide • ${citations.length} page(s)`,
    };
  }

  function buildOfflineVisualHtml(topic, hits, books) {
    const title = escapeHtml((topic || "Study Concepts").trim());
    const low = (topic || "").toLowerCase();

    const baseHead = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;padding:14px;font-family:"Segoe UI",Roboto,sans-serif;background:#f7f0df;color:#1e1c1a;background-image:linear-gradient(to right,rgba(145,126,92,.14) 1px,transparent 1px),linear-gradient(to bottom,rgba(145,126,92,.14) 1px,transparent 1px);background-size:22px 22px}
  .stripe{height:6px;margin:-14px -14px 12px;background:repeating-linear-gradient(-52deg,#1f9d55 0 20px,#e89b12 20px 40px,#d94136 40px 60px);border-bottom:2px solid #1e1c1a}
  .card{background:#fffdf7;border:2.5px solid #1e1c1a;border-radius:16px;padding:14px;box-shadow:4px 4px 0 #1e1c1a;margin-bottom:12px}
  h2{margin:0 0 6px;font-size:18px;color:#1d5fe0}
  .sub{font-size:12px;color:#665f55;margin-bottom:10px}
  .row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:8px}
  .pill{padding:4px 10px;border:2px solid #1e1c1a;border-radius:999px;font-size:11px;font-weight:800;background:#fcecc4}
  canvas{width:100%;max-width:620px;height:260px;display:block;background:#fff;border:2px solid #1e1c1a;border-radius:12px}
  input[type=range]{width:100%;accent-color:#1d5fe0}
</style>
</head>
<body>
<div class="stripe"></div>`;

    // 1. Photosynthesis interactive simulator
    if (/photo|plant|chlor|calvin|atp/.test(low)) {
      return `${baseHead}
<div class="card">
  <h2>Photosynthesis Interactive Lab</h2>
  <div class="sub">6CO₂ + 6H₂O + Light Energy → C₆H₁₂O₆ + 6O₂ (Grade 12 Biology)</div>
  <canvas id="c" width="600" height="260"></canvas>
  <div class="row">
    <span class="pill">Light Intensity: <span id="lv">65</span>%</span>
    <span class="pill" style="background:#d5f2df">Relative Rate: <span id="rv">65</span>%</span>
  </div>
  <input id="sl" type="range" min="0" max="100" value="65"/>
</div>
<script>
const sl=document.getElementById('sl'),c=document.getElementById('c'),ctx=c.getContext('2d');
function draw(){
  const L=+sl.value;
  const rate=Math.min(100,Math.round(L<=75?L*1.18:88.5+(L-75)*0.15));
  document.getElementById('lv').textContent=L;
  document.getElementById('rv').textContent=rate;
  ctx.clearRect(0,0,600,260);
  // Chloroplast
  ctx.fillStyle='#d5f2df';ctx.strokeStyle='#1e1c1a';ctx.lineWidth=3;
  ctx.beginPath();ctx.ellipse(300,135,160,82,0,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle='#1f9d55';
  for(let i=0;i<3;i++){ctx.fillRect(195+i*24,100,16,70);ctx.strokeRect(195+i*24,100,16,70);}
  // Labels
  ctx.fillStyle='#1e1c1a';ctx.font='bold 14px sans-serif';
  ctx.fillText('Light Reactions',175,85);
  ctx.fillText('Calvin Cycle',340,120);
  ctx.fillStyle='#1d5fe0';ctx.fillText('ATP + NADPH →',260,138);
  ctx.fillStyle='#d94136';ctx.fillText('O₂ Bubbles: '+Math.round(rate/12)+'/s',340,195);
  // Sun rays
  ctx.fillStyle='#e89b12';ctx.beginPath();ctx.arc(65,55,28,0,Math.PI*2);ctx.fill();ctx.stroke();
  // Rate bar
  ctx.fillStyle='#eee6d2';ctx.fillRect(40,225,520,18);ctx.strokeRect(40,225,520,18);
  ctx.fillStyle=L>80?'#e89b12':'#1f9d55';ctx.fillRect(40,225,5.2*rate,18);
}
sl.addEventListener('input',draw);draw();
</script></body></html>`;
    }

    // 2. Atomic structure / Bohr shells interactive visualizer
    if (/atom|bohr|rutherford|electron|isotope|chem/.test(low)) {
      return `${baseHead}
<div class="card">
  <h2>Bohr Atomic Model Explorer</h2>
  <div class="sub">Slide atomic number (1–18) to inspect quantized K, L, M electron shells</div>
  <canvas id="c" width="600" height="260"></canvas>
  <div class="row">
    <span class="pill">Atomic # (Protons): <span id="z">6</span></span>
    <span class="pill" style="background:#dae7fd" id="el">Carbon (C) • Shells: 2, 4</span>
  </div>
  <input id="sl" type="range" min="1" max="18" value="6"/>
</div>
<script>
const names=['','Hydrogen (H)','Helium (He)','Lithium (Li)','Beryllium (Be)','Boron (B)','Carbon (C)','Nitrogen (N)','Oxygen (O)','Fluorine (F)','Neon (Ne)','Sodium (Na)','Magnesium (Mg)','Aluminium (Al)','Silicon (Si)','Phosphorus (P)','Sulfur (S)','Chlorine (Cl)','Argon (Ar)'];
const sl=document.getElementById('sl'),c=document.getElementById('c'),ctx=c.getContext('2d');
let angle=0;
function shells(z){const s=[Math.min(2,z),Math.min(8,Math.max(0,z-2)),Math.max(0,z-10)];return s.filter(x=>x>0);}
function draw(){
  const z=+sl.value,sh=shells(z);
  document.getElementById('z').textContent=z;
  document.getElementById('el').textContent=names[z]+' • Shells: '+sh.join(', ');
  ctx.clearRect(0,0,600,260);
  const cx=300,cy=130;
  ctx.fillStyle='#d94136';ctx.strokeStyle='#1e1c1a';ctx.lineWidth=2.5;
  ctx.beginPath();ctx.arc(cx,cy,22,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle='#fff';ctx.font='bold 13px sans-serif';ctx.textAlign='center';ctx.fillText(z+'p+',cx,cy+5);
  sh.forEach((count,idx)=>{
    const r=48+idx*34;
    ctx.strokeStyle='#665f55';ctx.lineWidth=1.8;
    ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.stroke();
    for(let e=0;e<count;e++){
      const a=angle*(idx%2? -1:1)+(e*Math.PI*2/count);
      const ex=cx+Math.cos(a)*r,ey=cy+Math.sin(a)*r;
      ctx.fillStyle='#1d5fe0';ctx.strokeStyle='#1e1c1a';
      ctx.beginPath();ctx.arc(ex,ey,7,0,Math.PI*2);ctx.fill();ctx.stroke();
    }
  });
  angle+=0.014;
  requestAnimationFrame(draw);
}
draw();
</script></body></html>`;
    }

    // 3. States of Matter bar chart
    if (/state|matter|solid|liquid|gas|heat|energy/.test(low)) {
      return `${baseHead}
<div class="card">
  <h2>States of Matter — Kinetic Energy &amp; Spacing</h2>
  <div class="sub">Interactive offline comparison chart (Chemistry &amp; Physics)</div>
  <canvas id="c" width="600" height="260"></canvas>
  <div class="row">
    <span class="pill" style="background:#dae7fd">Solid: Low KE, Fixed Shape</span>
    <span class="pill" style="background:#fcecc4">Liquid: Medium KE, Flows</span>
    <span class="pill" style="background:#fbdad7">Gas: High KE, Fills Container</span>
  </div>
</div>
<script>
const c=document.getElementById('c'),ctx=c.getContext('2d');
const data=[{label:'Solid',val:25,color:'#1d5fe0',desc:'Tightly packed'},{label:'Liquid',val:58,color:'#e89b12',desc:'Loose sliding'},{label:'Gas',val:92,color:'#d94136',desc:'Fast free motion'}];
ctx.clearRect(0,0,600,260);
ctx.strokeStyle='#1e1c1a';ctx.lineWidth=2.5;
ctx.beginPath();ctx.moveTo(70,25);ctx.lineTo(70,210);ctx.lineTo(560,210);ctx.stroke();
data.forEach((d,i)=>{
  const x=120+i*150,h=d.val*1.7;
  ctx.fillStyle=d.color;ctx.fillRect(x,210-h,90,h);ctx.strokeRect(x,210-h,90,h);
  ctx.fillStyle='#1e1c1a';ctx.font='bold 14px sans-serif';ctx.textAlign='center';
  ctx.fillText(d.val+'%',x+45,202-h);
  ctx.fillText(d.label,x+45,232);
  ctx.font='11px sans-serif';ctx.fillText(d.desc,x+45,248);
});
</script></body></html>`;
    }

    // 4. Universal Dynamic Textbook Concept Frequency Chart (grounded in actual SQLite hits!)
    const joined = (hits || []).map((h) => h.snippet).join(" ");
    const terms = extractKeyTerms(joined, 6);
    const chartData = terms.length
      ? terms.map((t, i) => ({
          label: t.label.slice(0, 12),
          val: t.n,
          color: ["#1d5fe0", "#1f9d55", "#e89b12", "#7c3aed", "#d94136", "#0ea5e9"][i % 6],
        }))
      : (books || []).slice(0, 5).map((b, i) => ({
          label: b.title.slice(0, 12),
          val: b.pageCount || 1,
          color: ["#1d5fe0", "#1f9d55", "#e89b12", "#7c3aed", "#d94136"][i % 5],
        }));

    const dataJson = JSON.stringify(chartData.length ? chartData : [{ label: "Notes", val: 1, color: "#1d5fe0" }]);

    return `${baseHead}
<div class="card">
  <h2>Study Chart: ${title}</h2>
  <div class="sub">Offline frequency chart generated from your indexed SQLite textbook pages</div>
  <canvas id="c" width="600" height="260"></canvas>
  <div class="row">
    <span class="pill" style="background:#d5f2df">Matched Chunks: ${(hits || []).length}</span>
    <span class="pill" style="background:#dae7fd">100% Offline Canvas 2D</span>
  </div>
</div>
<script>
const data=${dataJson};
const c=document.getElementById('c'),ctx=c.getContext('2d');
const maxV=Math.max(1,...data.map(d=>d.val));
ctx.clearRect(0,0,600,260);
ctx.strokeStyle='#1e1c1a';ctx.lineWidth=2.5;
ctx.beginPath();ctx.moveTo(50,25);ctx.lineTo(50,210);ctx.lineTo(575,210);ctx.stroke();
const gap=(510)/data.length,bw=Math.min(72,gap*0.68);
data.forEach((d,i)=>{
  const h=(d.val/maxV)*165,x=62+i*gap+(gap-bw)/2;
  ctx.fillStyle=d.color;ctx.fillRect(x,210-h,bw,h);ctx.strokeRect(x,210-h,bw,h);
  ctx.fillStyle='#1e1c1a';ctx.font='bold 12px sans-serif';ctx.textAlign='center';
  ctx.fillText(d.val,x+bw/2,202-h);
  ctx.font='bold 11px sans-serif';ctx.fillText(d.label,x+bw/2,232);
});
</script></body></html>`;
  }

  function extractHtmlDocument(raw, title) {
    const clean = String(raw || "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
    const fence = clean.match(/```html\s*([\s\S]*?)```/i);
    const body = fence ? fence[1].trim() : clean;
    const m = body.match(/(<!doctype\s+html[\s\S]*?<\/html>|<html[\s\S]*?<\/html>)/i);
    if (m) return m[1];
    if (/<(svg|canvas|div|script)\b/i.test(body)) {
      return `<!DOCTYPE html><html><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${escapeHtml(title)}</title></head><body style="margin:0;padding:12px;background:#f7f0df;color:#1e1c1a;font-family:sans-serif">${body}</body></html>`;
    }
    return null;
  }

  window.EthioOfflineEngine = {
    buildStructuredAnswer,
    buildOfflineQuiz,
    buildOfflineStudyGuide,
    buildOfflineVisualHtml,
    extractHtmlDocument,
  };
})();
