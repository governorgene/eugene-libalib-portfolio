// ECL portfolio, rail layout (redesign 2026-12-09). Plain JS, no build step.
// Every page loads this file. Each block checks for its own elements and stands down without them.

// ===== Old single-page anchors =====
// Links shared before the redesign point at sections of one long page (index.html#work and so
// on). Send them to the page that now holds that section.
(function redirectOldAnchors() {
  if (document.body.dataset.page !== 'home') return;
  const moved = {
    '#case-studies': 'case-studies.html',
    '#case-crm': 'case-studies.html#case-crm',
    '#case-landing': 'case-studies.html#case-landing',
    '#case-campaigns': 'case-studies.html#case-campaigns',
    '#case-receptionist': 'case-studies.html#case-receptionist',
    '#work': 'experience.html',
    '#expertise': 'services.html#work-areas',
    '#contact': 'contact.html',
  };
  const follow = () => {
    const to = moved[location.hash];
    if (to) location.replace(to);
  };
  follow();
  window.addEventListener('hashchange', follow); // an old link followed from this same page
})();

// ===== Footer year =====
document.querySelectorAll('[data-year]').forEach((el) => {
  el.textContent = new Date().getFullYear();
});

// ===== Touch press states =====
// iOS Safari applies :active on touch only when a touchstart listener exists. A passive one is
// enough and never holds up scrolling.
document.addEventListener('touchstart', () => {}, { passive: true });

// ===== Saved settings =====
const store = {
  get(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* private mode: the choice lasts this page only */ }
  },
};

// ===== Theme toggle =====
// The page opens dark. The head script has already applied a saved choice before the first paint;
// this keeps the toggles' names and the browser colour in step with it.
(function initThemeToggle() {
  const root = document.documentElement;
  const toggles = document.querySelectorAll('.theme-toggle');
  const meta = document.querySelector('meta[name="theme-color"]');

  const sync = () => {
    const light = root.dataset.theme === 'light';
    toggles.forEach((t) => {
      if (t.classList.contains('icon-btn')) {
        t.setAttribute('aria-label', light ? 'Switch to dark mode' : 'Switch to light mode');
      }
    });
    if (meta) meta.setAttribute('content', light ? '#f1f0ec' : '#080b11');
  };

  toggles.forEach((t) => {
    t.addEventListener('click', () => {
      const next = root.dataset.theme === 'light' ? 'dark' : 'light';
      root.dataset.theme = next;
      store.set('theme', next);
      sync();
      document.dispatchEvent(new CustomEvent('themechange'));
    });
  });
  sync();
})();

// ===== Experience filter =====
(function initRoleFilter() {
  const buttons = document.querySelectorAll('.filter');
  const roles = document.querySelectorAll('.role');
  const status = document.querySelector('.filter-status [role="status"]');
  if (!buttons.length || !roles.length) return;

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const filter = btn.dataset.filter;
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));

      let shown = 0;
      roles.forEach((role) => {
        const match = filter === 'all' || (role.dataset.roles || '').split(/\s+/).includes(filter);
        role.hidden = !match;
        if (match) shown += 1;
      });
      if (status) {
        status.textContent = filter === 'all'
          ? `Showing all ${roles.length} roles.`
          : `Showing ${shown} of ${roles.length} roles: ${btn.textContent.trim()}.`;
      }
    });
  });
})();

