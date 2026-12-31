/* 2026-12-31 New Year countdown in the community tab (jjang).
   Until 23:59 KST: hours:minutes:seconds in the sky band. Last minute: 60 -> 1 over the whole room. Then "2027" for a minute, then nothing.
   One-night file: can be deleted from the js list in version.json any time after 2027-01-01. */
(function () {
  var PUBLIC = false;                       /* false = admin mode only */
  var END = Date.UTC(2026, 11, 31, 15, 0, 0);   /* 2027-01-01 00:00:00 in Korea, whatever this computer's time zone */
  var HOLD = 60e3, isAdmin = !window.__APP_VER__;
  try { if (localStorage.getItem("0202Transition.admin") === "1") isAdmin = true; } catch (e) {}
  if (!PUBLIC && !isAdmin) return;
  var tab = document.getElementById("tab-comm"), room = document.getElementById("commRoom");
  if (!tab || !room) return;
  var card = room.closest(".card") || room.parentNode;

  /* ---- time: Korean midnight by the server's clock, so a PC clock that is off still lands together ---- */
  var off = 0, demo = 0, lo = -Infinity, hi = Infinity;
  function real() { return (window.__NY_NOW__ ? window.__NY_NOW__() : Date.now() + off); }
  function now() { return demo ? Date.now() + demo : real(); }
  if (real() > END + HOLD) return;
  var S = "https://dmpfjmcxnvslzsjvhmjh.supabase.co/rest/v1/rpc/t0202_comm_msgs", A = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRtcGZqbWN4bnZzbHpzanZobWpoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMyMjc3NzUsImV4cCI6MjEwODgwMzc3NX0.LIh4M34bh-xchA8EJi_uShDt0ThVDo5fQKxKD11rkGs";
  function sample(n) {
    try {
      var x = new XMLHttpRequest(), t0 = Date.now();
      x.open("POST", S, true); x.timeout = 8000;
      x.setRequestHeader("Content-Type", "application/json"); x.setRequestHeader("apikey", A); x.setRequestHeader("Authorization", "Bearer " + A);
      x.onreadystatechange = function () {
        if (x.readyState !== 2) return;
        var t1 = Date.now(), d = Date.parse(x.getResponseHeader("Date") || "");
        if (!d) return;
        /* the header is cut to whole seconds: the true time was between d and d+1s somewhere between t0 and t1 */
        var a = d - t1, b = d + 1000 - t0;
        if (a > hi || b < lo) { lo = a; hi = b; } else { lo = Math.max(lo, a); hi = Math.min(hi, b); }
        off = Math.round((lo + hi) / 2);
      };
      x.send("{}");
    } catch (e) {}
    if (n > 1) setTimeout(function () { sample(n - 1); }, 1370);
  }
  function resync() { lo = -Infinity; hi = Infinity; sample(6); }
  setTimeout(resync, 1500 + Math.random() * 3000);
  setInterval(function () { if (now() < END) resync(); }, 20 * 60e3);

  function L(k, e, j) { var g = ""; try { g = localStorage.getItem("0202Transition.lang") || ""; } catch (x) {} return g === "en" ? e : g === "ja" ? j : k; }

  /* ---- stage: one canvas, in the sky band or over the room ---- */
  var st = document.createElement("style");
  st.textContent = ".nyBox{position:absolute;left:0;top:0;width:100%;height:100%;z-index:5;overflow:hidden;background:#05060f}" +
    ".nyBox canvas{display:block;width:100%;height:100%}.nyBox.nyBlock{position:relative;height:64px;flex:none;border-radius:10px;margin-bottom:6px}" +
    ".nyBox.nyFull{border-radius:10px;z-index:7}.nyBox.nyAdm{pointer-events:auto;cursor:pointer}#tab-comm{isolation:isolate}#tab-comm:not(.commSide) .card.comm{position:relative}";
  document.head.appendChild(st);
  var box = document.createElement("div"), cv = document.createElement("canvas"), g = cv.getContext("2d");
  box.className = "nyBox"; box.appendChild(cv);
  var W = 0, H = 0, DPR = 1, mode = "";
  function place(full) {
    var sky = room.querySelector(".commSky"), side = tab.classList.contains("commSide"), m;
    if (full && room.offsetHeight > 110) {
      m = "nyFull"; if (box.parentNode !== card) card.appendChild(box);
      box.style.left = room.offsetLeft + "px"; box.style.top = room.offsetTop + "px"; box.style.width = room.offsetWidth + "px"; box.style.height = room.offsetHeight + "px";
    } else {
      box.style.cssText = "";
      if (sky && !side && sky.offsetHeight > 30) { m = "nyBand"; if (box.parentNode !== sky) sky.appendChild(box); }
      else { m = "nyBlock"; if (box.nextSibling !== room) card.insertBefore(box, room); }
    }
    mode = m; box.className = "nyBox " + m + (isAdmin ? " nyAdm" : "");
    var w = box.clientWidth, h = box.clientHeight, r = Math.min(2, window.devicePixelRatio || 1);
    if (w !== W || h !== H || r !== DPR) { W = w; H = h; DPR = r; cv.width = w * r; cv.height = h * r; numKey = ""; seed(); }
  }

  /* ---- gold dust ---- */
  var dust = [], sparks = [], spr = null;
  function sprite() {
    spr = document.createElement("canvas"); spr.width = spr.height = 64; var c = spr.getContext("2d"), q = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    q.addColorStop(0, "rgba(255,240,205,1)"); q.addColorStop(.16, "rgba(255,196,92,.85)"); q.addColorStop(.42, "rgba(226,132,28,.22)"); q.addColorStop(1, "rgba(200,100,10,0)");
    c.fillStyle = q; c.fillRect(0, 0, 64, 64);
  }
  function seed() {
    dust = []; var n = Math.min(90, Math.round(W * H / 700));
    for (var i = 0; i < n; i++) dust.push({ x: Math.random() * W, y: Math.random() * H, v: 3 + Math.random() * 9, s: Math.random(), p: Math.random() * 6.28 });
  }
  function burst(n, x, y, pow) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.283, v = pow * (.12 + Math.pow(Math.random(), 1.6));
      sparks.push({ x: x + Math.cos(a) * 6, y: y + Math.sin(a) * 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0, d: .5 + Math.random() * 1.1, r: .5 + Math.random() * 1.5, c: Math.random() });
    }
    if (sparks.length > 700) sparks.splice(0, sparks.length - 700);
  }
  function glow(x, y, rx, ry, a) { if (a <= 0) return; g.globalAlpha = a; g.drawImage(spr, x - rx, y - ry, rx * 2, ry * 2); }
  /* silky light ribbons behind the number */
  function ribbons(t, a) {
    g.lineWidth = .7;
    for (var k = 0; k < 3; k++) for (var i = 0; i < 16; i++) {
      var ph = t * (.16 + k * .05) + k * 2.1 + i * .045, y0 = H * (.5 + .34 * Math.sin(ph)), y1 = H * (.5 + .52 * Math.sin(ph * 1.3 + 1.7)), y2 = H * (.5 + .5 * Math.sin(ph * .9 + 3.4 + i * .02)), y3 = H * (.5 + .4 * Math.sin(ph * 1.1 + 5));
      g.globalAlpha = a * (1 - Math.abs(i - 8) / 9) * (k === 1 ? .34 : .22);
      g.strokeStyle = k === 2 ? "#a4531a" : i % 5 === 0 ? "#ffd98a" : "#d98a2b";
      g.beginPath(); g.moveTo(-10, y0); g.bezierCurveTo(W * .3, y1 - i * 1.2, W * .62, y2 + i * 1.4, W + 10, y3); g.stroke();
    }
  }

  /* ---- numbers: painted once per change (the glow is the costly part), then only copied ---- */
  var num = document.createElement("canvas"), numKey = "";
  var FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", "Pretendard", sans-serif';
  function paintNum(txt, size) {
    var key = txt + "|" + size + "|" + W + "|" + H; if (key === numKey) return; numKey = key;
    num.width = cv.width; num.height = cv.height;
    var c = num.getContext("2d"); c.scale(DPR, DPR); c.textAlign = "center"; c.textBaseline = "alphabetic"; c.font = "800 " + size + "px " + FONT;
    var dw = 0, i; for (i = 0; i < 10; i++) dw = Math.max(dw, c.measureText(String(i)).width);
    var sl = [], tw = 0; for (i = 0; i < txt.length; i++) { var w = /\d/.test(txt[i]) ? dw : dw * .46; sl.push(w); tw += w; }
    var base = H / 2 + size * .355, x;
    function each(f) { x = W / 2 - tw / 2; for (i = 0; i < txt.length; i++) { f(txt[i], x + sl[i] / 2, base - (txt[i] === ":" ? size * .07 : 0)); x += sl[i]; } }
    c.shadowColor = "rgba(255,150,30,.95)"; c.shadowBlur = size * .34 * DPR; c.fillStyle = "#ffb84a"; each(function (s, a, b) { c.fillText(s, a, b); });
    c.shadowColor = "rgba(255,214,130,.9)"; c.shadowBlur = size * .09 * DPR;
    var q = c.createLinearGradient(0, base - size * .74, 0, base); q.addColorStop(0, "#fff6e2"); q.addColorStop(.34, "#ffffff"); q.addColorStop(.52, "#ffe3a8"); q.addColorStop(.6, "#fff9ec"); q.addColorStop(1, "#ffc864");
    c.fillStyle = q; each(function (s, a, b) { c.fillText(s, a, b); });
  }
  function fit(chars, maxW, maxH) { return Math.floor(Math.min(maxH, maxW / (chars * .62))); }
  function two(n) { return (n < 10 ? "0" : "") + n; }

  var last = null, tPrev = 0, dyT = 0;
  function frame(rich) {
    var T = now(), left = END - T, t = T / 1000, dt = Math.min(.1, Math.max(0, (T - tPrev) / 1000)); tPrev = T;
    var s = Math.ceil(left / 1000), done = left <= 0, final = !done && s <= 60, txt, frac = done ? Math.min(1, -left / 1000) : 1 - (left / 1000 - (s - 1));   /* 0 -> 1 inside this second */
    if (done) txt = "2027"; else if (final) txt = String(s); else txt = two(Math.floor(s / 3600)) + ":" + two(Math.floor(s / 60) % 60) + ":" + two(s % 60);
    var big = final || done, full = mode === "nyFull", cx = W / 2, cy = H / 2, m = Math.min(W, H);
    if (txt !== last) {
      last = txt;
      if (rich) burst(done ? 320 : final ? (full ? (s <= 10 ? 230 : 130) : 50) : 16, cx, cy, (big ? 1.5 : .8) * Math.max(W * .5, H) * (done ? 1.3 : 1));
    }
    if (done && rich && T > dyT) { dyT = T + 650; burst(90, W * (.15 + Math.random() * .7), H * (.15 + Math.random() * .6), m * .8); }
    g.setTransform(DPR, 0, 0, DPR, 0, 0); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    var bg = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * .7); bg.addColorStop(0, "#1d1420"); bg.addColorStop(.5, "#0a0b1c"); bg.addColorStop(1, "#04050d");
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = "lighter";
    ribbons(t, big ? 1 : .75);
    var hit = Math.pow(1 - frac, 2.2);                 /* flash right on the second */
    glow(cx, cy, W * (big ? .62 : .5), H * (big ? .62 : .95), (big ? .34 : .26) + hit * (big ? .5 : .14));
    var i, p;
    for (i = 0; i < dust.length; i++) {
      p = dust[i]; if (rich) { p.y -= p.v * dt; p.x += Math.sin(t * .7 + p.p) * 5 * dt; if (p.y < -4) { p.y = H + 4; p.x = Math.random() * W; } }
      var r = 1.2 + p.s * p.s * 4; glow(p.x, p.y, r, r, (.25 + .75 * p.s) * (.55 + .45 * Math.sin(t * 2.2 + p.p)));
    }
    for (i = sparks.length - 1; i >= 0; i--) {
      p = sparks[i]; p.l += dt; if (p.l >= p.d) { sparks.splice(i, 1); continue; }
      var k = Math.pow(.12, dt); p.vx *= k; p.vy = p.vy * k + 26 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      var al = 1 - p.l / p.d, sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy), tl = Math.min(16, sp * .05);
      g.globalAlpha = al; g.strokeStyle = p.c > .75 ? "#fff1cf" : p.c > .3 ? "#ffc65c" : "#e8892a"; g.lineWidth = p.r; g.lineCap = "round";
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx / (sp || 1) * (tl + .4), p.y - p.vy / (sp || 1) * (tl + .4)); g.stroke();
      if (p.r > 1.5) glow(p.x, p.y, p.r * 3.4, p.r * 3.4, al * .7);
    }
    /* number */
    var size = done ? fit(4, W * .8, H * .42) : final ? fit(2, W * .7, full ? H * .62 : H * .78) : fit(6.9, W * .86, H * .56), up = done ? -H * .06 : big ? 0 : H * .09;
    paintNum(txt, size);
    var z = big ? 1 + .32 * Math.pow(1 - Math.min(1, frac * 3.2), 3) - (done ? 0 : .04 * frac) : 1;
    g.globalCompositeOperation = "source-over"; g.globalAlpha = final ? Math.min(1, frac * 9 + .15) * (frac > .86 ? 1 - (frac - .86) * 3 : 1) : 1;
    g.setTransform(DPR * z, 0, 0, DPR * z, DPR * (cx - cx * z), DPR * (cy + up - cy * z)); g.drawImage(num, 0, 0, W, H); g.setTransform(DPR, 0, 0, DPR, 0, 0);
    /* lens streak through the bottom of the number */
    g.globalCompositeOperation = "lighter"; glow(cx, cy + up + size * .33, W * (big ? .55 : .42) * (.75 + hit * .5), big ? 5 + hit * 7 : 2.5 + hit * 2, big ? .55 + hit * .45 : .5);
    /* words */
    g.globalCompositeOperation = "source-over"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#f3d9a4";
    if (done) { var a2 = Math.min(1, -left / 900); g.globalAlpha = a2; g.font = "600 " + Math.max(12, Math.min(20, W * .045)) + "px " + FONT; g.fillText(L("새해 복 많이 받으세요", "Happy New Year", "あけましておめでとうございます"), cx, cy + size * .42 + H * .05, W * .92); }
    else if (!final && H > 50) { g.globalAlpha = .85; g.font = "600 " + Math.max(9, Math.min(12, H * .13)) + "px " + FONT; g.fillText(L("2027년까지", "Until 2027", "2027年まで"), cx, H * .17); }
    g.globalAlpha = 1;
  }

  /* ---- loop: once a second is enough while nobody moves the mouse; smooth in the last minute ---- */
  var lastDraw = 0, over = false;
  function loop() {
    if (over) return;
    var left = END - now();
    if (left < -HOLD || demo && left < -8000) {
      if (demo) { demo = 0; last = null; sparks = []; }
      else { over = true; if (box.parentNode) box.parentNode.removeChild(box); return; }
      left = END - now();
    }
    var vis = tab.classList.contains("on") && !document.hidden;
    if (!vis) { setTimeout(loop, 250); return; }
    var hot = left <= 60e3, calm = !hot && room.classList.contains("paused"), gap = hot ? 33 : calm ? 1000 : 66, wait;
    try {
      place(hot);
      if (!spr) sprite();
      if (W > 20 && H > 20) frame(!calm);
    } catch (e) { if (window.console) console.log("newyear", e); }
    /* calm: wake just after the next full second so the digits never skip */
    wait = calm ? ((left % 1000) + 1000) % 1000 + 15 : gap;
    setTimeout(loop, wait);
  }
  /* admin: click the countdown to see the last 10 seconds and the finish right away */
  if (isAdmin) box.addEventListener("click", function (e) { e.stopPropagation(); if (demo) { demo = 0; last = null; sparks = []; return; } if (END - real() > 70e3) { demo = END - 9990 - Date.now(); last = null; } });
  setTimeout(loop, 600);
})();
