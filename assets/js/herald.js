/* ==========================================================================
   Small interactive touches
   1. Light / dark toggle
   3. Copy-to-clipboard for the email address
   4. Halftone plates viewed through a point-mass gravitational lens
   5. Print button (CV)
   ========================================================================== */
(function () {
  "use strict";

  var root = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- 1. Edition toggle ------------------------------------------ */
  function syncToggle() {
    var night = root.getAttribute("data-edition") === "night";
    document.querySelectorAll("[data-edition-toggle]").forEach(function (btn) {
      btn.setAttribute("aria-label", night ? "Switch to light mode" : "Switch to dark mode");
      btn.querySelector(".js-edition-icon-night").hidden = night;
      btn.querySelector(".js-edition-icon-day").hidden = !night;
    });
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", night ? "#17150f" : "#f2ead8");
  }
  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-edition-toggle]");
    if (!btn) return;
    var next = root.getAttribute("data-edition") === "night" ? "day" : "night";
    root.setAttribute("data-edition", next);
    try { localStorage.setItem("edition", next); } catch (err) {}
    syncToggle();
    document.dispatchEvent(new CustomEvent("edition:change"));
  });
  syncToggle();

  /* ---------- 3. Toast + copy email -------------------------------------- */
  var toast = document.querySelector("[data-toast]");
  var toastTimer;
  function say(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("is-shown");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove("is-shown"); }, 2400);
  }
  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-copy]");
    if (!btn) return;
    var text = btn.getAttribute("data-copy");
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { say("Email address copied"); },
        function () { say(text); });
    } else {
      say(text);
    }
  });

  /* ---------- 5. Print ---------------------------------------------------- */
  document.addEventListener("click", function (e) {
    if (e.target.closest("[data-print]")) window.print();
  });

  /* ---------- 4. Lensed halftone plates ---------------------------------- */
  /*
   * A point-mass lens at L maps an image-plane position θ (relative to L)
   * back to the source plane via the lens equation
   *        β = θ (1 − θ_E² / |θ|²)
   * For every halftone cell we trace back to the source and print a dot whose
   * size encodes the source brightness. Surface brightness is conserved, so
   * that is all it takes to produce arcs and Einstein rings.
   */
  function cssVar(name) { return getComputedStyle(root).getPropertyValue(name).trim(); }

  function seeded(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function Plate(figure) {
    this.fig = figure;
    this.canvas = figure.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.mode = figure.getAttribute("data-lens"); // "photo" | "field" | "art"
    this.art = figure.getAttribute("data-art") || "";
    this.cell = parseFloat(figure.getAttribute("data-cell")) || 4.4;
    this.masses = [0.1, 0.17, 0.26];
    this.massIndex = 1;
    this.lens = { x: 0, y: 0, tx: 0, ty: 0, on: this.mode === "field" };
    this.interacting = false;
    this.visible = true;
    this.lum = null;
    this.t0 = performance.now();
    this.setup();
  }

  Plate.prototype.setup = function () {
    var self = this;
    var c = this.canvas;
    function pos(e) {
      var r = c.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    c.addEventListener("pointermove", function (e) {
      var p = pos(e);
      self.lens.tx = p.x; self.lens.ty = p.y;
      if (!self.lens.on) { self.lens.x = p.x; self.lens.y = p.y; }
      self.lens.on = true; self.interacting = true; self.kick();
    });
    c.addEventListener("pointerdown", function (e) {
      var p = pos(e);
      self.lens.tx = self.lens.x = p.x; self.lens.ty = self.lens.y = p.y;
      self.lens.on = true; self.interacting = true; self.kick();
    });
    c.addEventListener("pointerleave", function (e) {
      if (e.pointerType === "touch") return; // a tapped lens stays put
      self.interacting = false;
      if (self.mode !== "field") self.lens.on = false;
      self.kick();
    });

    var dev = this.fig.querySelector("[data-develop]");
    if (dev) dev.addEventListener("click", function () {
      var on = self.fig.classList.toggle("is-developed");
      dev.setAttribute("aria-pressed", on ? "true" : "false");
      dev.textContent = on ? "Back to print" : "Develop the photograph";
    });
    var mass = this.fig.querySelector("[data-mass]");
    if (mass) mass.addEventListener("click", function () {
      self.massIndex = (self.massIndex + 1) % self.masses.length;
      mass.textContent = "Lens mass: " + ["light", "medium", "heavy"][self.massIndex];
      if (self.mode !== "field" && !self.lens.on) {
        self.lens.on = true; self.lens.x = self.lens.tx = self.w * 0.5; self.lens.y = self.lens.ty = self.h * 0.38;
      }
      self.kick();
    });

    document.addEventListener("edition:change", function () { self.kick(); });
    if ("ResizeObserver" in window) new ResizeObserver(function () { self.resize(); }).observe(c);
    else window.addEventListener("resize", function () { self.resize(); });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        self.visible = entries[0].isIntersecting; if (self.visible) self.kick();
      }).observe(c);
    }

    if (this.mode === "photo") {
      var img = new Image();
      img.onload = function () { self.img = img; self.resize(); };
      img.src = this.canvas.getAttribute("data-src");
    } else {
      this.resize();
    }
  };

  Plate.prototype.resize = function () {
    var r = this.canvas.getBoundingClientRect();
    if (!r.width) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = r.width; this.h = r.height; this.dpr = dpr;
    this.canvas.width = Math.round(r.width * dpr);
    this.canvas.height = Math.round(r.height * dpr);
    if (!this.lens.tx) { this.lens.x = this.lens.tx = this.w * 0.5; this.lens.y = this.lens.ty = this.h * 0.45; }
    this.buildSource();
    this.kick();
  };

  /* Source-plane luminance map, one sample per CSS pixel. */
  Plate.prototype.buildSource = function () {
    var w = Math.max(1, Math.round(this.w)), h = Math.max(1, Math.round(this.h));
    var off = document.createElement("canvas");
    off.width = w; off.height = h;
    var g = off.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);

    if (this.mode === "photo") {
      if (!this.img) return;
      var s = Math.max(w / this.img.width, h / this.img.height);
      var iw = this.img.width * s, ih = this.img.height * s;
      g.drawImage(this.img, (w - iw) / 2, (h - ih) / 2, iw, ih);
    } else if (this.mode === "art") {
      paintArt(g, this.art, w, h);
    } else {
      // A seeded field of background galaxies (warm ellipticals, blue spirals) and stars.
      var rnd = seeded(7);
      var hues = ["60,40,10", "20,40,110", "120,30,20", "10,30,60"];
      for (var i = 0; i < 46; i++) {
        var x = rnd() * w, y = rnd() * h, a = 4 + rnd() * 16, b = a * (0.35 + rnd() * 0.6);
        var hue = hues[(rnd() * hues.length) | 0];
        g.save(); g.translate(x, y); g.rotate(rnd() * Math.PI);
        var grd = g.createRadialGradient(0, 0, 0, 0, 0, a);
        var core = 0.55 + rnd() * 0.45;
        grd.addColorStop(0, "rgba(" + hue + "," + core + ")");
        grd.addColorStop(0.45, "rgba(" + hue + "," + core * 0.45 + ")");
        grd.addColorStop(1, "rgba(" + hue + ",0)");
        g.scale(1, b / a); g.fillStyle = grd;
        g.beginPath(); g.arc(0, 0, a, 0, Math.PI * 2); g.fill(); g.restore();
      }
      for (var k = 0; k < 70; k++) {
        g.fillStyle = "rgba(0,0,0," + (0.4 + rnd() * 0.6) + ")";
        g.beginPath(); g.arc(rnd() * w, rnd() * h, 0.8 + rnd() * 1.6, 0, Math.PI * 2); g.fill();
      }
    }

    // Colour separation: one plane per ink (cyan, magenta, yellow, black).
    var data = g.getImageData(0, 0, w, h).data, n = w * h;
    var C = new Float32Array(n), M = new Float32Array(n), Y = new Float32Array(n), K = new Float32Array(n);
    var photo = this.mode === "photo";
    function tone(v) { return Math.min(1, Math.max(0, Math.pow(Math.max(0, (v - 0.42) * 1.55 + 0.6), 0.8))); }
    for (var p = 0, q = 0; p < n; p++, q += 4) {
      var r = data[q] / 255, gg = data[q + 1] / 255, bb = data[q + 2] / 255;
      if (photo) { r = tone(r); gg = tone(gg); bb = tone(bb); }
      var kk = 1 - Math.max(r, gg, bb), d = 1 - kk || 1;
      var k2 = kk * 0.85; // partial black: keep colour in the shadows
      C[p] = (1 - r - kk) / d * (1 - k2) + (kk - k2);
      M[p] = (1 - gg - kk) / d * (1 - k2) + (kk - k2);
      Y[p] = (1 - bb - kk) / d * (1 - k2) + (kk - k2);
      K[p] = k2;
    }
    this.planes = { C: C, M: M, Y: Y, K: K };
    this.lum = K; this.sw = w; this.sh = h;
  };

  /* Procedural sources for the small research illustrations. */
  function paintArt(g, kind, w, h) {
    var rnd = seeded(kind.length * 31 + 5);
    function blob(x, y, a, b, rot, rgb, alpha) {
      g.save(); g.translate(x, y); g.rotate(rot); g.scale(1, b / a);
      var grd = g.createRadialGradient(0, 0, 0, 0, 0, a);
      grd.addColorStop(0, "rgba(" + rgb + "," + alpha + ")");
      grd.addColorStop(0.5, "rgba(" + rgb + "," + alpha * 0.5 + ")");
      grd.addColorStop(1, "rgba(" + rgb + ",0)");
      g.fillStyle = grd; g.beginPath(); g.arc(0, 0, a, 0, 6.2832); g.fill(); g.restore();
    }
    function stars(nn) {
      for (var k = 0; k < nn; k++) {
        g.fillStyle = "rgba(20,20,40," + (0.3 + rnd() * 0.6) + ")";
        g.beginPath(); g.arc(rnd() * w, rnd() * h, 0.6 + rnd() * 1.3, 0, 6.2832); g.fill();
      }
    }
    var cx = w / 2, cy = h / 2, m = Math.min(w, h);
    if (kind === "ring") { // an Einstein ring around an elliptical lens
      stars(30);
      g.save(); g.translate(cx, cy); g.scale(1, 0.92);
      g.lineWidth = m * 0.07; g.strokeStyle = "rgba(45,115,210,.85)";
      g.beginPath(); g.arc(0, 0, m * 0.3, -2.6, 1.9); g.stroke();
      g.lineWidth = m * 0.045; g.strokeStyle = "rgba(45,115,210,.55)";
      g.beginPath(); g.arc(0, 0, m * 0.3, 2.2, 3.4); g.stroke();
      g.restore();
      blob(cx, cy, m * 0.17, m * 0.13, 0.5, "225,130,25", 0.95);
    } else if (kind === "disc") { // an inclined disc galaxy with a halo
      stars(30);
      blob(cx, cy, m * 0.48, m * 0.3, -0.35, "80,140,215", 0.35);
      blob(cx, cy, m * 0.42, m * 0.1, -0.35, "45,105,200", 0.9);
      g.save(); g.translate(cx, cy); g.rotate(-0.35);
      g.strokeStyle = "rgba(120,40,30,.55)"; g.lineWidth = m * 0.018;
      g.beginPath(); g.ellipse(0, m * 0.008, m * 0.34, m * 0.035, 0, 0, 6.2832); g.stroke(); g.restore();
      blob(cx, cy, m * 0.11, m * 0.08, -0.35, "235,165,30", 1);
    } else if (kind === "wave") { // concentric shells of a gravitational shockwave
      for (var i = 7; i >= 1; i--) {
        g.strokeStyle = i % 2 ? "rgba(20,150,120," + (0.15 + 0.1 * i) + ")" : "rgba(215,50,60," + (0.12 + 0.08 * i) + ")";
        g.lineWidth = m * 0.03;
        g.beginPath(); g.ellipse(cx, cy, m * 0.065 * i, m * 0.06 * i, 0, 0, 6.2832); g.stroke();
      }
      blob(cx, cy, m * 0.09, m * 0.09, 0, "10,10,20", 1);
    } else if (kind === "contours") { // posterior contours: two cosmologies compared (corner plot)
      g.strokeStyle = "rgba(20,20,20,.9)"; g.lineWidth = m * 0.025;
      g.beginPath(); g.moveTo(w * 0.12, h * 0.08); g.lineTo(w * 0.12, h * 0.88); g.lineTo(w * 0.94, h * 0.88); g.stroke();
      function ell(x, y, a, b, rot, rgb, alpha, fill) {
        g.save(); g.translate(x, y); g.rotate(rot); g.beginPath(); g.ellipse(0, 0, a, b, 0, 0, 6.2832);
        if (fill) { g.fillStyle = "rgba(" + rgb + "," + alpha + ")"; g.fill(); }
        else { g.strokeStyle = "rgba(" + rgb + "," + alpha + ")"; g.lineWidth = m * 0.035; g.stroke(); }
        g.restore();
      }
      ell(w * 0.42, h * 0.56, m * 0.27, m * 0.11, -0.7, "45,115,210", 0.35, true);
      ell(w * 0.42, h * 0.56, m * 0.15, m * 0.06, -0.7, "45,115,210", 0.9, true);
      ell(w * 0.64, h * 0.4, m * 0.24, m * 0.1, -0.45, "215,50,60", 0.9, false);
      ell(w * 0.64, h * 0.4, m * 0.13, m * 0.05, -0.45, "215,50,60", 0.95, true);
      g.fillStyle = "rgba(20,20,20,.9)";
      for (var tk = 0; tk < 4; tk++) { g.fillRect(w * (0.3 + tk * 0.18), h * 0.88, m * 0.02, m * 0.05); g.fillRect(w * 0.08, h * (0.2 + tk * 0.18), m * 0.05, m * 0.02); }
    } else if (kind === "disclens") { // an inclined disc galaxy lensing a background source into arcs
      stars(18);
      blob(cx, cy, m * 0.36, m * 0.13, -0.5, "80,140,215", 0.45);
      blob(cx, cy, m * 0.3, m * 0.055, -0.5, "45,105,200", 0.95);
      blob(cx, cy, m * 0.08, m * 0.06, -0.5, "235,165,30", 1);
      g.save(); g.translate(cx, cy); g.rotate(-0.5); g.lineCap = "round";
      g.strokeStyle = "rgba(215,50,60,.95)"; g.lineWidth = m * 0.055;
      g.beginPath(); g.ellipse(0, 0, m * 0.3, m * 0.36, 0, -2.1, -1.05); g.stroke();
      g.beginPath(); g.ellipse(0, 0, m * 0.3, m * 0.36, 0, 1.05, 2.1); g.stroke();
      g.lineWidth = m * 0.04;
      g.beginPath(); g.ellipse(0, 0, m * 0.3, m * 0.36, 0, -0.25, 0.25); g.stroke();
      g.beginPath(); g.ellipse(0, 0, m * 0.3, m * 0.36, 0, 2.9, 3.4); g.stroke();
      g.restore();
    } else if (kind === "memory") { // a shockwave front passes a black hole and leaves test paths shifted
      var fx = w * 0.5;
      g.fillStyle = "rgba(215,50,60,.35)"; g.fillRect(fx - m * 0.05, 0, m * 0.1, h);
      g.fillStyle = "rgba(215,50,60,.95)"; g.fillRect(fx - m * 0.015, 0, m * 0.03, h);
      g.strokeStyle = "rgba(45,110,205,.95)"; g.lineWidth = m * 0.03; g.lineCap = "round";
      for (var ln = 0; ln < 5; ln++) {
        var y0 = h * (0.16 + ln * 0.17), shift = (y0 - cy) * 0.35;
        g.beginPath(); g.moveTo(w * 0.04, y0); g.lineTo(fx, y0); g.lineTo(w * 0.96, y0 - shift); g.stroke();
      }
      g.strokeStyle = "rgba(225,130,25,.9)"; g.lineWidth = m * 0.025;
      g.beginPath(); g.ellipse(w * 0.27, cy, m * 0.11, m * 0.08, 0, 0, 6.2832); g.stroke();
      g.fillStyle = "#000"; g.beginPath(); g.arc(w * 0.27, cy, m * 0.06, 0, 6.2832); g.fill();
    } else if (kind === "lightcurve") { // TESS light curve: a fast early rise, with the gamma-ray flash marked
      g.strokeStyle = "rgba(20,20,20,.9)"; g.lineWidth = m * 0.022;
      g.beginPath(); g.moveTo(w * 0.1, h * 0.08); g.lineTo(w * 0.1, h * 0.88); g.lineTo(w * 0.95, h * 0.88); g.stroke();
      var t0 = w * 0.34;
      g.fillStyle = "rgba(215,50,60,.25)"; g.fillRect(t0 - m * 0.035, h * 0.08, m * 0.07, h * 0.8);
      g.fillStyle = "rgba(215,50,60,.95)"; g.fillRect(t0 - m * 0.012, h * 0.08, m * 0.024, h * 0.8);
      for (var pt = 0; pt < 34; pt++) {
        var tx = w * (0.13 + pt * 0.024), tt = Math.max(0, (tx - t0) / (w * 0.5));
        var fy = h * (0.84 - 0.66 * Math.pow(Math.min(1, tt), 1.4) + (tt > 1 ? 0 : 0)) + (rnd() - 0.5) * m * 0.04;
        g.fillStyle = "rgba(45,110,205,.95)"; g.beginPath(); g.arc(tx, fy, m * 0.026, 0, 6.2832); g.fill();
      }
      g.fillStyle = "rgba(235,165,30,1)"; g.beginPath();
      g.moveTo(t0, h * 0.12); g.lineTo(t0 + m * 0.07, h * 0.22); g.lineTo(t0, h * 0.32); g.lineTo(t0 - m * 0.07, h * 0.22); g.fill();
    } else if (kind === "rotation") { // a galaxy rotation curve: flat data against the falling Newtonian prediction
      g.strokeStyle = "rgba(20,20,20,.9)"; g.lineWidth = m * 0.022;
      g.beginPath(); g.moveTo(w * 0.1, h * 0.08); g.lineTo(w * 0.1, h * 0.88); g.lineTo(w * 0.95, h * 0.88); g.stroke();
      g.strokeStyle = "rgba(215,50,60,.95)"; g.lineWidth = m * 0.035; g.setLineDash([m * 0.06, m * 0.04]);
      g.beginPath();
      for (var r = 0; r <= 1.0001; r += 0.02) {
        var vx = w * (0.1 + 0.85 * r), vn = r < 0.2 ? r / 0.2 : Math.pow(0.2 / r, 0.5);
        var vy = h * (0.88 - 0.62 * vn);
        if (r === 0) g.moveTo(vx, vy); else g.lineTo(vx, vy);
      }
      g.stroke(); g.setLineDash([]);
      for (var dp = 0; dp < 11; dp++) {
        var rr2 = 0.05 + dp * 0.09, vv = 1 - Math.exp(-rr2 / 0.09), px = w * (0.1 + 0.85 * rr2), py = h * (0.88 - 0.62 * vv);
        g.strokeStyle = "rgba(45,110,205,.9)"; g.lineWidth = m * 0.015;
        g.beginPath(); g.moveTo(px, py - m * 0.05); g.lineTo(px, py + m * 0.05); g.stroke();
        g.fillStyle = "rgba(45,110,205,1)"; g.beginPath(); g.arc(px, py, m * 0.028, 0, 6.2832); g.fill();
      }
    } else if (kind === "burst") { // a supernova: hot core, shock shell and ejecta
      stars(35);
      blob(cx, cy, m * 0.46, m * 0.46, 0, "200,60,30", 0.35);
      for (var e = 0; e < 26; e++) {
        var th = rnd() * 6.2832, rr = m * (0.18 + rnd() * 0.22);
        blob(cx + Math.cos(th) * rr, cy + Math.sin(th) * rr, m * 0.06, m * 0.03, th, rnd() < 0.5 ? "210,80,20" : "50,120,210", 0.7);
      }
      g.strokeStyle = "rgba(50,120,210,.7)"; g.lineWidth = m * 0.035;
      g.beginPath(); g.arc(cx, cy, m * 0.33, 0, 6.2832); g.stroke();
      blob(cx, cy, m * 0.16, m * 0.16, 0, "230,170,20", 1);
    } else if (kind === "spiral") { // a face-on spiral galaxy
      stars(30);
      blob(cx, cy, m * 0.46, m * 0.46, 0, "80,135,210", 0.3);
      for (var arm = 0; arm < 2; arm++) {
        for (var t = 0; t < 1; t += 0.025) {
          var ang = arm * Math.PI + t * 5.2, rad = m * (0.05 + 0.38 * t);
          blob(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad * 0.9, m * (0.05 + 0.03 * t), m * 0.03, ang + 1.2,
            t > 0.4 && (t * 40 | 0) % 3 === 0 ? "200,50,60" : "45,115,210", 0.55);
        }
      }
      blob(cx, cy, m * 0.12, m * 0.12, 0, "200,140,20", 1);
    } else if (kind === "net") { // a small network: layers of units, a few links lit up
      var layers = [3, 5, 5, 3], pos = [];
      layers.forEach(function (nU, li) {
        pos[li] = [];
        for (var u = 0; u < nU; u++) pos[li].push([w * (0.14 + 0.24 * li), h * (0.5 + (u - (nU - 1) / 2) * 0.18)]);
      });
      for (var li2 = 0; li2 < 3; li2++) pos[li2].forEach(function (a) {
        pos[li2 + 1].forEach(function (b) {
          var hot = rnd() < 0.18;
          g.strokeStyle = hot ? "rgba(200,40,40,.9)" : "rgba(40,60,90,.3)"; g.lineWidth = hot ? m * 0.03 : m * 0.012;
          g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
        });
      });
      pos.forEach(function (layer) { layer.forEach(function (a) {
        g.fillStyle = rnd() < 0.3 ? "rgba(220,160,20,1)" : "rgba(45,110,205,1)";
        g.beginPath(); g.arc(a[0], a[1], m * 0.055, 0, 6.2832); g.fill();
      }); });
    } else { // "triple": a hierarchical triple of black holes, with a Gaussian beam bending past them
      stars(25);
      for (var bt = 0; bt <= 1; bt += 0.02) { // the beam: a ray with a finite, spreading Gaussian width
        var bx = w * (0.02 + 0.96 * bt), by = h * (0.86 - 0.5 * bt + 0.28 * Math.sin(bt * 3.1));
        blob(bx, by, m * (0.05 + 0.07 * bt), m * (0.05 + 0.07 * bt), 0, "45,115,210", 0.28);
      }
      g.strokeStyle = "rgba(60,60,60,.35)"; g.lineWidth = 1.2; g.setLineDash([3, 3]);
      g.beginPath(); g.ellipse(cx * 0.92, cy, m * 0.38, m * 0.2, 0.25, 0, 6.2832); g.stroke();
      g.beginPath(); g.ellipse(cx * 0.62, cy * 0.84, m * 0.09, m * 0.06, 0.25, 0, 6.2832); g.stroke();
      g.setLineDash([]);
      [[cx * 0.62 - m * 0.06, cy * 0.84 - m * 0.02, 0.07], [cx * 0.62 + m * 0.07, cy * 0.84 + m * 0.03, 0.06],
       [cx * 0.92 + m * 0.36, cy + m * 0.12, 0.09]].forEach(function (bh) {
        blob(bh[0], bh[1], m * bh[2] * 1.9, m * bh[2] * 1.9, 0, "200,90,20", 0.75);
        g.fillStyle = "#000"; g.beginPath(); g.arc(bh[0], bh[1], m * bh[2] * 0.55, 0, 6.2832); g.fill();
      });
    }
  }

  Plate.prototype.sample = function (plane, x, y) {
    if (x < 0 || y < 0 || x >= this.sw || y >= this.sh) return 0;
    return plane[(y | 0) * this.sw + (x | 0)];
  };

  Plate.prototype.kick = function () {
    if (this.raf) return;
    var self = this;
    this.raf = requestAnimationFrame(function (t) { self.raf = 0; self.frame(t); });
  };

  Plate.prototype.frame = function (t) {
    if (!this.planes) return;
    var L = this.lens, again = false;
    // idle drift for the demonstration field
    if (this.mode === "field" && !this.interacting && !reduceMotion && this.visible) {
      var s = (t - this.t0) / 1000;
      L.tx = this.w * (0.5 + 0.3 * Math.sin(s * 0.23));
      L.ty = this.h * (0.5 + 0.26 * Math.sin(s * 0.31 + 1.2));
      again = true;
    }
    L.x += (L.tx - L.x) * 0.22; L.y += (L.ty - L.y) * 0.22;
    if (Math.abs(L.tx - L.x) > 0.2 || Math.abs(L.ty - L.y) > 0.2) again = true;
    this.draw();
    if (again) this.kick();
  };

  Plate.prototype.draw = function () {
    var ctx = this.ctx, w = this.w, h = this.h, dpr = this.dpr;
    var night = root.getAttribute("data-edition") === "night";
    // Plates are printed matter: light paper and real inks in both editions.
    var ink = "#1c1915", paper = night ? "#e6dcc4" : (cssVar("--paper") || "#f2ead8"), red = "#a3291c";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = paper; ctx.fillRect(0, 0, w, h);

    var L = this.lens, on = L.on;
    var thetaE = this.masses[this.massIndex] * Math.min(w, h);
    var tE2 = thetaE * thetaE;
    var c = this.cell, half = c / 2, maxR = c * 0.72;
    var cx = w / 2, cy = h / 2, span = Math.ceil(Math.hypot(w, h) / c / 2) + 1;
    var field = this.mode === "field";
    var sigma2 = 2 * Math.pow(thetaE * 0.16, 2);
    var P = this.planes;

    // Four screens at the classic angles, overprinted like real inks.
    var screens = [{ p: P.Y, a: 0, ink: "#e8b628" }, { p: P.C, a: 15, ink: "#3b8fb8" },
                   { p: P.M, a: 75, ink: "#cf3f63" }, { p: P.K, a: 45, ink: ink }];
    ctx.globalCompositeOperation = "multiply";

    for (var sI = 0; sI < screens.length; sI++) {
      var scr = screens[sI], ang = scr.a * Math.PI / 180, ca = Math.cos(ang) * c, sa = Math.sin(ang) * c;
      var isK = scr.p === P.K;
      ctx.beginPath();
      for (var i = -span; i <= span; i++) {
        for (var j = -span; j <= span; j++) {
          var x = cx + i * ca - j * sa, y = cy + i * sa + j * ca;
          if (x < -half || y < -half || x > w + half || y > h + half) continue;
          var sx = x, sy = y;
          if (on) {
            var dx = x - L.x, dy = y - L.y, r2 = dx * dx + dy * dy;
            if (r2 < 0.5) r2 = 0.5;
            var f = 1 - tE2 / r2;
            sx = L.x + dx * f; sy = L.y + dy * f;
          }
          var v = this.sample(scr.p, sx, sy);
          if (field && on) { // the foreground lens galaxy itself (not lensed), a warm elliptical
            var ddx = x - L.x, ddy = y - L.y, gal = 0.95 * Math.exp(-(ddx * ddx + ddy * ddy) / sigma2);
            v += isK ? gal * 0.55 : (scr.p === P.Y ? gal * 0.8 : scr.p === P.M ? gal * 0.35 : 0);
          }
          v = Math.max(0, Math.min(1, v));
          if (v < 0.04) continue;
          var rad = Math.min(maxR, half * 1.25 * Math.sqrt(v));
          ctx.moveTo(x + rad, y);
          ctx.arc(x, y, rad, 0, 6.2832);
        }
      }
      ctx.fillStyle = scr.ink; ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";

    if (on) { // the Einstein radius, as a dashed critical curve
      ctx.save();
      ctx.strokeStyle = red; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.arc(L.x, L.y, thetaE, 0, 6.2832); ctx.stroke();
      ctx.setLineDash([]); ctx.fillStyle = red;
      if (this.mode === "art") { ctx.restore(); return; }
      var lx = L.x + thetaE * 0.72 + 4, ly = L.y - thetaE * 0.72 - 4;
      ctx.font = "italic 14px 'Playfair Display', Georgia, serif";
      ctx.fillText("θ", lx, ly);
      var tw = ctx.measureText("θ").width;
      ctx.font = "italic 9.5px 'Playfair Display', Georgia, serif";
      ctx.fillText("E", lx + tw + 0.5, ly + 3.5);
      ctx.restore();
    }
  };

  document.querySelectorAll("[data-lens]").forEach(function (fig) {
    if (fig.querySelector("canvas").getContext) new Plate(fig);
  });
})();
