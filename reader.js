/* 信的“逐字阅读”：全屏纸张 + 楷体 + 一个字一个字地出现。
 * 用法：LoveReader.open({ head, text, onStart, onClose, onSong })
 *  - head：顶部小标题（纯文本）
 *  - text：信的正文（纯文本，只用 textContent 写入页面，不会当 HTML 解析）
 *  - onStart：第一次开始读时调用（用于启动信里配的歌，只在首次打开时调用，重读不会再调）
 *  - onSong：传了就会显示一个 ♪ 按钮，点击时调用；LoveReader.setSongOn(true/false) 更新它的亮灭
 */
(function () {
  "use strict";

  let cur = null; // 当前打开的阅读器（同一时间只有一个）

  const reduced = () => {
    try {
      return !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (e) {
      return false;
    }
  };
  const rand = (a, b) => a + Math.random() * (b - a);

  // 每个字之后的额外停顿：逗号稍停，句号更久
  function pauseAfter(ch) {
    if (/[，、,：:]/.test(ch)) return 200;
    if (/[。！？；!?;.]/.test(ch)) return 420;
    if (/[…—]/.test(ch)) return 260;
    return 0;
  }

  function open(opts = {}) {
    if (cur) cur.close(true);
    const text = String(opts.text || "").replace(/\r\n?/g, "\n");
    const lines = text.split("\n").map((l) => l.replace(/\s+$/, "")).filter((l) => l.trim() !== "");
    if (!lines.length) return null;

    const root = document.createElement("div");
    root.className = "lr";
    root.id = "letterReader";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "阅读信件");
    root.innerHTML = `
      <button type="button" class="lr-x" aria-label="关闭">✕</button>
      <button type="button" class="lr-song" aria-label="播放或暂停这封信的歌" hidden>♪</button>
      <div class="lr-scroll">
        <article class="lr-paper">
          <p class="lr-head"></p>
          <div class="lr-body"></div>
        </article>
      </div>
      <div class="lr-bar">
        <button type="button" class="lr-btn lr-skip">跳过 · 直接显示全文</button>
        <button type="button" class="lr-btn lr-replay">↻ 再读一遍</button>
      </div>`;
    const q = (s) => root.querySelector(s);
    const scroller = q(".lr-scroll");
    const body = q(".lr-body");
    const skipBtn = q(".lr-skip");
    q(".lr-head").textContent = opts.head || "";
    if (!opts.head) q(".lr-head").hidden = true;

    // 每一段：已出现的字 + 隐藏的“占位字”。占位字让整页的排版一开始就是最终样子，打字时不会来回跳。
    const cursor = document.createElement("i");
    cursor.className = "lr-cur";
    cursor.setAttribute("aria-hidden", "true");
    const paras = lines.map((line, i) => {
      const p = document.createElement("p");
      if (i === 0 && /[：:]$/.test(line.trim()) && line.trim().length <= 16) p.className = "lr-greet";
      else if (i === lines.length - 1 && i > 0 && line.trim().length <= 24 && !/[，。！？、；,.!?]/.test(line)) p.className = "lr-sign";
      const typed = document.createTextNode("");
      const ghost = document.createTextNode(line);
      const t = document.createElement("span");
      t.className = "lr-t";
      t.appendChild(typed);
      const g = document.createElement("span");
      g.className = "lr-g";
      g.setAttribute("aria-hidden", "true");
      g.appendChild(ghost);
      p.append(t, g);
      body.appendChild(p);
      return { p, g, typed, ghost, full: line, rest: line };
    });
    document.body.appendChild(root);

    let pi = 0;
    let timer = 0;
    let finished = false;
    let manualAt = 0;
    let started = false;
    let closed = false;

    const place = () => {
      const P = paras[Math.min(pi, paras.length - 1)];
      P.p.insertBefore(cursor, P.g);
    };
    const follow = () => {
      if (Date.now() - manualAt < 2500) return;
      try {
        const r = cursor.getBoundingClientRect();
        const sr = scroller.getBoundingClientRect();
        if (r.bottom > sr.top + sr.height * 0.72) {
          const top = scroller.scrollTop + (r.bottom - (sr.top + sr.height * 0.5));
          if (scroller.scrollTo) scroller.scrollTo({ top, behavior: "smooth" });
          else scroller.scrollTop = top;
        }
      } catch (e) {}
    };
    const finish = () => {
      finished = true;
      clearTimeout(timer);
      root.classList.add("done");
      skipBtn.hidden = true;
      cursor.remove();
    };
    const showAll = () => {
      clearTimeout(timer);
      paras.forEach((P) => {
        P.typed.data = P.full;
        P.ghost.data = "";
        P.rest = "";
      });
      finish();
    };
    const step = () => {
      if (closed) return;
      if (pi >= paras.length) return finish();
      const P = paras[pi];
      // 空白字符不单独停顿，跟着下一个字一起出现
      let chunk = "";
      let last = "";
      do {
        const ch = Array.from(P.rest)[0];
        if (ch === undefined) break;
        chunk += ch;
        last = ch;
        P.rest = P.rest.slice(ch.length);
      } while (/\s/.test(last) && P.rest);
      P.typed.data += chunk;
      P.ghost.data = P.rest;
      let delay = rand(70, 110) + pauseAfter(last);
      if (!P.rest) {
        pi++;
        if (pi >= paras.length) return finish();
        delay += 650; // 换段多停一会儿
        place();
      }
      follow();
      timer = setTimeout(step, delay);
    };
    const begin = () => {
      clearTimeout(timer);
      finished = false;
      pi = 0;
      root.classList.remove("done");
      skipBtn.hidden = false;
      paras.forEach((P) => {
        P.typed.data = "";
        P.rest = P.full;
        P.ghost.data = P.full;
      });
      scroller.scrollTop = 0;
      manualAt = 0;
      if (reduced()) return showAll();
      place();
      timer = setTimeout(step, 700);
    };

    const close = (instant) => {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      document.removeEventListener("keydown", onKey);
      if (cur && cur.root === root) cur = null;
      const done = () => {
        root.remove();
        try {
          if (opts.onClose) opts.onClose();
        } catch (e) {
          console.warn("reader onClose failed", e);
        }
      };
      if (instant === true) return done();
      root.classList.remove("on");
      setTimeout(done, 450);
    };
    const onKey = (e) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);

    q(".lr-x").addEventListener("click", () => close());
    skipBtn.addEventListener("click", () => {
      showAll();
      scroller.scrollTo ? scroller.scrollTo({ top: 0, behavior: "smooth" }) : (scroller.scrollTop = 0);
    });
    q(".lr-replay").addEventListener("click", begin);
    ["touchstart", "wheel", "pointerdown"].forEach((ev) => scroller.addEventListener(ev, () => (manualAt = Date.now()), { passive: true }));
    const songBtn = q(".lr-song");
    if (opts.onSong) {
      songBtn.hidden = false;
      songBtn.addEventListener("click", () => {
        try {
          opts.onSong();
        } catch (e) {
          console.warn("reader song failed", e);
        }
      });
    }

    cur = { root, close, songBtn };
    requestAnimationFrame(() => {
      root.classList.add("on");
      if (!started) {
        started = true;
        try {
          if (opts.onStart) opts.onStart();
        } catch (e) {
          console.warn("reader onStart failed", e);
        }
      }
      begin();
    });
    return cur;
  }

  window.LoveReader = {
    open,
    isOpen: () => !!cur,
    setSongOn(on) {
      if (cur && cur.songBtn) cur.songBtn.classList.toggle("on", !!on);
    },
  };
})();
