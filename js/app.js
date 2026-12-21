(function () {
  "use strict";

  const G = (window.GWGZ = window.GWGZ || { articles: {} });
  const DB = G.articles;
  const CATALOG = G.catalog || [];
  const DONE = new Set(G.done || []);

  const $ = (id) => document.getElementById(id);
  const app = $("app");
  const tip = $("tip");

  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // 部署到 claude.ai 以外（如 GitHub Pages）时，反馈提交为该仓库的 GitHub Issue。
  // 可在 index.html 的 <meta name="gwgz:issues-repo"> 里改成别的仓库（owner/repo）。
  const ISSUES_REPO = ((document.querySelector('meta[name="gwgz:issues-repo"]') || {}).content || "").trim();
  function issueUrl(rec) {
    if (!ISSUES_REPO) return "";
    const title = `[反馈] 《${rec.title}》第${rec.s}句 ${rec.side}：${rec.kind}`;
    const lines = [
      `**篇目**：《${rec.title}》（${rec.article}）　第 ${rec.s} 句 · ${rec.side}`,
      `**类型**：${rec.kind}`,
      "",
      "**选中的内容**",
      "> " + (rec.quote || "（无）").replace(/\n/g, "\n> "),
    ];
    if (rec.gloss) lines.push("", `**当时的释义**：${rec.gloss}`);
    lines.push("", "**说明**", rec.text || "（无）", "", `页面：${location.origin}${location.pathname}#${rec.article}`, "");
    const meta = { article: rec.article, s: rec.s, side: rec.side, kind: rec.kind, quote: rec.quote, gloss: rec.gloss, text: rec.text, at: rec.at };
    lines.push("<!-- gwgz-feedback " + JSON.stringify(meta).replace(/--/g, "\\u002d\\u002d") + " -->");
    let body = lines.join("\n");
    if (body.length > 6000) body = body.slice(0, 6000);
    return `https://github.com/${ISSUES_REPO}/issues/new?` + new URLSearchParams({ title, body, labels: "feedback" }).toString();
  }

  // 目录扁平化：id -> {id, src, title, juan, juanIdx}
  const FLAT = [];
  CATALOG.forEach((j, ji) => j.items.forEach(([id, src, title, author]) => FLAT.push({ id, src, title, author, juan: j.juan, ji })));
  const META = new Map(FLAT.map((x) => [x.id, x]));

  let current = null; // 当前文章 id

  /* ═════════════ 文章渲染 ═════════════ */

  function norm(tok) {
    if (typeof tok === "string") return { punct: true, text: tok };
    const [text, gloss, opts] = tok;
    return Object.assign({ text, gloss }, opts || {});
  }

  // 注音：py 按意群里的汉字逐字对齐，空格分隔；不注音的字写 "-"。
  // 例：["勍敌之人", …, {py:"qíng - - -"}] 只在“勍”上注音。标点不占位。
  const HAN = /[\u3400-\u9fff\u{20000}-\u{3ffff}]/u;
  function pyPairs(text, py) {
    const chars = Array.from(text), parts = py.trim().split(/\s+/);
    const han = chars.filter((c) => HAN.test(c));
    if (parts.length !== han.length) return null;
    let k = 0;
    return chars.map((c) => [c, HAN.test(c) ? parts[k++] : "-"]);
  }
  function rubyHTML(text, py) {
    if (!py) return esc(text);
    const pairs = pyPairs(text, py);
    if (!pairs) return `<ruby>${esc(text)}<rt>${esc(py)}</rt></ruby>`; // 未对齐的旧数据：整体注
    return pairs.map(([c, p]) => (p === "-" ? esc(c) : `<ruby>${esc(c)}<rt>${esc(p)}</rt></ruby>`)).join("");
  }
  function pyLabel(text, py) {
    const pairs = pyPairs(text, py);
    if (!pairs) return py;
    const on = pairs.filter(([, p]) => p !== "-");
    if (on.length === pairs.filter(([c]) => HAN.test(c)).length) return on.map(([, p]) => p).join(" ");
    return on.map(([c, p]) => c + " " + p).join("　");
  }

  let tokens = [];
  let index = new Map();

  function renderArticle(a) {
    document.title = `${a.title} · 古文观止文白对照`;
    tokens = [];
    index = new Map();
    let sNo = 0;

    const paraHTML = a.paragraphs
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

    // 上一篇 / 下一篇（只在已完成篇目间跳转）
    const doneList = FLAT.filter((x) => DONE.has(x.id));
    const k = doneList.findIndex((x) => x.id === a.id);
    const prev = doneList[k - 1], next = doneList[k + 1];
    const meta = META.get(a.id);

    app.innerHTML = `
      <div class="article-head">
        <div class="juan">${esc(meta ? meta.juan : a.juan)}${meta ? ` · 第 ${meta.id.split("-")[1] * 1} 篇` : ""}</div>
        <h1>${esc(a.title)}</h1>
        <div class="byline">${a.source ? esc(a.source) + "　" : ""}${a.dynasty ? `〔${esc(a.dynasty)}〕` : ""}${esc(a.author || (meta && meta.author) || "")}</div>
      </div>
      <div class="intro">
        ${a.intro.author ? `<section><h3>${a.intro.authorLabel ? esc(a.intro.authorLabel) : "作者"}</h3><p>${esc(a.intro.author)}</p></section>` : ""}
        <section><h3>题解</h3><p>${esc(a.intro.background)}</p></section>
      </div>
      <div class="legend">
        <span><i class="l-tongjia"></i>通假字</span>
        <span><i class="l-gujin"></i>古今异义</span>
        <span><i class="l-huoyong"></i>词类活用</span>
        <span><i class="l-duoyi"></i>一词多义</span>
        <span>· 悬停（手机点按）看释义；选中文字可提交反馈</span>
      </div>
      <div class="col-heads"><div class="h-orig">原　文</div><div class="h-trans">译　文</div></div>
      ${paraHTML}
      ${a.comment ? `<div class="intro" style="margin-top:28px"><section style="grid-column:1/-1"><h3>${esc(a.comment.label || "评点")}</h3><p>${esc(a.comment.text)}</p></section></div>` : ""}
      <div class="sources">
        <h3>版本与出处</h3>
        <ul>${a.sources.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
      </div>
      <nav class="pager">
        ${prev ? `<a class="prev" href="#${prev.id}"><small>上一篇</small>${esc(prev.title)}</a>` : "<span></span>"}
        ${next ? `<a class="next" href="#${next.id}"><small>下一篇</small>${esc(next.title)}</a>` : "<span></span>"}
      </nav>`;
    markRowsWithFeedback();
    window.scrollTo(0, 0);
  }

  function renderPending(id) {
    const m = META.get(id);
    document.title = "古文观止 · 文白对照";
    app.innerHTML = `<div class="article-head"><div class="juan">${esc(m ? m.juan : "")}</div>
      <h1>${esc(m ? m.title : "未找到")}</h1><div class="byline">${esc(m ? m.src + "　" + (m.author || "") : "")}</div></div>
      <p style="text-align:center;color:var(--muted)">这一篇还在制作中。<a href="#">返回目录</a></p>`;
  }

  /* ═════════════ 目录 ═════════════ */

  function tocHTML(q, onlyDone) {
    q = (q || "").trim();
    return CATALOG.map((j) => {
      const items = j.items.filter(([id, src, title, au]) => (!onlyDone || DONE.has(id)) && (!q || title.includes(q) || src.includes(q) || (au || "").includes(q)));
      if (!items.length) return "";
      const n = j.items.filter(([id]) => DONE.has(id)).length;
      return `<div class="toc-juan"><h4>${esc(j.juan)}<small>${n}/${j.items.length}</small></h4>${items
        .map(([id, src, title, au]) => {
          const d = DONE.has(id);
          return `<a class="toc-item${d ? " done" : ""}${id === current ? " cur" : ""}" href="#${id}"><span class="src">${esc(src)}</span><span class="tt">${esc(title)}<small>${esc(au || "")}</small></span>${d ? "" : '<span class="soon">待做</span>'}</a>`;
        })
        .join("")}</div>`;
    }).join("") || `<p class="fb-empty">没有找到</p>`;
  }

  function renderTocDrawer() {
    $("toc-list").innerHTML = tocHTML($("toc-q").value, $("toc-done").checked);
  }

  function renderHome() {
    current = null;
    document.title = "古文观止 · 文白对照";
    const total = FLAT.length, done = FLAT.filter((x) => DONE.has(x.id)).length;
    app.innerHTML = `<div class="home">
      <h1>古文观止</h1>
      <p class="sub">〔清〕吴楚材　吴调侯 选编 · 十二卷 二百二十二篇</p>
      <div class="progress"><div class="bar"><i style="width:${(done / total) * 100}%"></i></div>
        <p>已完成文白对照 ${done} / ${total} 篇</p></div>
      <div class="home-grid">${tocHTML("", false)}</div></div>`;
    window.scrollTo(0, 0);
  }

  /* ═════════════ 路由 ═════════════ */

  function loadArticle(id, cb) {
    if (DB[id]) return cb(DB[id]);
    const s = document.createElement("script");
    s.src = `data/articles/${id}.js`;
    s.onload = () => cb(DB[id] || null);
    s.onerror = () => cb(null);
    document.body.appendChild(s);
  }

  function route() {
    closeDrawers();
    hideTip(true);
    const id = decodeURIComponent(location.hash.slice(1));
    if (!id || !META.has(id)) return renderHome();
    current = id;
    if (!DONE.has(id)) return renderPending(id);
    app.innerHTML = `<p style="text-align:center;color:var(--muted);margin-top:80px">加载中……</p>`;
    loadArticle(id, (a) => (current === id ? (a ? renderArticle(a) : renderPending(id)) : 0));
  }

  /* ═════════════ 抽屉 ═════════════ */

  function openDrawer(name) {
    closeDrawers();
    $(name).hidden = false;
    $("scrim").hidden = false;
    if (name === "toc") {
      renderTocDrawer();
      const cur = $("toc-list").querySelector(".cur");
      if (cur) cur.scrollIntoView({ block: "center" });
    }
    if (name === "fbpanel") renderFbList();
  }
  function closeDrawers() {
    ["toc", "fbpanel"].forEach((n) => ($(n).hidden = true));
    $("scrim").hidden = true;
  }

  /* ═════════════ 悬浮注释 ═════════════ */

  let pinned = null;

  function tipHTML(t, id) {
    let h = `<div><span class="t-word">${esc(t.text)}</span>`;
    if (t.py) h += `<span class="t-py">${esc(pyLabel(t.text, t.py))}</span>`;
    if (t.tag) h += `<span class="t-tag" data-tag="${esc(t.tag)}">${esc(t.tag)}</span>`;
    h += `</div><div class="t-gloss">${esc(t.gloss)}</div>`;
    if (t.note) h += `<div class="t-note">${esc(t.note)}</div>`;
    if (t.wu) h += `<div class="t-wu"><b>原注</b>${esc(t.wu)}</div>`;
    const seen = new Set([t.gloss]);
    const others = (index.get(t.text) || []).filter((o) => o.id !== id && !seen.has(o.gloss) && seen.add(o.gloss));
    if (others.length)
      h += `<div class="t-also">本文另见：${others.map((o) => `<div>第${o.sNo}句 <b>${esc(t.text)}</b>：${esc(o.gloss)}</div>`).join("")}</div>`;
    h += `<div class="t-fb"><button type="button" data-fbword="${id}">✎ 反馈这个词</button></div>`;
    return h;
  }

  function placeNear(el, rect) {
    const r = rect || el.getBoundingClientRect();
    tip.hidden = false;
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let left = r.left + scrollX + r.width / 2 - tw / 2;
    left = Math.max(8 + scrollX, Math.min(left, scrollX + document.documentElement.clientWidth - tw - 8));
    let top = r.top + scrollY - th - 10;
    if (r.top - th - 10 < 60) top = r.bottom + scrollY + 10;
    tip.style.left = left + "px";
    tip.style.top = top + "px";
  }

  function clearHi() {
    document.querySelectorAll(".w.active, .w.same").forEach((n) => n.classList.remove("active", "same"));
    document.querySelectorAll(".row.hi").forEach((n) => n.classList.remove("hi"));
  }

  function showTip(el) {
    const id = +el.dataset.id;
    const t = tokens[id];
    clearHi();
    el.classList.add("active");
    el.closest(".row").classList.add("hi");
    (index.get(t.text) || []).forEach((o) => {
      if (o.id !== id) { const n = document.querySelector(`.w[data-id="${o.id}"]`); if (n) n.classList.add("same"); }
    });
    tip.innerHTML = tipHTML(t, id);
    placeNear(el);
  }

  function hideTip(force) {
    if (pinned && !force) return;
    pinned = null;
    tip.classList.remove("pinned");
    tip.hidden = true;
    clearHi();
  }

  app.addEventListener("mouseover", (e) => {
    if (pinned) return;
    const w = e.target.closest(".w");
    if (w) return showTip(w);
    const row = e.target.closest(".row");
    document.querySelectorAll(".row.hi").forEach((n) => n !== row && n.classList.remove("hi"));
    if (row) row.classList.add("hi");
  });
  app.addEventListener("mouseout", (e) => {
    const to = e.relatedTarget;
    if (e.target.closest(".w") && !(to && to.closest && (to.closest(".w") || to.closest("#tip")))) hideTip();
    if (!to || !app.contains(to)) if (!pinned) clearHi();
  });

  document.addEventListener("click", (e) => {
    const fbw = e.target.closest("[data-fbword]");
    if (fbw) {
      const t = tokens[+fbw.dataset.fbword];
      openFbForm({ side: "原文", s: String(t.sNo), quote: t.text, gloss: t.gloss });
      hideTip(true);
      return;
    }
    const w = e.target.closest(".w");
    if (w && !hasSelection()) {
      if (pinned === w) return hideTip(true);
      pinned = null;
      showTip(w);
      pinned = w;
      tip.classList.add("pinned");
      return;
    }
    if (!e.target.closest("#tip")) hideTip(true);
  });
  app.addEventListener("focusin", (e) => { const w = e.target.closest(".w"); if (w && !pinned) showTip(w); });
  app.addEventListener("focusout", () => hideTip());
  window.addEventListener("resize", () => { const a = document.querySelector(".w.active"); if (a && !tip.hidden) placeNear(a); });

  /* ═════════════ 反馈：选中文字 ═════════════ */

  const selBtn = $("sel-fb");
  let selCtx = null;

  function hasSelection() {
    const s = getSelection();
    return s && !s.isCollapsed && s.toString().trim().length > 0;
  }

  // 去掉拼音 <rt> 和句号角标后的纯文字
  function rangeText(range) {
    const frag = range.cloneContents();
    frag.querySelectorAll("rt, .no").forEach((n) => n.remove());
    return frag.textContent.replace(/\s+/g, "").trim();
  }

  function selectionContext() {
    if (!hasSelection()) return null;
    const sel = getSelection();
    const range = sel.getRangeAt(0);
    const node = (n) => (n.nodeType === 1 ? n : n.parentElement);
    const a = node(range.startContainer), b = node(range.endContainer);
    const colA = a && a.closest(".orig, .trans"), colB = b && b.closest(".orig, .trans");
    if (!colA || !colB || !app.contains(colA)) return null;
    const side = colA.classList.contains("orig") ? "原文" : "译文";
    const sA = colA.closest(".row").dataset.s, sB = colB.closest(".row").dataset.s;
    const quote = rangeText(range);
    if (!quote) return null;
    return { side, s: sA === sB ? sA : `${sA}-${sB}`, quote, rect: range.getBoundingClientRect() };
  }

  let selTimer = 0;
  document.addEventListener("selectionchange", () => {
    clearTimeout(selTimer);
    selTimer = setTimeout(() => {
      selCtx = selectionContext();
      if (!selCtx) return (selBtn.hidden = true);
      const r = selCtx.rect;
      selBtn.hidden = false;
      const bw = selBtn.offsetWidth;
      selBtn.style.left = Math.max(8, Math.min(r.right + scrollX - bw, scrollX + document.documentElement.clientWidth - bw - 8)) + "px";
      selBtn.style.top = r.bottom + scrollY + 8 + "px";
    }, 120);
  });
  selBtn.addEventListener("mousedown", (e) => e.preventDefault()); // 不让按钮抢走选区
  selBtn.addEventListener("click", () => {
    if (!selCtx) return;
    const { side, s, quote } = selCtx;
    selBtn.hidden = true;
    openFbForm({ side, s, quote });
  });

  /* ═════════════ 反馈：表单 ═════════════ */

  const dlg = $("fbdlg");
  let draft = null;

  function openFbForm(ctx) {
    if (!current || !DB[current]) return;
    draft = ctx;
    const a = DB[current];
    $("fb-where").textContent = `《${a.title}》 · 第 ${ctx.s} 句 · ${ctx.side}${ctx.gloss ? ` · 现释义：${ctx.gloss}` : ""}`;
    $("fb-quote").value = ctx.quote;
    $("fb-text").value = "";
    const def = ctx.side === "译文" ? "译文不准" : ctx.gloss ? "注释有误" : "分词不当";
    dlg.querySelectorAll('input[name="kind"]').forEach((r) => (r.checked = r.value === def));
    $("fb-submit").textContent = store.mode !== "db" && ISSUES_REPO ? "提交到 GitHub" : "保存反馈";
    $("fb-gh-hint").hidden = !(store.mode !== "db" && ISSUES_REPO);
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    setTimeout(() => $("fb-text").focus(), 30);
  }
  $("fb-cancel").addEventListener("click", () => dlg.close());
  $("fbform").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!draft) return;
    const a = DB[current];
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const rec = {
      article: current,
      title: a.title,
      s: draft.s,
      side: draft.side,
      quote: $("fb-quote").value.trim(),
      gloss: draft.gloss || "",
      kind: (dlg.querySelector('input[name="kind"]:checked') || {}).value || "其他",
      text: $("fb-text").value.trim(),
      status: "open",
      at: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`,
      ts: now.getTime(),
    };
    if (!rec.text && !rec.quote) return;
    // 不在 claude.ai 里：先同步打开 GitHub 新建 Issue 页（必须在点击当下打开，否则会被拦截弹窗）
    const gh = store.mode !== "db" ? issueUrl(rec) : "";
    if (gh) window.open(gh, "_blank", "noopener");
    $("fb-submit").disabled = true;
    try {
      await store.add(rec);
      dlg.close();
      getSelection().removeAllRanges();
      toast(store.mode === "db" ? "已保存反馈" : gh ? "已打开 GitHub，请在新页面点“Submit new issue”（没弹出就到“反馈”列表点“提交到 GitHub”）" : "已保存在本机浏览器");
    } catch (err) {
      toast("保存失败：" + (err && (err.message || err.code) || "未知错误"));
    } finally {
      $("fb-submit").disabled = false;
    }
  });

  /* ═════════════ 反馈：存储 ═════════════ */
  // 优先存到 artifact 数据库（claude.use("db")，集合 feedback）；不可用时存 localStorage。

  const LS_KEY = "gwgz.feedback.v1";
  const lsRead = () => { try { return JSON.parse(localStorage.getItem(LS_KEY) || "[]"); } catch (e) { return []; } };
  const lsWrite = (arr) => { try { localStorage.setItem(LS_KEY, JSON.stringify(arr)); } catch (e) {} };

  const store = {
    mode: "local",
    items: lsRead().map((x) => Object.assign({ _id: "l" + x.ts }, x)),
    db: null,
    async add(rec) {
      if (this.db) return void (await this.db.collection("feedback").add(rec));
      const arr = lsRead(); arr.push(rec); lsWrite(arr);
      this.items.push(Object.assign({ _id: "l" + rec.ts }, rec));
      onStoreChange();
    },
    async remove(_id) {
      if (this.db && !_id.startsWith("l")) return void (await this.db.doc("feedback/" + _id).delete());
      const ts = +_id.slice(1);
      lsWrite(lsRead().filter((x) => x.ts !== ts));
      this.items = this.items.filter((x) => x._id !== _id);
      onStoreChange();
    },
    async toggle(_id) {
      const it = this.items.find((x) => x._id === _id);
      if (!it) return;
      const status = it.status === "done" ? "open" : "done";
      if (this.db && !_id.startsWith("l")) return void (await this.db.doc("feedback/" + _id).update({ status }));
      lsWrite(lsRead().map((x) => (x.ts === it.ts ? Object.assign({}, x, { status }) : x)));
      it.status = status;
      onStoreChange();
    },
  };

  function onStoreChange() {
    const open = store.items.filter((x) => x.status !== "done");
    $("fb-count").textContent = open.length;
    markRowsWithFeedback();
    if (!$("fbpanel").hidden) renderFbList();
  }

  function markRowsWithFeedback() {
    const set = new Set();
    store.items.filter((x) => x.article === current && x.status !== "done").forEach((x) => {
      const [a, b] = String(x.s).split("-").map(Number);
      for (let i = a; i <= (b || a); i++) set.add(String(i));
    });
    document.querySelectorAll(".row").forEach((r) => r.classList.toggle("has-fb", set.has(r.dataset.s)));
  }

  let fbScope = "this";
  function renderFbList() {
    $("fb-store").textContent =
      store.mode === "db"
        ? "反馈保存在本页面的数据库中，Claude 可以直接读取并据此修改。"
        : ISSUES_REPO
        ? "反馈以 GitHub Issue 提交到仓库（需登录 GitHub 并在打开的页面点提交）；下面是本机浏览器里留的副本。"
        : "当前反馈只保存在本机浏览器里；在 claude.ai 打开本页时会同步到数据库。";
    let list = store.items.slice().sort((a, b) => b.ts - a.ts);
    if (fbScope === "this") list = list.filter((x) => x.article === current);
    if (!list.length) {
      $("fb-list").innerHTML = `<p class="fb-empty">${fbScope === "this" ? "本篇还没有反馈。<br>在原文或译文里选中文字，点“✎ 反馈”即可添加。" : "还没有反馈。"}</p>`;
      return;
    }
    $("fb-list").innerHTML = list
      .map(
        (x) => `<div class="fb-item${x.status === "done" ? " done" : ""}">
        <div class="meta"><span class="kind">${esc(x.kind)}</span><a href="#${esc(x.article)}">《${esc(x.title)}》</a><span>第${esc(x.s)}句 · ${esc(x.side)}</span><span style="margin-left:auto">${esc(x.at)}</span></div>
        ${x.quote ? `<div class="quote">${esc(x.quote)}</div>` : ""}
        ${x.gloss ? `<div class="meta">现释义：${esc(x.gloss)}</div>` : ""}
        ${x.text ? `<div class="text">${esc(x.text)}</div>` : ""}
        <div class="ops"><button data-fbtoggle="${esc(x._id)}">${x.status === "done" ? "标为未处理" : "标为已处理"}</button><button data-fbdel="${esc(x._id)}">删除</button>${store.mode !== "db" && ISSUES_REPO && x._id.startsWith("l") ? `<a class="gh" href="${esc(issueUrl(x))}" target="_blank" rel="noopener">提交到 GitHub</a>` : ""}</div>
      </div>`
      )
      .join("");
  }

  $("fb-list").addEventListener("click", async (e) => {
    const d = e.target.closest("[data-fbdel]"), t = e.target.closest("[data-fbtoggle]");
    try {
      if (d) await store.remove(d.dataset.fbdel);
      if (t) await store.toggle(t.dataset.fbtoggle);
    } catch (err) { toast("操作失败"); }
  });
  document.querySelectorAll("[data-fbscope]").forEach((b) =>
    b.addEventListener("click", () => {
      fbScope = b.dataset.fbscope;
      document.querySelectorAll("[data-fbscope]").forEach((x) => x.classList.toggle("on", x === b));
      renderFbList();
    })
  );
  $("fb-copy").addEventListener("click", async () => {
    const data = store.items.map(({ _id, ...x }) => x);
    try { await navigator.clipboard.writeText(JSON.stringify(data, null, 2)); toast(`已复制 ${data.length} 条反馈`); }
    catch (e) { toast("复制失败，请在 claude.ai 打开本页"); }
  });

  // 连接数据库
  (async () => {
    if (!window.claude || !window.claude.use) return;
    let db = null;
    try { db = await window.claude.use("db"); } catch (e) { db = null; }
    if (!db) return;
    store.db = db;
    store.mode = "db";
    // 把之前存在本机的反馈搬进数据库
    const local = lsRead();
    for (const rec of local) { try { await db.collection("feedback").add(rec); } catch (e) { break; } }
    if (local.length) lsWrite([]);
    db.collection("feedback").onSnapshot(
      (snap) => {
        store.items = snap.docs.map((d) => Object.assign({ _id: d.id }, d.data()));
        onStoreChange();
      },
      () => { store.mode = "local"; store.db = null; }
    );
  })();

  /* ═════════════ 顶栏与杂项 ═════════════ */

  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => (t.hidden = true), 2200);
  }

  function setupControls() {
    const body = document.body;
    const py = $("opt-pinyin"), tags = $("opt-tags");
    const sync = () => {
      body.classList.toggle("no-pinyin", !py.checked);
      body.classList.toggle("show-tags", tags.checked);
    };
    py.addEventListener("change", sync);
    tags.addEventListener("change", sync);
    sync();
    document.querySelectorAll(".seg [data-view]").forEach((b) =>
      b.addEventListener("click", () => {
        document.querySelectorAll(".seg [data-view]").forEach((x) => x.classList.toggle("on", x === b));
        body.classList.remove("view-both", "view-orig", "view-trans");
        body.classList.add("view-" + b.dataset.view);
      })
    );
    $("btn-toc").addEventListener("click", () => ($("toc").hidden ? openDrawer("toc") : closeDrawers()));
    $("btn-fb").addEventListener("click", () => ($("fbpanel").hidden ? openDrawer("fbpanel") : closeDrawers()));
    $("scrim").addEventListener("click", closeDrawers);
    document.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", closeDrawers));
    $("toc-q").addEventListener("input", renderTocDrawer);
    $("toc-done").addEventListener("change", renderTocDrawer);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { hideTip(true); closeDrawers(); }
    });
  }

  setupControls();
  onStoreChange();
  window.addEventListener("hashchange", route);
  route();
})();
