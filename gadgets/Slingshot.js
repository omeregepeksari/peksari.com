/* Slingshot, from Bencho (bencho.dev). MIT licensed: bencho.dev/licence.
   Ported from React to plain JavaScript for this site, and turned into a
   game: the ink ball is a basketball, and there is a hoop to hit. */
(() => {
/* ══ Slingshot ════════════════════════════════════════════
   A ball resting in an elastic socket on a small court. Pull it
   back and let go: it flies on an arc, bounces off the backboard, the
   rim, the sides and the floor, and comes back to the band.

   ── THE BAND IS THE SOCKET, STRETCHED ───────────────────
   The ball sits in a socket, and pulling it out does not draw a
   string: the socket itself stretches into a capsule that hugs both
   circles — the hull of the two, their outer tangents joined by the
   arcs. Let go and the band snaps back on a spring, past its rest
   and home.

   ── THE BAND IS A SPRING, THE FLIGHT IS GRAVITY ─────────
   How far the ball is pulled from its rest, capped on a rubber
   curve, sets the speed it leaves with, straight back the other way,
   and it grows faster than the pull: a full stretch throws hardest.
   From there it is gravity, the walls and the floor.

   ── THE GAME ────────────────────────────────────────────
   Every basket moves the hoop somewhere new; a miss leaves it where
   it was, so you can correct, and ends the run. From the fifth in a
   row the hoop also drifts up and down. The best run is kept in this
   browser only. */

const H = 380;
const R = 23;
/* the socket the ball sits in */
const SOCKET = 31;
const PULL = 110;
/* the floor, a little above the court's bottom edge */
const FLOOR = H - 22;
/* the band gives freely up to this share of PULL, then stiffens */
const FREE = 0.6;
/* the most the ball trembles at full strain, px */
const SHAKE = 0.7;
/* the rim: how wide it opens, and how thick its two ends are */
const RIM = 80;
const LIP = 4;
/* the backboard: how far behind the rim, and how far above and below */
const BACK = 12, UP = 78, DOWN = 14;
const NET = 46;
/* a run this long sets the hoop drifting */
const DRIFT_AT = 5;

/* how far the ball goes for how far the hand goes, both over PULL:
   one for one at first, then a steep rubber curve that only creeps
   toward the end however far you drag */
const give = (u) => (u <= FREE ? u : FREE + (1 - FREE) * Math.tanh(((u - FREE) / (1 - FREE)) * 0.7));
/* the strain at the end of the band, 0 until nearly taut, 1 at it */
const strainOf = (m) => clamp((m - 0.9) / 0.08, 0, 1);
const K = 8.5;
const G = 1100;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ── dust ──────────────────────────────────────────────────
   A burst of sparks off the sling as the ball leaves it, and
   another off the net when it drops through. Each is a short
   streak along its own flight, longer the faster it goes, so the
   burst reads as thrown rather than dropped. Each slows, sinks a
   little and fades in half a second. In the block's own ink, so it
   stays monochrome. A fixed pool, drawn into from the same loop as
   the ball — no element is made or thrown away while it flies. Off
   under reduced motion. */
const POOL = 48;
/* how many dots show where the shot will start out */
const DOTS = 9;

const KEY = "peksari-hoop-best";
const SAY = ["Good.", "Again.", "Bucket."];

window.Slingshot = function (root, {
  /* how hard the band throws, % */
  power = 100,
  /* how lively a bounce off the walls is, 0..100 */
  bounce = 60,
} = {}) {
  root.classList.add("sls");
  root.tabIndex = 0;
  root.setAttribute("role", "application");
  root.setAttribute("aria-label", "Basketball game. Arrow keys aim and set the power, space shoots.");
  root.innerHTML = `
    <div class="sls-score"><span>In a row <b>0</b></span><span>Best <b>0</b></span></div>
    <p class="sls-say" aria-live="polite"></p>
    <svg class="sls-svg" aria-hidden="true">
      <line class="sls-line" y1="${FLOOR}" y2="${FLOOR}" x1="0" x2="100%"/>
      <path class="sls-band"/>
      <g class="sls-aim">${`<circle r="2.5"/>`.repeat(DOTS)}</g>
      <g class="sls-hoop"><path class="sls-line sls-board"/><path class="sls-net"/></g>
    </svg>
    <span class="sls-ball" style="width:${R * 2}px;height:${R * 2}px" aria-hidden="true">
      <svg class="sls-seams" viewBox="-23 -23 46 46"><path d="M-23 0H23M0-23V23M-16-16.5Q-4 0-16 16.5M16-16.5Q4 0 16 16.5"/></svg>
    </span>
    <svg class="sls-svg" aria-hidden="true">
      <path class="sls-line sls-rim"/>
      <g class="sls-dust">${`<line opacity="0"/>`.repeat(POOL)}</g>
    </svg>`;
  const $ = (q) => root.querySelector(q);
  const ball = $(".sls-ball"), seams = $(".sls-seams"), band = $(".sls-band"), aim = $(".sls-aim"), say = $(".sls-say");
  const board = $(".sls-board"), net = $(".sls-net"), rim = $(".sls-rim"), dust = $(".sls-dust");
  const [runEl, bestEl] = root.querySelectorAll(".sls-score b");
  /* reduced motion: the band still stiffens, it does not shake, and
     the hoop does not drift */
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let W = 0, best = 0, run = 0;
  try { best = +localStorage.getItem(KEY) || 0; } catch { /* private window */ }
  /* high enough off the floor that a full pull has room under it */
  const REST = { x: 0, y: FLOOR - 128 };
  const hoop = { x: 0, y: 0, tx: 0, ty: 0, t: 0, sway: 0, vs: 0 };
  const s = {
    x: 0, y: 0, vx: 0, vy: 0, spin: 0,
    phase: "rest",   /* rest | held | fly | gone */
    /* the band's free end: on the ball while held, then sprung home */
    bx: 0, by: 0, bvx: 0, bvy: 0,
    air: 0, over: 0, down: false, raf: 0, last: 0, appear: 1, jx: 0, jy: 0, strain: 0,
    grip: null, specks: [],
    /* how hard the last throw was pulled, 0..1, and whether the
       ball has left the sling yet — the burst waits for that */
    pull: 0, fired: true,
    /* did this throw score, and did it touch iron on the way */
    made: false, iron: false,
    /* the keyboard's aim, as an angle and a share of the pull */
    ka: 1.0, kp: 0.6,
  };

  const score = () => { runEl.textContent = run; bestEl.textContent = best; };
  const tell = (t) => { say.textContent = t; };

  /* the speed a pull would give, from where the ball is held */
  /* the further the band is stretched, the more each pixel of it is
     worth: a short tug is a lob, a full stretch nearly twice that */
  const launch = (x, y) => {
    const u = clamp(Math.hypot(REST.x - x, REST.y - y) / PULL, 0, 1);
    const k = K * (power / 100) * (0.7 + 1.1 * u * u);
    return { vx: (REST.x - x) * k, vy: (REST.y - y) * k };
  };

  /* n specks from (x, y), aimed along (dx, dy) and fanned by `spread`
     radians, at about `speed` px/s */
  const puff = (x, y, dx, dy, n, speed, spread) => {
    if (still) return;
    const to = Math.atan2(dy, dx);
    for (let i = 0; i < n; i++) {
      const a = to + (Math.random() - 0.5) * spread;
      const v = speed * (0.45 + Math.random() * 0.9);
      s.specks.push({
        x: x + (Math.random() - 0.5) * 10, y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        t: 0, life: 0.35 + Math.random() * 0.35, r: 1.4 + Math.random() * 1.1,
      });
    }
    if (s.specks.length > POOL) s.specks.splice(0, s.specks.length - POOL);
  };

  /* somewhere new to the right of the sling, always reachable */
  const spot = () => {
    const x1 = W - RIM - BACK - 24, x0 = Math.min(x1, REST.x + SOCKET + 50);
    let x, y, n = 0;
    do { x = x0 + Math.random() * (x1 - x0); y = 130 + Math.random() * 90; }
    while (Math.hypot(x - hoop.tx, y - hoop.ty) < 50 && ++n < 20);
    hoop.tx = x; hoop.ty = y;
  };

  const paint = () => {
    const sp = Math.hypot(s.vx, s.vy);
    const st = s.phase === "fly" ? clamp(sp / 5200, 0, 0.16) : 0;
    const ang = Math.atan2(s.vy, s.vx);
    /* held at the limit, the ball trembles in the hand: two sines
       that never line up, scaled by how hard the band is strained */
    const j = s.phase === "held" && !still ? s.strain * SHAKE : 0;
    const t = performance.now() / 1000;
    s.jx = j * Math.sin(t * 60); s.jy = j * Math.cos(t * 49);
    ball.style.transform =
      `translate(${(s.x + s.jx - R).toFixed(2)}px, ${(s.y + s.jy - R).toFixed(2)}px) rotate(${ang}rad) scale(${(1 + st) * s.appear}, ${(1 - st * 0.7) * s.appear}) rotate(${-ang}rad)`;
    ball.style.opacity = s.phase === "gone" ? "0" : "1";
    seams.style.transform = `rotate(${s.spin.toFixed(3)}rad)`;
    /* the first stretch of the flight, dotted while the ball is held:
       enough to aim by, not enough to play itself */
    const v = s.phase === "held" ? launch(s.x, s.y) : null;
    const on = v && Math.hypot(REST.x - s.x, REST.y - s.y) >= 8;
    [...aim.children].forEach((c, i) => {
      const k = 0.07 + i * 0.045;
      c.setAttribute("opacity", on ? 1 - i / DOTS : 0);
      if (!on) return;
      c.setAttribute("cx", (REST.x + v.vx * k).toFixed(1));
      c.setAttribute("cy", (REST.y + v.vy * k + G * k * k / 2).toFixed(1));
    });
    /* the dust: the pool's lines, the live specks first */
    for (let i = 0; i < POOL; i++) {
      const c = dust.children[i], p = s.specks[i];
      if (!p) { c.setAttribute("opacity", "0"); continue; }
      const k = p.t / p.life;
      /* the streak trails behind the spark, its length its speed */
      const w = Math.hypot(p.vx, p.vy) || 1;
      const len = clamp(w * 0.028, 1.5, 12);
      c.setAttribute("x1", p.x.toFixed(1));
      c.setAttribute("y1", p.y.toFixed(1));
      c.setAttribute("x2", (p.x - (p.vx / w) * len).toFixed(1));
      c.setAttribute("y2", (p.y - (p.vy / w) * len).toFixed(1));
      c.setAttribute("stroke-width", p.r.toFixed(2));
      c.setAttribute("opacity", (0.8 * (1 - k) ** 1.4).toFixed(3));
    }
    /* the hoop: the rim goes in front of the ball, the rest behind */
    const x = hoop.x, y = hoop.y, b = x + RIM + BACK;
    board.setAttribute("d", `M${b} ${y - UP}V${y + DOWN}M${x + RIM} ${y}H${b}`);
    rim.setAttribute("d", `M${x} ${y}H${x + RIM}`);
    let d = "";
    for (let i = 0; i <= 5; i++) {
      const top = x + (RIM * i) / 5, f = (n) => x + RIM * (0.2 + 0.12 * n) + hoop.sway;
      if (i < 5) d += `M${top} ${y}L${f(i + 1)} ${y + NET}`;
      if (i) d += `M${top} ${y}L${f(i - 1)} ${y + NET}`;
    }
    net.setAttribute("d", d);
    /* the band: the socket's hull, stretched to its free end */
    const h = s.phase === "held" ? 1 : 0;
    band.setAttribute("d", hull(REST.x, REST.y, SOCKET, s.bx + s.jx * h, s.by + s.jy * h, R + 6));
  };

  /* two circles and the outer tangents between them: a capsule that
     hugs both, or the bigger circle alone when one holds the other */
  const hull = (ax, ay, ra, bx, by, rb) => {
    const d = Math.hypot(bx - ax, by - ay);
    if (d <= Math.abs(ra - rb) + 0.5) return `M${ax - ra},${ay}a${ra},${ra} 0 1,0 ${ra * 2},0a${ra},${ra} 0 1,0 ${-ra * 2},0Z`;
    const th = Math.atan2(by - ay, bx - ax);
    const ph = Math.acos(clamp((ra - rb) / d, -1, 1));
    const P = (cx, cy, r, t) => `${(cx + r * Math.cos(t)).toFixed(2)},${(cy + r * Math.sin(t)).toFixed(2)}`;
    return `M${P(ax, ay, ra, th + ph)}L${P(bx, by, rb, th + ph)}`
      + `A${rb},${rb} 0 0,0 ${P(bx, by, rb, th - ph)}`
      + `L${P(ax, ay, ra, th - ph)}`
      + `A${ra},${ra} 0 1,0 ${P(ax, ay, ra, th + ph)}Z`;
  };

  const respawn = () => {
    if (s.made) spot();
    s.phase = "rest"; s.x = REST.x; s.y = REST.y; s.vx = s.vy = s.spin = 0; s.appear = 0;
    wake();
  };

  /* bounce the ball off the nearest point of something solid */
  const hit = (px, py, r, e) => {
    const dx = s.x - px, dy = s.y - py, d = Math.hypot(dx, dy) || 1;
    if (d >= R + r) return;
    const nx = dx / d, ny = dy / d, vn = s.vx * nx + s.vy * ny;
    s.x = px + nx * (R + r); s.y = py + ny * (R + r);
    if (vn < 0) { s.vx -= (1 + e) * vn * nx; s.vy -= (1 + e) * vn * ny; }
    s.iron = true;
  };

  const basket = () => {
    s.made = true;
    run++;
    const top = run > best;
    if (top) { best = run; try { localStorage.setItem(KEY, best); } catch { /* private window */ } }
    score();
    tell(run === DRIFT_AT && !still ? "Now it moves." : s.iron ? SAY[run % SAY.length] : "Swish.");
    hoop.vs = clamp(s.vx, -300, 300) * 0.9 + 120;
    puff(hoop.x + RIM / 2, hoop.y + NET, 0, 1, s.iron ? 14 : 26, 260, 3);
  };

  const step = (dt) => {
    if (s.appear < 1) s.appear = Math.min(1, s.appear + dt * 5);
    /* the hoop glides to its place, and drifts on a long run */
    const drift = run >= DRIFT_AT && !still;
    if (drift) hoop.t += dt;
    const ease = 1 - Math.exp(-7 * dt);
    const ty = hoop.ty + (drift ? Math.sin(hoop.t * 1.6) * 34 : 0);
    hoop.x += (hoop.tx - hoop.x) * ease;
    hoop.y += (ty - hoop.y) * ease;
    hoop.vs += (-260 * hoop.sway - 9 * hoop.vs) * dt;
    hoop.sway += hoop.vs * dt;
    /* the drift stops when the game is closed */
    const moving = (drift && root.isConnected)
      || Math.abs(hoop.tx - hoop.x) + Math.abs(ty - hoop.y) > 0.1 || Math.abs(hoop.sway) + Math.abs(hoop.vs) > 0.1;
    /* the band's end: on the ball in the hand, sprung home otherwise */
    let banding = false;
    if (s.phase === "held") { s.bx = s.x; s.by = s.y; s.bvx = s.bvy = 0; }
    else {
      const k = 900, c = 2 * Math.sqrt(k) * 0.32;
      s.bvx += (-k * (s.bx - REST.x) - c * s.bvx) * dt;
      s.bvy += (-k * (s.by - REST.y) - c * s.bvy) * dt;
      s.bx += s.bvx * dt; s.by += s.bvy * dt;
      banding = Math.abs(s.bx - REST.x) + Math.abs(s.by - REST.y) + Math.abs(s.bvx) * 0.01 + Math.abs(s.bvy) * 0.01 > 0.05;
      if (!banding) { s.bx = REST.x; s.by = REST.y; s.bvx = s.bvy = 0; }
    }
    /* specks drift on, slowing, sinking a touch, until they fade */
    if (s.specks.length) {
      const drag = Math.exp(-4 * dt);
      for (const p of s.specks) {
        p.t += dt;
        p.vx *= drag;
        p.vy = p.vy * drag + 60 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      s.specks = s.specks.filter((p) => p.t < p.life);
    }
    if (s.phase !== "fly") return s.appear < 1 || banding || moving || s.specks.length > 0;
    /* the moment the ball crosses the sling's middle on its way out:
       the burst comes off the SLING, at the rim the ball leaves
       through, fanned along the throw — not off the ball where it
       was held. More, and faster, for a harder pull */
    if (!s.fired && (s.x - REST.x) * s.vx + (s.y - REST.y) * s.vy >= 0) {
      s.fired = true;
      const sp = Math.hypot(s.vx, s.vy) || 1;
      const ux = s.vx / sp, uy = s.vy / sp;
      puff(REST.x + ux * SOCKET, REST.y + uy * SOCKET, ux, uy, Math.round(10 + s.pull * 10), 150 + s.pull * 170, 1.7);
    }
    const e = 0.2 + (bounce / 100) * 0.6;
    const was = s.y;
    /* gravity waits until the ball has left the band, so it leaves
       along the line the dots drew */
    if (s.fired) s.vy += G * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.spin += (s.vx / R) * 0.35 * dt;
    /* through the hoop: the middle of the ball crosses the rim's line
       on its way down, between the two ends */
    if (!s.made && s.vy > 0 && was < hoop.y && s.y >= hoop.y && s.x > hoop.x && s.x < hoop.x + RIM) basket();
    /* the net slows it */
    if (s.made && s.y > hoop.y && s.y < hoop.y + NET && s.x > hoop.x && s.x < hoop.x + RIM) s.vx *= Math.exp(-9 * dt);
    /* iron and glass */
    hit(hoop.x, hoop.y, LIP, 0.5);
    hit(hoop.x + RIM, hoop.y, LIP, 0.5);
    hit(hoop.x + RIM + BACK, clamp(s.y, hoop.y - UP, hoop.y + DOWN), LIP, 0.6);
    /* the sides. There is no ceiling: a high one goes out of sight and
       comes back down */
    if (s.x < R) { s.x = R; s.vx = Math.abs(s.vx) * e; }
    if (s.x > W - R) { s.x = W - R; s.vx = -Math.abs(s.vx) * e; }
    if (s.y > FLOOR - R) {
      s.y = FLOOR - R; s.vy = -Math.abs(s.vy) * e; s.vx *= 0.8;
      if (Math.abs(s.vy) < 60) s.vy = 0;
      /* the first touch of the floor settles a miss */
      if (!s.made && run) { tell("Go again."); run = 0; score(); }
    }
    /* a moment to watch it bounce once the shot is decided, in or on the
       floor, then back to the band: the next shot matters more */
    s.air += dt;
    if (s.made || s.y >= FLOOR - R) s.down = true;
    if (s.down) s.over += dt;
    if (s.over > 0.9 || s.air > 4) { s.phase = "gone"; setTimeout(respawn, 200); }
    return true;
  };

  const wake = () => {
    if (s.raf) return;
    s.last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.033, (now - s.last) / 1000);
      s.last = now;
      let busy = false;
      for (let i = 0; i < 4; i++) busy = step(dt / 4) || busy;
      paint();
      s.raf = busy || s.phase === "held" ? requestAnimationFrame(tick) : 0;
    };
    s.raf = requestAnimationFrame(tick);
  };

  /* hold the ball this far from its rest, kept on the court */
  const hold = (dx, dy, m) => {
    s.x = clamp(REST.x + dx, R, W - R);
    s.y = Math.min(REST.y + dy, FLOOR - R);
    s.strain = strainOf(m);
  };

  const fire = () => {
    const pulled = Math.hypot(REST.x - s.x, REST.y - s.y);
    s.strain = 0;
    if (pulled < 8) { s.phase = "rest"; s.x = REST.x; s.y = REST.y; wake(); return; }
    const v = launch(s.x, s.y);
    s.vx = v.vx; s.vy = v.vy;
    s.phase = "fly";
    s.made = s.iron = false;
    s.air = s.over = 0; s.down = false;
    /* the burst waits until the ball clears the sling — see step() */
    s.pull = clamp(pulled / PULL, 0, 1);
    s.fired = false;
    tell("");
    wake();
  };

  ball.addEventListener("pointerdown", (e) => {
    if (s.grip || e.button !== 0 || (s.phase !== "rest" && s.phase !== "held")) return;
    e.preventDefault();
    /* the hand takes over from the keyboard's aim */
    s.x = REST.x; s.y = REST.y;
    s.grip = { id: e.pointerId, x: e.clientX, y: e.clientY };
    s.phase = "held";
    const mv = (ev) => {
      if (ev.pointerId !== s.grip?.id) return;
      let dx = ev.clientX - s.grip.x, dy = ev.clientY - s.grip.y;
      const d = Math.hypot(dx, dy);
      /* the band gives freely, then stiffens hard near its end */
      const m = give(d / PULL);
      if (d > 0) { dx *= (m * PULL) / d; dy *= (m * PULL) / d; }
      hold(dx, dy, m);
      wake();
    };
    const up = (ev) => {
      if (ev.pointerId !== s.grip?.id) return;
      s.grip = null;
      removeEventListener("pointermove", mv);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      /* a gesture the browser took away is not a shot */
      if (ev.type === "pointercancel") { s.x = REST.x; s.y = REST.y; }
      fire();
    };
    addEventListener("pointermove", mv);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    wake();
  });
  root.addEventListener("pointerenter", wake);

  root.addEventListener("keydown", (e) => {
    const aimBy = { ArrowUp: [0.04, 0], ArrowDown: [-0.04, 0], ArrowLeft: [0, -0.02], ArrowRight: [0, 0.02] }[e.key];
    if ((!aimBy && e.key !== " ") || e.metaKey || e.ctrlKey || e.altKey) return;
    /* the arrows also turn this site's pages: keep them here */
    e.preventDefault(); e.stopPropagation();
    if (s.grip || (s.phase !== "rest" && s.phase !== "held")) return;
    if (aimBy) { s.ka = clamp(s.ka + aimBy[0], 0.2, 1.5); s.kp = clamp(s.kp + aimBy[1], 0.2, 1); }
    s.phase = "held";
    hold(-Math.cos(s.ka) * s.kp * PULL, Math.sin(s.ka) * s.kp * PULL, 0);
    if (e.key === " " && !e.repeat) fire(); else wake();
  });
  root.addEventListener("blur", () => { if (s.phase === "held" && !s.grip) { s.x = REST.x; s.y = REST.y; fire(); } });

  /* the court is as wide as its column: lay it out again when that changes */
  new ResizeObserver(([o]) => {
    const w = Math.round(o.contentRect.width);
    if (!w || w === W) return;
    W = w;
    REST.x = clamp(W * 0.2, 92, 190);
    hoop.x = hoop.tx = W - RIM - BACK - Math.max(24, W * 0.08);
    hoop.y = hoop.ty = 150;
    if (s.phase !== "fly") { s.x = REST.x; s.y = REST.y; }
    s.bx = REST.x; s.by = REST.y;
    paint();
  }).observe(root);
  score();
};
})();
