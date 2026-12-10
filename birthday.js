// 生日特效：拆礼物 → 吹蜡烛 → 许愿，外加整天都在飘的彩带和气球。
// 全部用 Canvas / CSS / WebAudio 画出来，没有任何外部图片或音频文件。
(function () {
  const PALETTE = ["#e7c98f", "#f2a7a0", "#9fd8cb", "#a9c8f2", "#f7ecd9", "#d9768a", "#f7d774", "#c9a6f0"];
  const GLYPHS = ["🎂", "🎈", "🎁", "✨", "🍰", "💫", "🌟", "🎉"];
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- 粒子画布：彩带、气球、烟花、星星、飘动的小图标 ----------
  function makeStage(canvas, o = {}) {
    const ctx = canvas.getContext("2d");
    const maxConfetti = o.maxConfetti || 140;
    const maxBalloons = o.maxBalloons || 9;
    const confetti = [];
    const balloons = [];
    const sparks = [];
    const glyphs = [];
    let stars = [];
    const state = { rain: 0, balloons: 0, glyphs: false, fireworks: 0 };
    const timers = [];
    let W = 0;
    let H = 0;
    let raf = 0;
    let running = false;
    let fwTimer = 0;

    function resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      canvas.width = Math.max(1, Math.floor(W * dpr));
      canvas.height = Math.max(1, Math.floor(H * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (o.stars) {
        stars = Array.from({ length: Math.round((W * H) / 9000) }, () => ({
          x: rand(0, W), y: rand(0, H), r: rand(0.6, 1.8), p: rand(0, 6.28), s: rand(0.02, 0.06),
        }));
      }
    }

    function addConfetti(x, y, n, burst) {
      for (let i = 0; i < n; i++) {
        if (confetti.length >= maxConfetti + (burst ? 160 : 0)) break;
        const a = rand(0, Math.PI * 2);
        const v = burst ? rand(3, 10) : 0;
        confetti.push({
          x: burst ? x : rand(0, W), y: burst ? y : -12,
          vx: burst ? Math.cos(a) * v : rand(-0.6, 0.6), vy: burst ? Math.sin(a) * v - 4 : rand(0.8, 2.2),
          w: rand(5, 10), h: rand(9, 17), rot: rand(0, 6.28), vr: rand(-0.2, 0.2),
          flip: rand(0, 6.28), shape: Math.floor(rand(0, 3)), c: pick(PALETTE), t: rand(0, 6.28), burst,
        });
      }
    }
    // edges 模式：气球只在左右两侧的空白带里飘，不挡住中间的文字和蛋糕
    function edgeX() {
      const safe = Math.max(W / 2 - 150, 40); // 文字和蛋糕大约占中间 300px，两边剩下的空白宽度
      const hi = Math.max(safe - 10, 14);
      return Math.random() < 0.5 ? rand(6, hi) : W - rand(6, hi);
    }
    function addBalloon(x) {
      if (balloons.length >= maxBalloons) return;
      balloons.push({ x: o.edges ? edgeX() : x ?? rand(30, W - 30), y: H + 80, r: rand(20, 32) * (o.small || o.edges ? 0.7 : 1), vy: rand(0.7, 1.5), t: rand(0, 6.28), c: pick(PALETTE) });
    }
    function addGlyph() {
      if (glyphs.length > 12) return;
      glyphs.push({ x: o.edges ? edgeX() : rand(20, W - 20), y: H + 30, vy: rand(0.5, 1.2), t: rand(0, 6.28), g: pick(GLYPHS), size: rand(18, 30) });
    }
    function firework(x, y, color) {
      const c = color || pick(PALETTE);
      for (let i = 0; i < 64; i++) {
        const a = (Math.PI * 2 * i) / 64;
        const v = 2.2 + (i % 2) * 1.4 + rand(0, 0.6);
        sparks.push({ x, y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c, w: 2, d: rand(0.012, 0.02) });
      }
      for (let i = 0; i < 18; i++) {
        const a = rand(0, Math.PI * 2);
        const v = rand(0.5, 3.6);
        sparks.push({ x, y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c: "#fff6dc", w: 1.4, d: rand(0.02, 0.03) });
      }
    }

    function drawBalloon(b) {
      const sway = Math.sin(b.t) * 8;
      const x = b.x + sway;
      const y = b.y;
      const bot = y + b.r * 1.2;
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = "rgba(255,255,255,.45)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, bot + 4);
      ctx.quadraticCurveTo(x - sway * 1.1, bot + 30, x + sway * 0.5, bot + 62);
      ctx.stroke();
      ctx.fillStyle = b.c;
      ctx.beginPath();
      ctx.ellipse(x, y, b.r, b.r * 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,.12)";
      ctx.beginPath();
      ctx.ellipse(x + b.r * 0.2, y + b.r * 0.25, b.r * 0.8, b.r * 1.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = b.c;
      ctx.beginPath();
      ctx.ellipse(x - b.r * 0.1, y - b.r * 0.1, b.r * 0.82, b.r * 1.02, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.55)";
      ctx.beginPath();
      ctx.ellipse(x - b.r * 0.4, y - b.r * 0.55, b.r * 0.2, b.r * 0.34, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = b.c;
      ctx.beginPath();
      ctx.moveTo(x, bot - 1);
      ctx.lineTo(x - 5, bot + 6);
      ctx.lineTo(x + 5, bot + 6);
      ctx.closePath();
      ctx.fill();
    }

    function frame() {
      if (!running) return;
      ctx.clearRect(0, 0, W, H);
      for (const s of stars) {
        s.p += s.s;
        ctx.globalAlpha = 0.25 + 0.75 * Math.abs(Math.sin(s.p));
        ctx.fillStyle = "#f3dfae";
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = glyphs.length - 1; i >= 0; i--) {
        const g = glyphs[i];
        g.y -= g.vy;
        g.t += 0.03;
        if (g.y < -40) { glyphs.splice(i, 1); continue; }
        ctx.globalAlpha = 0.85;
        ctx.font = `${g.size}px sans-serif`;
        ctx.fillText(g.g, g.x + Math.sin(g.t) * 14, g.y);
      }
      for (let i = balloons.length - 1; i >= 0; i--) {
        const b = balloons[i];
        b.y -= b.vy;
        b.t += 0.03;
        if (b.y < -b.r * 3) { balloons.splice(i, 1); continue; }
        drawBalloon(b);
      }
      for (let i = confetti.length - 1; i >= 0; i--) {
        const p = confetti[i];
        p.t += 0.05;
        p.vy = Math.min(p.vy + (p.burst ? 0.16 : 0.02), p.burst ? 4.2 : 2.6);
        p.vx *= 0.985;
        p.x += p.vx + Math.sin(p.t) * 0.5;
        p.y += p.vy;
        p.rot += p.vr;
        p.flip += 0.16;
        if (p.y > H + 20) { confetti.splice(i, 1); continue; }
        ctx.save();
        ctx.globalAlpha = 0.95;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(p.flip));
        ctx.fillStyle = p.c;
        if (p.shape === 1) {
          ctx.beginPath();
          ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 2) {
          ctx.fillRect(-p.w / 4, -p.h, p.w / 2, p.h * 2);
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        ctx.restore();
      }
      ctx.lineCap = "round";
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.px = s.x;
        s.py = s.y;
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.985;
        s.vy = s.vy * 0.985 + 0.045;
        s.life -= s.d;
        if (s.life <= 0) { sparks.splice(i, 1); continue; }
        ctx.globalAlpha = s.life;
        ctx.strokeStyle = s.c;
        ctx.lineWidth = s.w;
        ctx.beginPath();
        ctx.moveTo(s.px, s.py);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    }

    function fwLoop() {
      if (!running || !state.fireworks) return;
      firework(rand(W * 0.15, W * 0.85), rand(H * 0.12, H * 0.5));
      fwTimer = setTimeout(fwLoop, state.fireworks * rand(0.7, 1.4));
    }

    return {
      state,
      start() {
        if (running) return;
        running = true;
        resize();
        addEventListener("resize", resize);
        timers.push(setInterval(() => state.rain && addConfetti(0, 0, state.rain, false), o.rainEvery || 200));
        timers.push(setInterval(() => state.balloons && addBalloon(), o.balloonEvery || 900));
        timers.push(setInterval(() => state.glyphs && addGlyph(), 1400));
        raf = requestAnimationFrame(frame);
      },
      stop() {
        running = false;
        cancelAnimationFrame(raf);
        clearTimeout(fwTimer);
        timers.forEach(clearInterval);
        removeEventListener("resize", resize);
      },
      burst: (x, y, n) => addConfetti(x, y, n, true),
      firework,
      balloonsRise(n) {
        for (let i = 0; i < n; i++) setTimeout(() => addBalloon(((i + 0.5) / n) * W + rand(-20, 20)), i * 130);
      },
      setFireworks(ms) {
        state.fireworks = ms;
        clearTimeout(fwTimer);
        if (ms) fwLoop();
      },
      size: () => ({ W, H }),
    };
  }

  // ---------- 音乐盒：用 WebAudio 弹一小段《生日快乐》 ----------
  const F = { C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99 };
  const TUNE = [
    ["G4", 0.75], ["G4", 0.25], ["A4", 1], ["G4", 1], ["C5", 1], ["B4", 2],
    ["G4", 0.75], ["G4", 0.25], ["A4", 1], ["G4", 1], ["D5", 1], ["C5", 2],
    ["G4", 0.75], ["G4", 0.25], ["G5", 1], ["E5", 1], ["C5", 1], ["B4", 1], ["A4", 1],
    ["F5", 0.75], ["F5", 0.25], ["E5", 1], ["C5", 1], ["D5", 1], ["C5", 2.5],
  ];
  function playMusicBox() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ac = new AC();
    const master = ac.createGain();
    master.gain.value = 0.2;
    master.connect(ac.destination);
    const beat = 0.5;
    let t = ac.currentTime + 0.15;
    for (const [n, b] of TUNE) {
      const f = F[n];
      const dur = b * beat;
      [[1, 1], [2, 0.28], [3, 0.1]].forEach(([mul, vol]) => {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = "sine";
        osc.frequency.value = f * mul;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.7, dur * 1.6));
        osc.connect(g);
        g.connect(master);
        osc.start(t);
        osc.stop(t + Math.max(0.8, dur * 1.7));
      });
      t += dur;
    }
    return {
      mute(m) { master.gain.value = m ? 0 : 0.2; },
      close() { try { ac.close(); } catch (e) { /* ignore */ } },
    };
  }

  // ---------- 蛋糕（SVG）----------
  function cakeSVG(age) {
    const xs = [102, 126, 150, 174, 198];
    const candle = (x, i) => `
      <rect x="${x - 4}" y="66" width="8" height="42" rx="2" fill="${i % 2 ? "#f2a7a0" : "#9fd8cb"}"/>
      <rect x="${x - 4}" y="78" width="8" height="5" fill="rgba(255,255,255,.55)"/><rect x="${x - 4}" y="92" width="8" height="5" fill="rgba(255,255,255,.55)"/>
      <path d="M${x} 66 v-6" stroke="#4a3a34" stroke-width="1.4"/>
      <g transform="translate(${x},58)">
        <g class="bd-flame" style="animation-delay:${(i * 0.07).toFixed(2)}s">
          <circle r="15" cy="-3" fill="rgba(255,214,120,.28)"/>
          <ellipse rx="5.5" ry="10" cy="-4" fill="#ffc94d"/><ellipse rx="3" ry="6" cy="-2" fill="#fff3c0"/>
        </g>
        <g class="bd-smoke">
          <circle r="3" fill="#d8ccd0" style="animation-delay:${(i * 0.12).toFixed(2)}s"/>
          <circle r="2.4" cx="3" fill="#d8ccd0" style="animation-delay:${(i * 0.12 + 0.5).toFixed(2)}s"/>
        </g>
      </g>`;
    const berries = [96, 120, 180, 204].map((x) => `
      <g transform="translate(${x},108)"><ellipse rx="9" ry="8" fill="#e0475b"/><ellipse rx="3" ry="2" cx="-3" cy="-3" fill="rgba(255,255,255,.5)"/>
      <path d="M-5 -7 l5 -4 l5 4 l-5 2z" fill="#4f9a62"/></g>`).join("");
    const sprinkles = Array.from({ length: 26 }, (_, i) => {
      const x = 54 + ((i * 37) % 192);
      const y = 214 + ((i * 53) % 28);
      return `<rect x="${x}" y="${y}" width="6" height="2.4" rx="1.2" fill="${PALETTE[i % PALETTE.length]}" transform="rotate(${(i * 47) % 180} ${x} ${y})"/>`;
    }).join("");
    return `<svg viewBox="0 0 300 290" class="bd-cake-svg" aria-label="生日蛋糕">
      <ellipse cx="150" cy="268" rx="138" ry="15" fill="rgba(0,0,0,.35)"/>
      <ellipse cx="150" cy="259" rx="132" ry="15" fill="#efe3d0"/><ellipse cx="150" cy="256" rx="124" ry="11" fill="#fbf3e6"/>
      <rect x="40" y="168" width="220" height="88" rx="16" fill="#f8e1c6"/>
      <path d="M40 184 Q40 166 58 166 H242 Q260 166 260 184 V196 Q250 196 248 210 Q246 196 236 196 Q226 196 224 218 Q222 196 212 196 Q202 196 200 208 Q198 196 188 196 Q178 196 176 214 Q174 196 164 196 Q154 196 152 209 Q150 196 140 196 Q130 196 128 216 Q126 196 116 196 Q106 196 104 208 Q102 196 92 196 Q82 196 80 214 Q78 196 68 196 Q58 196 56 208 Q54 196 40 196 Z" fill="#d97b8a"/>
      ${sprinkles}
      <rect x="76" y="108" width="148" height="62" rx="14" fill="#fff4e6"/>
      <path d="M76 122 Q76 107 90 107 H210 Q224 107 224 122 V130 Q216 130 214 142 Q212 130 204 130 Q196 130 194 146 Q192 130 184 130 Q176 130 174 140 Q172 130 164 130 Q156 130 154 144 Q152 130 144 130 Q136 130 134 142 Q132 130 124 130 Q116 130 114 146 Q112 130 104 130 Q96 130 94 140 Q92 130 84 130 Q78 130 76 138 Z" fill="#e7a0aa"/>
      ${age ? `<text x="150" y="159" text-anchor="middle" font-size="22" font-family="Georgia,serif" font-style="italic" fill="#b39158">${age}</text>` : ""}
      ${berries}
      ${xs.map(candle).join("")}
    </svg>`;
  }

  function el(html) {
    const d = document.createElement("div");
    d.innerHTML = html.trim();
    return d.firstChild;
  }

  // ---------- 开场：拆礼物 → 蛋糕 → 许愿 ----------
  function open(opts = {}) {
    if (document.getElementById("bday")) return;
    const root = el(`
      <div class="bday" id="bday" role="dialog" aria-label="生日祝福">
        <canvas class="bd-cv"></canvas>
        <button type="button" class="bd-skip">跳过</button>
        <button type="button" class="bd-mute" hidden aria-label="静音">♪</button>
        <section class="bd-scene bd-s0 on">
          <p class="bd-date"></p>
          <h2 class="bd-h">有一份礼物<br />送给你</h2>
          <div class="bd-gift" tabindex="0" role="button" aria-label="拆开礼物">
            <div class="bd-glow"></div><div class="bd-box"></div><div class="bd-lid"></div>
          </div>
          <p class="bd-hint">点一下，拆开它</p>
        </section>
        <section class="bd-scene bd-s1">
          <p class="bd-en">Happy Birthday</p>
          <h2 class="bd-name"></h2>
          <p class="bd-age"></p>
          <div class="bd-cake" role="button" tabindex="0" aria-label="吹蜡烛">${cakeSVG(opts.age || "")}</div>
          <p class="bd-sub"></p>
          <p class="bd-hint bd-blow">轻点蛋糕，吹灭蜡烛，许一个愿</p>
          <div class="bd-wish">
            <p class="bd-wish-t">愿望，一定会实现 ✨</p>
            <div class="bd-btns"></div>
          </div>
        </section>
      </div>`);
    document.body.appendChild(root);
    document.body.classList.add("bday-open");
    const $ = (s) => root.querySelector(s);

    // opts.early = true：生日前一天的“提前庆祝”；日期那一行永远显示生日本身（opts.dateText，如 "12 · 06"）
    const now = new Date();
    $(".bd-date").textContent = opts.dateText || `${String(now.getMonth() + 1).padStart(2, "0")} · ${String(now.getDate()).padStart(2, "0")}`;
    $(".bd-name").textContent = opts.name || "";
    $(".bd-age").textContent = (opts.age ? `${opts.age} 岁生日快乐` : "生日快乐") + (opts.early ? " · 提前庆祝" : "");
    if (opts.early) $(".bd-h").innerHTML = "有一份礼物<br />提前送给你";
    else if (opts.after) $(".bd-h").innerHTML = "这份生日礼物<br />一直为你留着";
    const lines = [];
    if (opts.aliveDays > 0) lines.push(`你来到这个世界 ${opts.aliveDays.toLocaleString("zh-CN")} 天了`);
    if (opts.togetherDays > 0) lines.push(`其中 ${opts.togetherDays.toLocaleString("zh-CN")} 天，有我陪着你`);
    $(".bd-sub").innerHTML = lines.map((t) => `<span>${t.replace(/[<>&]/g, "")}</span>`).join("");

    const btns = $(".bd-btns");
    const mk = (cls, text, fn) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = cls;
      b.textContent = text;
      b.addEventListener("click", fn);
      btns.appendChild(b);
    };

    const stage = makeStage($(".bd-cv"), { stars: true, maxConfetti: 150, maxBalloons: 9, edges: true });
    stage.start();
    stage.state.glyphs = true;
    stage.setFireworks(0);
    let audio = null;
    let closed = false;
    let step = 0;

    function close(next) {
      if (closed) return;
      closed = true;
      root.classList.add("bye");
      document.body.classList.remove("bday-open");
      removeEventListener("keydown", onKey);
      setTimeout(() => {
        stage.stop();
        if (audio) audio.close();
        root.remove();
        if (opts.onClose) opts.onClose();
        if (typeof next === "function") next();
      }, 650);
    }
    function onKey(e) {
      if (e.key === "Escape") close();
    }
    addEventListener("keydown", onKey);

    function unwrap() {
      if (step) return;
      step = 1;
      root.classList.add("opened");
      if (opts.pauseMusic) opts.pauseMusic();
      audio = reduced() ? null : playMusicBox();
      if (audio) {
        const m = $(".bd-mute");
        m.hidden = false;
        let muted = false;
        m.addEventListener("click", () => {
          muted = !muted;
          audio.mute(muted);
          m.classList.toggle("off", muted);
        });
      }
      const { W, H } = stage.size();
      stage.burst(W / 2, H * 0.52, 150);
      stage.firework(W * 0.3, H * 0.3);
      setTimeout(() => stage.firework(W * 0.72, H * 0.26), 350);
      if (navigator.vibrate) navigator.vibrate(30);
      setTimeout(() => {
        $(".bd-s0").classList.remove("on");
        $(".bd-s1").classList.add("on");
        stage.balloonsRise(8);
        stage.state.balloons = 1;
        stage.state.rain = 1;
        step = 2;
      }, 1150);
    }

    function blow() {
      if (step !== 2) return;
      step = 3;
      root.classList.add("out");
      if (navigator.vibrate) navigator.vibrate([20, 40, 20]);
      const { W, H } = stage.size();
      stage.state.rain = 4;
      stage.burst(W / 2, H * 0.45, 140);
      [0, 280, 560, 900, 1300].forEach((d, i) => setTimeout(() => stage.firework(W * [0.5, 0.2, 0.8, 0.35, 0.65][i], H * [0.28, 0.35, 0.3, 0.2, 0.24][i]), d));
      setTimeout(() => {
        stage.state.rain = 2;
        stage.setFireworks(1800);
      }, 2200);
    }

    if (opts.onLetter) mk("bd-btn main", "✉ 去看我写给你的信", () => close(opts.onLetter));
    mk("bd-btn", "进入我们的小站", () => close(opts.onEnter));

    const gift = $(".bd-gift");
    gift.addEventListener("click", unwrap);
    gift.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && unwrap());
    const cake = $(".bd-cake");
    cake.addEventListener("click", blow);
    cake.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && blow());
    $(".bd-skip").addEventListener("click", () => close(opts.onEnter));
    requestAnimationFrame(() => root.classList.add("in"));
  }

  // ---------- 整天都在飘一点点彩带和气球 ----------
  let ambientStage = null;
  function ambient() {
    if (ambientStage || reduced()) return;
    const cv = document.createElement("canvas");
    cv.className = "bd-ambient";
    document.body.appendChild(cv);
    ambientStage = makeStage(cv, { maxConfetti: 26, maxBalloons: 3, small: true, rainEvery: 650, balloonEvery: 4200 });
    ambientStage.state.rain = 1;
    ambientStage.state.balloons = 1;
    ambientStage.start();
  }

  window.LoveBirthday = { open, ambient };
})();
