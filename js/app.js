(function () {
  "use strict";

  const DB = (window.GWGZ && window.GWGZ.articles) || {};
  const app = document.getElementById("app");
  const tip = document.getElementById("tip");

  const esc = (s) =>
    String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // 统一 token 结构：字符串 = 标点；数组 = [text, gloss, opts]
  function norm(tok) {
    if (typeof tok === "string") return { punct: true, text: tok };
    const [text, gloss, opts] = tok;
    return Object.assign({ text, gloss }, opts || {});
  }

  // 注音：拼音按空格切分，与字数一致时逐字标注，否则整词标在上方
  function rubyHTML(text, py) {
    if (!py) return esc(text);
    const chars = Array.from(text);
    const parts = py.trim().split(/\s+/);
    if (parts.length === chars.length) {
      return chars.map((c, i) => `<ruby>${esc(c)}<rt>${esc(parts[i])}</rt></ruby>`).join("");
    }
    if (parts.length === 1 && chars.length > 1) {
      // 只给出一个读音时，标在难字上（取最后一个字）
      return esc(chars.slice(0, -1).join("")) + `<ruby>${esc(chars[chars.length - 1])}<rt>${esc(py)}</rt></ruby>`;
    }
    return `<ruby>${esc(text)}<rt>${esc(py)}</rt></ruby>`;
  }

  function render(article) {
    document.title = `${article.title} · 古文观止文白对照`;

    // 建索引：同一字词在本文中的所有义项（用于"一词多义"提示）
    const index = new Map(); // text -> [{gloss, id}]
    const tokens = []; // id -> token
    let sNo = 0;

    const paraHTML = article.paragraphs
      .map((para) => {
        const rows = para
          .map((s) => {
            sNo++;
            const orig = s.o
              .map((raw) => {
                const t = norm(raw);
                if (t.punct) return esc(t.text);
                const id = tokens.length;
                t.sNo = sNo;
                tokens.push(t);
                if (!index.has(t.text)) index.set(t.text, []);
                index.get(t.text).push({ gloss: t.gloss, id, sNo });
                return `<span class="w" tabindex="0" data-id="${id}"${t.tag ? ` data-tag="${esc(t.tag)}"` : ""}>${rubyHTML(t.text, t.py)}</span>`;
              })
              .join("");
            return `<div class="row" data-s="${sNo}">
              <div class="orig"><span class="no">${sNo}</span>${orig}</div>
              <div class="trans">${esc(s.y)}</div>
            </div>`;
          })
          .join("");
        return `<div class="para">${rows}</div>`;
      })
      .join("");

    app.innerHTML = `
      <div class="article-head">
        <div class="juan">${esc(article.juan)}</div>
        <h1>${esc(article.title)}</h1>
        <div class="byline">〔${esc(article.dynasty)}〕${esc(article.author)}</div>
      </div>
      <div class="intro">
        <section><h3>作者</h3><p>${esc(article.intro.author)}</p></section>
        <section><h3>题解</h3><p>${esc(article.intro.background)}</p></section>
      </div>
      <div class="legend">
        <span><i class="l-tongjia"></i>通假字</span>
        <span><i class="l-gujin"></i>古今异义</span>
        <span><i class="l-huoyong"></i>词类活用</span>
        <span><i class="l-duoyi"></i>一词多义</span>
        <span>· 悬停（手机上点按）查看释义，同一字词会一并高亮</span>
      </div>
      <div class="col-heads"><div class="h-orig">原　文</div><div class="h-trans">译　文</div></div>
      ${paraHTML}
      <div class="sources">
        <h3>版本与出处</h3>
        <ul>${article.sources.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
      </div>`;

    bind(tokens, index);
  }

  // ── 交互 ──
  function bind(tokens, index) {
    let pinned = null;

    function tipHTML(t, id) {
      let h = `<div><span class="t-word">${esc(t.text)}</span>`;
      if (t.py) h += `<span class="t-py">${esc(t.py)}</span>`;
      if (t.tag) h += `<span class="t-tag" data-tag="${esc(t.tag)}">${esc(t.tag)}</span>`;
      h += `</div><div class="t-gloss">${esc(t.gloss)}</div>`;
      if (t.note) h += `<div class="t-note">${esc(t.note)}</div>`;

      // 本文中同一字词的其他不同义项
      const others = (index.get(t.text) || []).filter((o) => o.id !== id && o.gloss !== t.gloss);
      const seen = new Set();
      const uniq = others.filter((o) => (seen.has(o.gloss) ? false : seen.add(o.gloss)));
      if (uniq.length) {
        h += `<div class="t-also">本文另见：` +
          uniq.map((o) => `<div>第${o.sNo}句 <b>${esc(t.text)}</b>：${esc(o.gloss)}</div>`).join("") +
          `</div>`;
      }
      return h;
    }

    function place(el) {
      const r = el.getBoundingClientRect();
      tip.hidden = false;
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      let left = r.left + window.scrollX + r.width / 2 - tw / 2;
      left = Math.max(8 + window.scrollX, Math.min(left, window.scrollX + document.documentElement.clientWidth - tw - 8));
      let top = r.top + window.scrollY - th - 10;
      if (r.top - th - 10 < 56) top = r.bottom + window.scrollY + 10; // 上方空间不够（含顶栏）就放下面
      tip.style.left = left + "px";
      tip.style.top = top + "px";
    }

    function clearHi() {
      document.querySelectorAll(".w.active, .w.same").forEach((n) => n.classList.remove("active", "same"));
      document.querySelectorAll(".row.hi").forEach((n) => n.classList.remove("hi"));
    }

    function show(el) {
      const id = +el.dataset.id;
      const t = tokens[id];
      clearHi();
      el.classList.add("active");
      el.closest(".row").classList.add("hi");
      (index.get(t.text) || []).forEach((o) => {
        if (o.id !== id) document.querySelector(`.w[data-id="${o.id}"]`).classList.add("same");
      });
      tip.innerHTML = tipHTML(t, id);
      place(el);
    }

    function hide() {
      if (pinned) return;
      tip.hidden = true;
      clearHi();
    }

    app.addEventListener("mouseover", (e) => {
      if (pinned) return;
      const w = e.target.closest(".w");
      if (w) return show(w);
      const row = e.target.closest(".row");
      document.querySelectorAll(".row.hi").forEach((n) => n !== row && n.classList.remove("hi"));
      if (row) row.classList.add("hi");
    });
    app.addEventListener("mouseout", (e) => {
      if (e.target.closest(".w") && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(".w"))) hide();
      if (!e.relatedTarget || !app.contains(e.relatedTarget)) { if (!pinned) clearHi(); }
    });

    // 点击 / 点按：固定显示（手机上没有悬停）
    document.addEventListener("click", (e) => {
      const w = e.target.closest(".w");
      if (w) {
        if (pinned === w) { pinned = null; tip.classList.remove("pinned"); hide(); return; }
        pinned = null;
        show(w);
        pinned = w;
        tip.classList.add("pinned");
        return;
      }
      if (!e.target.closest("#tip")) { pinned = null; tip.classList.remove("pinned"); hide(); }
    });

    // 键盘
    app.addEventListener("focusin", (e) => { const w = e.target.closest(".w"); if (w && !pinned) show(w); });
    app.addEventListener("focusout", () => hide());
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { pinned = null; tip.classList.remove("pinned"); hide(); }
    });
    window.addEventListener("resize", () => { const a = document.querySelector(".w.active"); if (a && !tip.hidden) place(a); });
  }

  // ── 顶栏开关 ──
  function setupControls() {
    const body = document.body;
    const py = document.getElementById("opt-pinyin");
    const tags = document.getElementById("opt-tags");
    const sync = () => {
      body.classList.toggle("no-pinyin", !py.checked);
      body.classList.toggle("show-tags", tags.checked);
    };
    py.addEventListener("change", sync);
    tags.addEventListener("change", sync);
    sync();

    document.querySelectorAll(".seg button").forEach((b) =>
      b.addEventListener("click", () => {
        document.querySelectorAll(".seg button").forEach((x) => x.classList.toggle("on", x === b));
        body.classList.remove("view-both", "view-orig", "view-trans");
        body.classList.add("view-" + b.dataset.view);
      })
    );
  }

  // ── 路由：?a=文章id，默认第一篇 ──
  const params = new URLSearchParams(location.search);
  const id = params.get("a") || Object.keys(DB)[0];
  setupControls();
  if (DB[id]) render(DB[id]);
  else app.innerHTML = `<p>未找到文章：${esc(id || "")}</p>`;
})();