// ===== Warp starfield =====
// Stars fly out from a vanishing point and leave streaks, over a soft Milky Way haze and fine dust.
// The haze and dust sit on their own canvas, drawn once per resize. The streaks are redrawn every
// frame while motion is on. The Pause motion button freezes them on the current frame (WCAG 2.2.2:
// anything that moves for more than 5 s needs a way to stop it), and the choice is remembered.
// A visitor who asks the system for reduced motion gets the still frame until they press play.
(function initStarfield() {
  const root = document.documentElement;
  const host = document.createElement('div');
  host.className = 'sky';
  host.setAttribute('aria-hidden', 'true');
  const haze = document.createElement('canvas');
  haze.className = 'sky__haze';
  const warp = document.createElement('canvas');
  warp.className = 'sky__warp';
  host.append(haze, warp);
  document.body.prepend(host);

  const hctx = haze.getContext('2d');
  const ctx = warp.getContext('2d');
  if (!hctx || !ctx) return;

  const SPEED = 0.11;    // depth travelled per second; a star lives about 9 s
  const TRAIL = 0.15;    // depth behind the head that the streak reaches back to
  const NEAR = 0.035;    // a star this close has passed the viewer and starts again far away
  const ACCENT = 0.16;   // share of streaks drawn in the accent colour
  // About 30 drawings a second on any screen. Without it a 144 Hz monitor drew 144, for motion that
  // looks the same. A little under 1000 / 30, so a 60 Hz screen lands on every second frame.
  const FRAME_MS = 31;

  let width = 0;
  let height = 0;
  let ratio = 0;
  let stars = [];
  let colour = { star: '232, 241, 255', accent: '0, 229, 255', strength: 1 };
  let frame = 0;
  let last = 0;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const saved = store.get('motion');
  let still = saved ? saved === 'still' : reduced.matches;

  // Seeded, so the haze and dust land in the same places on every visit and every resize.
  const seeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function readColours() {
    const css = getComputedStyle(root);
    colour = {
      star: css.getPropertyValue('--star').trim() || colour.star,
      accent: css.getPropertyValue('--star-accent').trim() || colour.accent,
      strength: Number.isFinite(parseFloat(css.getPropertyValue('--star-strength')))
        ? parseFloat(css.getPropertyValue('--star-strength'))
        : 1,
    };
  }

  function spawn(star, anywhere) {
    // Spread across a square wider than the screen, so streaks also run in from the edges.
    star.x = (Math.random() * 2 - 1) * 1.4;
    star.y = (Math.random() * 2 - 1) * 1.4;
    star.z = anywhere ? NEAR + Math.random() * (1 - NEAR) : 1;
    star.accent = Math.random() < ACCENT;
    return star;
  }

  // The vanishing point sits in the middle of the content area: right of the rail where the
  // rail shows, the middle of the screen on phones.
  const rail = document.querySelector('.rail');
  let railWidth = 0;
  const centre = () => ({
    x: railWidth + (width - railWidth) / 2,
    y: height * 0.46,
  });

  function drawHaze() {
    const rnd = seeded(23);
    hctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    hctx.clearRect(0, 0, width, height);

    // A diagonal band from the lower left to the upper right, built from soft blobs.
    const blobs = 46;
    for (let i = 0; i < blobs; i++) {
      const t = i / (blobs - 1);
      const along = -0.15 + t * 1.3;
      const off = (rnd() - 0.5) * 0.22;
      const x = width * (along + off * 0.5);
      const y = height * (1.05 - along * 0.95 + off);
      const r = Math.max(width, height) * (0.08 + rnd() * 0.14);
      const warm = rnd() < 0.35;
      const g = hctx.createRadialGradient(x, y, 0, x, y, r);
      const tint = warm ? '214, 196, 170' : '150, 176, 220';
      const a = 0.03 + rnd() * 0.045;
      g.addColorStop(0, `rgba(${tint}, ${a})`);
      g.addColorStop(1, `rgba(${tint}, 0)`);
      hctx.fillStyle = g;
      hctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // Dust: tiny still stars, denser along the band.
    const count = Math.round(Math.min(1600, (width * height) / 900));
    for (let i = 0; i < count; i++) {
      const nearBand = rnd() < 0.6;
      let x = rnd() * width;
      let y = rnd() * height;
      if (nearBand) {
        const along = rnd() * 1.2 - 0.1;
        const off = (rnd() + rnd() + rnd() - 1.5) * 0.12;
        x = width * (along + off * 0.5);
        y = height * (1.05 - along * 0.95 + off);
      }
      const a = 0.12 + rnd() * rnd() * 0.55;
      hctx.fillStyle = rnd() < 0.15 ? `rgba(255, 226, 196, ${a})` : `rgba(232, 241, 255, ${a})`;
      const size = rnd() < 0.04 ? 1.5 : 0.9;
      hctx.fillRect(x, y, size, size);
    }
  }

  function drawWarp() {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const { x: cx, y: cy } = centre();
    const focal = Math.max(width, height) * 0.42;
    ctx.lineCap = 'round';

    for (const s of stars) {
      const hx = cx + (s.x / s.z) * focal;
      const hy = cy + (s.y / s.z) * focal;
      const tz = Math.min(1, s.z + TRAIL);
      const tx = cx + (s.x / tz) * focal;
      const ty = cy + (s.y / tz) * focal;
      const near = 1 - s.z;                  // 0 far away, 1 right in front
      const alpha = Math.min(1, 0.12 + near * near * 1.15) * colour.strength;
      if (alpha < 0.01) continue;
      const rgb = s.accent ? colour.accent : colour.star;

      const grad = ctx.createLinearGradient(tx, ty, hx, hy);
      grad.addColorStop(0, `rgba(${rgb}, 0)`);
      grad.addColorStop(1, `rgba(${rgb}, ${alpha * (s.accent ? 0.75 : 0.85)})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 0.5 + near * 1.5;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();

      // A bright head on the nearest stars.
      if (near > 0.6) {
        ctx.fillStyle = `rgba(${rgb}, ${alpha})`;
        ctx.beginPath();
        ctx.arc(hx, hy, 0.6 + near * 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function step(dt) {
    const { x: cx, y: cy } = centre();
    const focal = Math.max(width, height) * 0.42;
    for (const s of stars) {
      s.z -= SPEED * dt;
      const hx = cx + (s.x / s.z) * focal;
      const hy = cy + (s.y / s.z) * focal;
      if (s.z < NEAR || hx < -40 || hx > width + 40 || hy < -40 || hy > height + 40) spawn(s, false);
    }
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (last && now - last < FRAME_MS) return; // too soon for the next drawing
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0; // a slow frame never jumps stars
    last = now;
    step(dt);
    drawWarp();
  }

  function play() {
    if (frame) return;
    last = 0;
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    drawWarp();
  }

  function resize() {
    const w = host.clientWidth;
    const h = host.clientHeight;
    const r = Math.min(window.devicePixelRatio || 1, 2);
    if (w === width && h === height && r === ratio) return; // some phones fire resize on scroll
    width = w;
    height = h;
    ratio = r;
    railWidth = rail ? rail.offsetWidth : 0; // 0 while the rail is hidden on phones
    for (const c of [haze, warp]) {
      c.width = Math.round(w * r);
      c.height = Math.round(h * r);
    }
    const count = Math.round(Math.min(340, Math.max(90, (w * h) / 4200)));
    stars = Array.from({ length: count }, (_, i) => stars[i] || spawn({}, true));
    drawHaze();
    drawWarp();
  }

  // ----- Pause motion button(s) -----
  const toggles = document.querySelectorAll('.motion-toggle');
  function apply() {
    root.classList.toggle('is-still', still);
    // The name says what a press does, so there is no aria-pressed as well: the two would contradict.
    toggles.forEach((t) => {
      if (t.classList.contains('icon-btn')) {
        t.setAttribute('aria-label', still ? 'Play background motion' : 'Pause background motion');
      }
    });
    // The light theme draws no starfield (--star-strength 0), so nothing runs there.
    if (still || colour.strength === 0) stop();
    else play();
  }
  toggles.forEach((t) => {
    t.addEventListener('click', () => {
      still = !still;
      store.set('motion', still ? 'still' : 'moving');
      apply();
    });
  });

  document.addEventListener('themechange', () => {
    readColours();
    apply();
  });

  readColours();
  resize();
  window.addEventListener('resize', resize);
  apply();
})();
