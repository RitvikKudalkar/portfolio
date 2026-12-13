(() => {
  const root = document.documentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const LH = 20;          // must match --lh
  const FONT = '12px "JetBrains Mono", ui-monospace, monospace';

  const css = (name) => getComputedStyle(root).getPropertyValue(name).trim();

  /* ---------------- theme ---------------- */
  document.querySelector('.theme-toggle').addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    localStorage.setItem('theme', next);
    fields.forEach((f) => f.draw());
  });

  /* ---------------- shared measurements ---------------- */
  const measure = document.createElement('canvas').getContext('2d');
  let charW = 7.2;
  const measureChar = () => { measure.font = FONT; charW = measure.measureText('0'.repeat(100)).width / 100; };

  /* ---------------- pointer ---------------- */
  const pointer = { x: -9999, y: -9999, active: false };
  addEventListener('pointermove', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.active = true; }, { passive: true });
  document.addEventListener('pointerleave', () => { pointer.active = false; });

  /* ---------------- ASCII contour field ----------------
     A slowly drifting height-map drawn as contour lines. Each contour
     cell picks a glyph (- \ | /) from the local slope, so the lines read
     like hand-typed ASCII. The pointer pushes a hill into the map. */
  class Field {
    constructor(canvas, { bands = 2.4, hatch = true } = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.host = canvas.parentElement;
      this.bands = bands;
      this.hatch = hatch;
      this.t = Math.random() * 100;
      this.visible = false;
      this.last = 0;
      this.resize();
      new ResizeObserver(() => this.resize()).observe(this.host);
      new IntersectionObserver(([e]) => {
        this.visible = e.isIntersecting;
        if (this.visible && !reduceMotion) this.loop();
      }).observe(this.host);
    }

    resize() {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const { width, height } = this.host.getBoundingClientRect();
      this.w = width; this.h = height;
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.cols = Math.ceil(width / charW) + 1;
      this.rows = Math.ceil(height / LH) + 1;
      this.L = new Float32Array((this.cols + 2) * (this.rows + 2));
      // keep rows on the same baseline grid as the gutter
      const doc = document.querySelector('.doc');
      this.yOff = -((this.host.offsetTop - doc.offsetTop) % LH);
      this.draw();
    }

    height(px, py, t, mx, my) {
      const s = 1 / 170;
      let v =
        Math.sin(px * s * 1.0 + t * 0.6) +
        Math.sin(py * s * 1.3 - t * 0.45) +
        0.7 * Math.sin((px + py) * s * 0.7 + t * 0.3) +
        0.5 * Math.sin(Math.hypot(px - this.w * 0.75, py - this.h * 0.6) * s * 2.2 - t);
      if (mx > -999) {
        const dx = px - mx, dy = py - my;
        v += 2.2 * Math.exp(-(dx * dx + dy * dy) / (150 * 150));
      }
      return v * this.bands;
    }

    draw() {
      const { ctx, cols, rows, L, t } = this;
      const stride = cols + 2;
      const rect = this.canvas.getBoundingClientRect();
      const mx = pointer.active ? pointer.x - rect.left : -9999;
      const my = pointer.active ? pointer.y - rect.top : -9999;

      for (let r = -1; r <= rows; r++) {
        for (let c = -1; c <= cols; c++) {
          L[(r + 1) * stride + (c + 1)] = this.height(c * charW, r * LH + this.yOff, t, mx, my);
        }
      }

      ctx.clearRect(0, 0, this.w, this.h);
      ctx.font = FONT;
      ctx.textBaseline = 'middle';
      const base = css('--field'), accent = css('--accent');
      const R2 = 130 * 130;

      for (let r = 0; r < rows; r++) {
        let line = '', hot = '';
        const y = r * LH + this.yOff;
        for (let c = 0; c < cols; c++) {
          const i = (r + 1) * stride + (c + 1);
          const v = L[i];
          const b = Math.floor(v);
          let ch = ' ';
          if (b !== Math.floor(L[i + 1]) || b !== Math.floor(L[i + stride])) {
            const gx = (L[i + 1] - L[i - 1]) / charW;
            const gy = (L[i + stride] - L[i - stride]) / LH;
            let a = Math.atan2(gy, gx) + Math.PI / 2;     // tangent direction
            a = ((a % Math.PI) + Math.PI) % Math.PI;
            const o = Math.PI / 8;
            ch = a < o || a >= 7 * o ? '-' : a < 3 * o ? '\\' : a < 5 * o ? '|' : '/';
          } else if (this.hatch && ((b % 4) + 4) % 4 === 0 && (c + r) % 3 === 0) {
            ch = '.';
          }
          const dx = c * charW - mx, dy = y - my;
          if (ch !== ' ' && dx * dx + dy * dy < R2) { hot += ch; line += ' '; }
          else { line += ch; hot += ' '; }
        }
        ctx.fillStyle = base;
        ctx.fillText(line, 0, y + LH / 2);
        if (pointer.active) { ctx.fillStyle = accent; ctx.fillText(hot, 0, y + LH / 2); }
      }
    }

    loop() {
      const tick = (now) => {
        if (!this.visible) return;
        if (now - this.last > 33) {         // ~30fps is plenty for ASCII
          this.t += 0.012;
          this.last = now;
          this.draw();
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }

  /* ---------------- gutter line numbers ---------------- */
  const doc = document.querySelector('.doc');
  const nums = document.querySelector('.gutter__nums');
  let lineCount = 0;
  const renderGutter = () => {
    const n = Math.ceil(doc.offsetHeight / LH);
    if (n === lineCount) return;
    lineCount = n;
    nums.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n');
  };
  new ResizeObserver(renderGutter).observe(doc);

  /* ---------------- current line + status bar ---------------- */
  const hl = document.querySelector('.line-highlight');
  const posEl = document.querySelector('.js-pos');
  const editor = document.querySelector('.editor');
  editor.addEventListener('pointermove', (e) => {
    const docRect = doc.getBoundingClientRect();
    const y = e.clientY - docRect.top;
    const ln = Math.max(0, Math.floor(y / LH));
    hl.style.top = `${doc.offsetTop + ln * LH}px`;
    const col = Math.max(0, Math.floor((e.clientX - docRect.left) / charW));
    posEl.textContent = `Ln ${ln + 1}, Col ${col + 1}`;
  }, { passive: true });

  /* ---------------- active tab follows scroll ---------------- */
  const tabs = [...document.querySelectorAll('.tab')];
  const fileEl = document.querySelector('.js-file');
  const sectionObs = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      const id = en.target.dataset.section;
      tabs.forEach((t) => {
        const on = t.dataset.tab === id;
        t.classList.toggle('is-active', on);
        if (on) {
          fileEl.textContent = t.textContent;
          t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
      });
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  document.querySelectorAll('[data-section]').forEach((s) => sectionObs.observe(s));

  /* ---------------- reveals ---------------- */
  const revealObs = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add('is-in'); revealObs.unobserve(en.target); }
    });
  }, { rootMargin: '0px 0px -10% 0px' });
  document.querySelectorAll('.reveal').forEach((el, i) => {
    el.style.transitionDelay = `${(i % 4) * 70}ms`;
    revealObs.observe(el);
  });

  /* ---------------- clock + year ---------------- */
  const timeEl = document.querySelector('.js-time');
  const tickClock = () => {
    timeEl.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };
  tickClock(); setInterval(tickClock, 15000);
  document.querySelector('.js-year').textContent = new Date().getFullYear();

  /* ---------------- boot ---------------- */
  let fields = [];
  const boot = () => {
    measureChar();
    renderGutter();
    fields = [...document.querySelectorAll('.field')].map((c) =>
      new Field(c, c.classList.contains('field--soft') ? { bands: 1.6, hatch: false } : {}));
  };
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(boot);
})();
