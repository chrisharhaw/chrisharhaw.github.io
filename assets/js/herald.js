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
    this.mode = figure.getAttribute("data-lens"); // "photo" | "field"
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
      if (self.mode === "photo") self.lens.on = false;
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
      if (self.mode === "photo" && !self.lens.on) {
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
    } else {
      // A seeded field of background galaxies and a few stars.
      var rnd = seeded(7);
      for (var i = 0; i < 46; i++) {
        var x = rnd() * w, y = rnd() * h, a = 4 + rnd() * 16, b = a * (0.35 + rnd() * 0.6);
        g.save(); g.translate(x, y); g.rotate(rnd() * Math.PI);
        var grd = g.createRadialGradient(0, 0, 0, 0, 0, a);
        var core = 0.55 + rnd() * 0.45;
        grd.addColorStop(0, "rgba(0,0,0," + core + ")");
        grd.addColorStop(0.45, "rgba(0,0,0," + core * 0.45 + ")");
        grd.addColorStop(1, "rgba(0,0,0,0)");
        g.scale(1, b / a); g.fillStyle = grd;
        g.beginPath(); g.arc(0, 0, a, 0, Math.PI * 2); g.fill(); g.restore();
      }
      for (var k = 0; k < 70; k++) {
        g.fillStyle = "rgba(0,0,0," + (0.4 + rnd() * 0.6) + ")";
        g.beginPath(); g.arc(rnd() * w, rnd() * h, 0.8 + rnd() * 1.6, 0, Math.PI * 2); g.fill();
      }
    }

    var data = g.getImageData(0, 0, w, h).data;
    var lum = new Float32Array(w * h);
    for (var p = 0, q = 0; p < lum.length; p++, q += 4) {
      var l = (0.2126 * data[q] + 0.7152 * data[q + 1] + 0.0722 * data[q + 2]) / 255;
      if (this.mode === "photo") l = Math.min(1, Math.max(0, Math.pow(Math.max(0, (l - 0.42) * 1.55 + 0.6), 0.8)));
      lum[p] = l;
    }
    this.lum = lum; this.sw = w; this.sh = h;
  };

  Plate.prototype.sample = function (x, y) {
    if (x < 0 || y < 0 || x >= this.sw || y >= this.sh) return 1;
    return this.lum[(y | 0) * this.sw + (x | 0)];
  };

  Plate.prototype.kick = function () {
    if (this.raf) return;
    var self = this;
    this.raf = requestAnimationFrame(function (t) { self.raf = 0; self.frame(t); });
  };

  Plate.prototype.frame = function (t) {
    if (!this.lum) return;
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
    var ink = cssVar("--ink") || "#1c1915", paper = cssVar("--paper") || "#f2ead8", red = cssVar("--red") || "#9b2318";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = paper; ctx.fillRect(0, 0, w, h);

    var L = this.lens, on = L.on;
    var thetaE = this.masses[this.massIndex] * Math.min(w, h);
    var tE2 = thetaE * thetaE;
    var c = this.cell, half = c / 2, maxR = c * 0.72;
    var cs = Math.SQRT1_2 * c; // 45° screen, like a real halftone
    var cx = w / 2, cy = h / 2, span = Math.ceil(Math.hypot(w, h) / c / 2) + 1;
    var field = this.mode === "field";
    var sigma2 = 2 * Math.pow(thetaE * 0.16, 2);

    ctx.beginPath();
    for (var i = -span; i <= span; i++) {
      for (var j = -span; j <= span; j++) {
        var x = cx + (i - j) * cs, y = cy + (i + j) * cs;
        if (x < -half || y < -half || x > w + half || y > h + half) continue;
        var sx = x, sy = y;
        if (on) {
          var dx = x - L.x, dy = y - L.y, r2 = dx * dx + dy * dy;
          if (r2 < 0.5) r2 = 0.5;
          var f = 1 - tE2 / r2;
          sx = L.x + dx * f; sy = L.y + dy * f;
        }
        var lum = this.sample(sx, sy);
        if (field && on) { // the foreground lens galaxy itself (not lensed)
          var ddx = x - L.x, ddy = y - L.y;
          lum -= 0.95 * Math.exp(-(ddx * ddx + ddy * ddy) / sigma2);
        }
        var v = night ? Math.max(0, lum) : 1 - Math.max(0, Math.min(1, lum));
        if (v < 0.02) continue;
        var rad = Math.min(maxR, half * 1.25 * Math.sqrt(v));
        ctx.moveTo(x + rad, y);
        ctx.arc(x, y, rad, 0, 6.2832);
      }
    }
    ctx.fillStyle = ink; ctx.fill();

    if (on) { // the Einstein radius, as a dashed critical curve
      ctx.save();
      ctx.strokeStyle = red; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.arc(L.x, L.y, thetaE, 0, 6.2832); ctx.stroke();
      ctx.setLineDash([]); ctx.fillStyle = red;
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
