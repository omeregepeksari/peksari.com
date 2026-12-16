/* The hidden games: at least one in every profile, opened by something on the page
   (any element with data-game). Each game is built when it opens and thrown
   away when it closes, so nothing runs behind the page. */
(() => {
const H = 380, INK = '#111111', YELLOW = '#f2b90c', PAPER = '#f7f5ef';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const load = k => { try { return localStorage.getItem('peksari-' + k) || ''; } catch { return ''; } };   // private windows can refuse
const save = (k, v) => { try { localStorage.setItem('peksari-' + k, v); } catch {} };
const picture = src => Object.assign(new Image(), { src });

/* the score line and the message, the same as the hoop's */
function hud(root, key, unit) {
  root.insertAdjacentHTML('beforeend', `<div class="sls-score"><span>${unit} <b>0</b></span><span>Best <b>0</b></span></div><p class="sls-say" aria-live="polite"></p>`);
  const [now, top] = root.querySelectorAll('.sls-score b'), say = root.querySelector('.sls-say');
  let best = +load(key + '-best') || 0;
  top.textContent = best;
  return {
    say: t => { say.textContent = t; },
    score(n) { now.textContent = n; if (n > best) { best = n; top.textContent = n; save(key + '-best', n); } }
  };
}

/* a canvas that fills the court, and a loop that ends with it */
function stage(root, label, { reset, draw }) {
  root.className = 'sls';
  root.tabIndex = 0;
  root.setAttribute('role', 'application');
  root.setAttribute('aria-label', label);
  const c = root.appendChild(document.createElement('canvas')), g = c.getContext('2d');
  c.className = 'sls-svg';
  let W = 0, last = 0;
  const tick = now => {
    if (!root.isConnected) return;
    const w = root.clientWidth, r = Math.min(devicePixelRatio || 1, 2);
    if (w !== W) { W = w; c.width = w * r; c.height = root.clientHeight * r; reset(W); }
    const dt = Math.min(.033, (now - last) / 1000 || 0);
    last = now;
    g.setTransform(r, 0, 0, r, 0, 0);
    g.clearRect(0, 0, W, root.clientHeight);
    g.fillStyle = g.strokeStyle = INK;
    draw(g, dt, W);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return e => { const b = root.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
}
const stand = (g, im, x, y, h) => { const iw = im.naturalWidth || im.width; if (iw) { const w = h * iw / (im.naturalHeight || im.height); g.drawImage(im, x - w / 2, y - h, w, h); } };   // feet at (x, y)

/* ---------- Ali: stack the floors, with Samba riding the next one ---------- */
function tower(root) {
  const FH = 30, GROUND = H - 22, photo = picture('img/samba.png'), samba = document.createElement('canvas');
  /* the photo cuts her off on the left: fade it, as the profile does */
  photo.onload = () => {
    const w = samba.width = photo.naturalWidth, h = samba.height = photo.naturalHeight, g = samba.getContext('2d'), f = g.createLinearGradient(0, 0, w * .22, 0);
    g.drawImage(photo, 0, 0);
    f.addColorStop(0, 'transparent'); f.addColorStop(1, '#000');
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = f; g.fillRect(0, 0, w, h);
  };
  let W, floors, t, cam, off, over, sx, cat;
  const ui = hud(root, 'tower', 'Floors');
  const width = () => floors.at(-1).w, left = () => (W - width()) / 2 * (1 + Math.sin(t));
  function reset(w) {
    W = w; const b = Math.min(240, W * .5);
    floors = [{ x: (W - b) / 2, w: b }]; t = -Math.PI / 2; cam = 0; off = []; over = 0; sx = cat = null;
    ui.score(0); ui.say('');
  }
  function drop() {
    if (over) { if (over > .5) reset(W); return; }
    const p = floors.at(-1), y = floors.length;
    let x = left(), l = Math.max(x, p.x), r = Math.min(x + p.w, p.x + p.w);
    if (r - l <= 0) {
      off.push({ x, w: p.w, n: y, y: 0, v: 0 }); cat = { x: x + p.w / 2, y: 0, v: -160 }; over = .001;
      ui.say('Tap to build again.'); return;
    }
    if (Math.abs(x - p.x) < 6) { l = p.x; r = p.x + p.w; ui.say('Perfect.'); }          // close enough counts, and costs nothing
    else { off.push({ x: x < p.x ? x : r, w: p.w - (r - l), n: y, y: 0, v: 0 }); ui.say(''); }
    floors.push({ x: l, w: r - l });
    ui.score(floors.length - 1);
    t = floors.length % 2 ? -Math.PI / 2 : Math.PI / 2;                                   // the next one comes from the other side
  }
  function floor(g, x, y, w) {
    g.fillStyle = INK; g.fillRect(x, y, w, FH - 2);
    g.fillStyle = YELLOW;
    const n = Math.floor((w - 8) / 22), o = (w - n * 22 + 10) / 2;
    for (let i = 0; i < n; i++) g.fillRect(x + o + i * 22, y + 8, 12, 12);
  }
  stage(root, 'Tower game. Press space to drop each floor.', { reset, draw(g, dt) {
    if (over) over += dt; else t += dt * (1.5 + floors.length * .06);
    cam += (Math.max(0, floors.length - 6) * FH - cam) * (1 - Math.exp(-6 * dt));
    const at = n => GROUND - (n + 1) * FH + cam;
    g.fillRect(0, GROUND + cam, W, 2);
    floors.forEach((f, i) => { if (at(i) < H) floor(g, f.x, at(i), f.w); });
    off = off.filter(o => { o.v += 1400 * dt; o.y += o.v * dt; floor(g, o.x, at(o.n) + o.y, o.w); return o.y < H; });
    if (cat) { cat.v += 1100 * dt; cat.y += cat.v * dt; stand(g, samba, cat.x, at(floors.length) + cat.y + 3, 62); return; }
    const x = left(), y = at(floors.length);
    floor(g, x, y, width());
    sx = x + width() / 2;
    stand(g, samba, sx, y + 3, 62);
  } });
  root.addEventListener('pointerdown', drop);
  root.addEventListener('keydown', e => { if (e.key === ' ' && !e.repeat) { e.preventDefault(); drop(); } });
}

/* ---------- Gökhan: Odin looks up, so drop him something to catch ---------- */
function fetch(root) {
  const FLOOR = H - 22, TALL = 168, odin = picture('img/odin.png'), keys = {};
  let W, x, to, balls, next, n, miss, hop, over;
  const ui = hud(root, 'fetch', 'Caught');
  function reset(w) { W = w; x = to = W / 2; balls = []; next = .4; n = miss = hop = over = 0; ui.score(0); ui.say(''); }
  const where = stage(root, 'Catching game. Left and right arrows move Odin, space starts again.', { reset, draw(g, dt) {
    if (over) over += dt;
    to = clamp(to + ((keys.ArrowRight || 0) - (keys.ArrowLeft || 0)) * 520 * dt, 40, W - 40);
    x += (to - x) * (1 - Math.exp(-14 * dt));
    hop = Math.max(0, hop - dt * 4);
    if (!over && (next -= dt) < 0) {
      /* never further from the last one than Odin can run */
      const p = balls.at(-1)?.x ?? W / 2, reach = Math.min(W * .45, 300);
      balls.push({ x: clamp(p + (Math.random() * 2 - 1) * reach, 30, W - 30), y: -20, v: 130 + n * 5, s: Math.random() * 6 });
      next = Math.max(.55, 1.35 - n * .025);
    }
    g.fillRect(0, FLOOR, W, 2);
    stand(g, odin, x, FLOOR - Math.sin(hop * Math.PI) * 16, TALL);
    const head = FLOOR - TALL + 54;                                                       // his mouth: the tail is higher than his head
    balls = balls.filter(b => {
      b.v += 120 * dt; b.y += b.v * dt; b.s += 3 * dt;
      if (!over && Math.abs(b.x - x + 8) < 42 && b.y > head - 14 && b.y < head + 34) { ui.score(++n); ui.say(n % 10 ? '' : 'Good dog.'); hop = 1; return false; }
      if (b.y > FLOOR - 12) {
        if (!over && ++miss === 3) { over = .001; ui.say('Good dog. Tap to go again.'); } else if (!over) ui.say(miss === 1 ? 'Two left.' : 'One left.');
        return false;
      }
      g.save(); g.translate(b.x, b.y); g.rotate(b.s);
      g.beginPath(); g.arc(0, 0, 12, 0, 7); g.fillStyle = PAPER; g.fill(); g.lineWidth = 2; g.stroke();
      g.beginPath(); g.arc(-14, 0, 12, -.8, .8); g.moveTo(14 - 12 * Math.cos(.8), -12 * Math.sin(.8)); g.arc(14, 0, 12, Math.PI + .8, Math.PI - .8, true); g.stroke();
      g.restore();
      return true;
    });
  } });
  const again = () => { if (over > .5) reset(W); };
  root.addEventListener('pointermove', e => { to = where(e).x; });
  root.addEventListener('pointerdown', e => { to = where(e).x; again(); });
  root.addEventListener('keydown', e => { if (/^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); keys[e.key] = 1; } else if (e.key === ' ') { e.preventDefault(); again(); } });
  root.addEventListener('keyup', e => { delete keys[e.key]; });
  root.addEventListener('blur', () => { delete keys.ArrowLeft; delete keys.ArrowRight; });
}

/* ---------- Gökçe: Dori and a dot that will not sit still ---------- */
function dot(root) {
  const dori = picture('img/dori.png'), LONG = 20;
  let W, d, n, left, over, tilt, ring, paw;
  const ui = hud(root, 'dot', 'Caught');
  const jump = () => {
    let x, y, i = 0;
    do { x = 40 + Math.random() * (W - 80); y = 100 + Math.random() * (H - 150); } while (Math.hypot(x - d.tx, y - d.ty) < 110 && ++i < 20);
    d.tx = x; d.ty = y; d.wait = Math.max(.5, 1.15 - n * .03);
  };
  function reset(w) { W = w; d = { x: W * .7, y: 150, tx: W * .7, ty: 150, wait: 1e9 }; n = over = tilt = 0; left = LONG; ring = null; paw = null; ui.score(0); ui.say(''); }
  const where = stage(root, 'Dot game. Arrow keys move the paw, space pounces.', { reset, draw(g, dt) {
    if (over) over += dt;
    else if (n) {                                                                          // the clock starts with the first catch
      left -= dt;
      if (left <= 0) { over = .001; ui.say('Time. Tap to go again.'); } else ui.say(Math.ceil(left) + 's');
      if ((d.wait -= dt) < 0) jump();
    }
    const k = 1 - Math.exp(-13 * dt);
    d.x += (d.tx - d.x) * k; d.y += (d.ty - d.y) * k;
    /* Dori leans after it */
    tilt += (clamp((d.x - W / 2) / W, -.5, .5) * .5 - tilt) * (1 - Math.exp(-5 * dt));
    g.save(); g.translate(W / 2, H + 4); g.rotate(tilt); stand(g, dori, 0, 0, 190); g.restore();
    g.fillStyle = g.strokeStyle = YELLOW;
    if (!over) { g.beginPath(); g.arc(d.x, d.y, 15, 0, 7); g.fill(); }
    if (ring) { ring.t += dt * 3; if (ring.t > 1) ring = null; else { g.globalAlpha = 1 - ring.t; g.lineWidth = 3; g.beginPath(); g.arc(ring.x, ring.y, 15 + ring.t * 40, 0, 7); g.stroke(); g.globalAlpha = 1; } }
    if (paw) { g.strokeStyle = PAPER; g.lineWidth = 2; g.beginPath(); g.arc(paw.x, paw.y, 24, 0, 7); g.stroke(); }
  } });
  root.classList.add('dark');
  const pounce = p => {
    if (over) { if (over > .5) reset(W); return; }
    if (Math.hypot(p.x - d.x, p.y - d.y) > 36) return;
    ring = { x: d.x, y: d.y, t: 0 }; ui.score(++n); jump();
  };
  root.addEventListener('pointerdown', e => { paw = null; pounce(where(e)); });
  root.addEventListener('keydown', e => {
    const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!m && e.key !== ' ') return;
    e.preventDefault();
    paw ??= { x: W / 2, y: H / 2 };
    if (m) { paw.x = clamp(paw.x + m[0] * 28, 20, W - 20); paw.y = clamp(paw.y + m[1] * 28, 20, H - 20); } else if (!e.repeat) pounce(paw);
  });
}

/* ---------- Ece: set the word by eye. The answer is the typeface's own spacing ---------- */
function kern(root) {
  const WORDS = ['Peksarı', 'Barcelona', 'Poster', 'İzmir', 'Avatar', 'Type'];
  root.className = 'sls kern';
  root.innerHTML = '<div class="kern-word"></div><button class="kern-go" type="button"></button>';
  const box = root.firstChild, go = root.lastChild, ui = hud(root, 'kern', 'Score');
  let w = -1, set, size, done;
  function lay() {
    w = (w + 1) % WORDS.length; done = false; go.textContent = 'Check'; ui.say('');
    const word = [...WORDS[w]];
    /* set the word normally once, to read where each letter belongs */
    box.style.fontSize = '100px'; box.textContent = WORDS[w];
    const r = document.createRange(), text = box.firstChild; r.selectNodeContents(box);
    size = Math.min(120, 100 * (root.clientWidth - 64) / r.getBoundingClientRect().width);
    box.style.fontSize = size + 'px';
    const o = box.getBoundingClientRect().left;
    const at = word.map((_, i) => { r.setStart(text, i); r.setEnd(text, i + 1); return r.getBoundingClientRect().left - o; });
    box.style.width = r.getBoundingClientRect().right - o + 'px'; box.style.height = size * 1.2 + 'px';
    box.textContent = '';
    set = word.map((ch, i) => {
      const fixed = !i || i === word.length - 1, el = document.createElement('button');
      const push = fixed ? 0 : (Math.random() < .5 ? -1 : 1) * (.06 + Math.random() * .1) * size;
      el.type = 'button'; el.textContent = ch; el.lang = 'tr'; el.disabled = fixed;
      el.setAttribute('aria-label', `Letter ${ch}`);
      const s = { el, ch, home: at[i], x: at[i] + push, fixed };
      const move = x => { s.x = clamp(x, 0, at.at(-1)); el.style.left = s.x + 'px'; };
      move(s.x);
      el.addEventListener('pointerdown', e => {
        if (done) return;
        const from = e.clientX - s.x;
        el.setPointerCapture(e.pointerId);
        el.onpointermove = v => move(v.clientX - from);
        el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; };
      });
      el.addEventListener('keydown', e => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k && !done) { e.preventDefault(); move(s.x + k); } });
      box.append(el);
      return s;
    });
  }
  go.addEventListener('click', () => {
    if (done) return lay();
    done = true;
    const loose = set.filter(s => !s.fixed), miss = loose.reduce((a, s) => a + Math.abs(s.x - s.home), 0) / loose.length / size;
    const n = Math.max(0, Math.round(100 - miss * 500));
    ui.score(n);
    ui.say(n > 95 ? 'Perfect eye.' : n > 85 ? 'Very close.' : n > 70 ? 'Nearly.' : 'Look again.');
    /* the typeface's own setting, in outline behind yours */
    for (const s of loose) { const g = document.createElement('i'); g.textContent = s.ch; g.style.left = s.home + 'px'; g.setAttribute('aria-hidden', 'true'); box.prepend(g); s.el.onpointermove = null; }
    go.textContent = 'Next word';
  });
  lay();
}

/* ---------- Ege: three levels of BoxLogic, his own game (github.com/omeregepeksari/TryOuts) ----------
   The maps are its levels 6, 8 and 9. `best` is the fewest moves each can be done in, found by searching every position. */
function boxlogic(root) {
  const LEVELS = [
    { best: 19, map: `########
#      #
# $..$ #
#  @   #
# $..$ #
#      #
########` },
    { best: 37, map: `#########
#   #   #
# $ # $ #
#  ...  #
# @ # $ #
#   #   #
#########` },
    { best: 52, map: `########
#  @   #
# $ $  #
### ## ###
# $..$ #
#  ..  #
##########` }
  ];
  const TOP = 88, ROOM = 284;                                                              // the board sits between the score and the buttons
  let n = 0, wall, target, crates, me, cols, rows, moves, won, from;
  const at = (x, y) => crates.find(c => c.x === x && c.y === y);
  const where = stage(root, 'BoxLogic. Arrow keys move, R starts the level again.', { reset() {}, draw(g, dt, W) {
    const T = Math.floor(Math.min(46, (W - 24) / cols, ROOM / rows)), k = 1 - Math.exp(-24 * dt);
    g.translate(Math.round((W - cols * T) / 2), TOP + Math.round((ROOM - rows * T) / 2));
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      if (wall[y][x]) g.fillRect(x * T, y * T, T + .5, T + .5);
      else if (target[y][x]) { g.beginPath(); g.arc((x + .5) * T, (y + .5) * T, T * .2, 0, 7); g.lineWidth = 2; g.stroke(); }
    }
    for (const c of [...crates, me]) { c.px += (c.x - c.px) * k; c.py += (c.y - c.py) * k; }
    for (const c of crates) {
      const x = c.px * T + 4, y = c.py * T + 4, w = T - 8, home = target[c.y][c.x];
      g.beginPath(); g.roundRect(x, y, w, w, 5); g.fillStyle = home ? INK : PAPER; g.fill(); g.lineWidth = 2; g.stroke();
      if (home) { g.strokeStyle = YELLOW; g.lineWidth = 3; g.beginPath(); g.moveTo(x + w * .27, y + w * .52); g.lineTo(x + w * .44, y + w * .69); g.lineTo(x + w * .74, y + w * .33); g.stroke(); g.strokeStyle = INK; }
      else g.strokeRect(x + w * .2, y + w * .2, w * .6, w * .6);
    }
    const x = (me.px + .5) * T, y = (me.py + .5) * T;
    g.fillStyle = INK; g.beginPath(); g.arc(x, y, T * .34, 0, 7); g.fill();
    g.fillStyle = YELLOW; g.beginPath(); g.arc(x - T * .13, y - T * .08, T * .07, 0, 7); g.arc(x + T * .13, y - T * .08, T * .07, 0, 7); g.fill();
  } });
  root.classList.add('box');
  root.insertAdjacentHTML('beforeend', '<div class="sls-score"><span>Level <b></b></span><span>Moves <b></b></span><span>Best <b></b></span></div><p class="sls-say" aria-live="polite"></p><div class="box-go"><button type="button">Reset</button><button type="button" hidden></button></div>');
  const [lv, mv, bs] = root.querySelectorAll('.sls-score b'), say = root.querySelector('.sls-say'), [again, next] = root.querySelectorAll('.box-go button');
  const score = () => { lv.textContent = `${n + 1}/${LEVELS.length}`; mv.textContent = moves; bs.textContent = load('box-' + n) || '–'; };
  function start(i) {
    n = i; moves = 0; won = false; crates = [];
    const map = LEVELS[n].map.split('\n');
    rows = map.length; cols = map[0].length;
    wall = map.map(r => [...r].map(c => c === '#')); target = map.map(r => [...r].map(c => c === '.'));
    map.forEach((r, y) => [...r].forEach((c, x) => { const o = { x, y, px: x, py: y }; if (c === '$') crates.push(o); if (c === '@') me = o; }));
    next.hidden = true; say.textContent = `Possible in ${LEVELS[n].best}.`;
    score();
  }
  function step(dx, dy) {
    if (won) return;
    const x = me.x + dx, y = me.y + dy, c = at(x, y);
    if (wall[y][x] || (c && (wall[y + dy][x + dx] || at(x + dx, y + dy)))) return;
    if (c) { c.x += dx; c.y += dy; }
    me.x = x; me.y = y; moves++;
    if (crates.every(c => target[c.y][c.x])) {
      won = true;
      const b = +load('box-' + n), last = n === LEVELS.length - 1;
      if (!b || moves < b) save('box-' + n, moves);
      say.textContent = moves <= LEVELS[n].best ? 'Perfect. Can’t be beaten.' : last ? 'That’s all three.' : 'Solved.';
      next.textContent = last ? 'Play again' : 'Next level'; next.hidden = false;
    }
    score();
  }
  again.onclick = () => { start(n); root.focus({ preventScroll: true }); };
  next.onclick = () => { start((n + 1) % LEVELS.length); root.focus({ preventScroll: true }); };
  root.addEventListener('keydown', e => {
    const m = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }[e.code];
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (m) { e.preventDefault(); step(...m); } else if (e.code === 'KeyR') start(n);
  });
  /* swipe to move, or tap the side you want to go to */
  root.addEventListener('pointerdown', e => { from = e.target.closest('button') ? null : where(e); });
  root.addEventListener('pointerup', e => {
    if (!from) return;
    const p = where(e), W = root.clientWidth, T = Math.floor(Math.min(46, (W - 24) / cols, ROOM / rows));
    let dx = p.x - from.x, dy = p.y - from.y;
    if (Math.hypot(dx, dy) < 16) { dx = p.x - (W - cols * T) / 2 - (me.x + .5) * T; dy = p.y - TOP - (ROOM - rows * T) / 2 - (me.y + .5) * T; }
    from = null;
    Math.abs(dx) > Math.abs(dy) ? step(Math.sign(dx), 0) : step(0, Math.sign(dy));
  });
  start(0);
}

const GAMES = {
  tower: ['Samba’s tower.', 'Tap to drop each floor. Line them up.', tower],
  fetch: ['Fetch, Odin.', 'Move Odin under the balls. Three misses and it’s over.', fetch],
  dot: ['Quick, Dori.', 'Tap the dot before it gets away. You have 20 seconds.', dot],
  kern: ['Space it out.', 'Drag the letters until the gaps look even. The first and last stay put.', kern],
  hoop: ['Take a shot.', 'Pull the ball back and let go.', root => Slingshot(root)],
  box: ['BoxLogic.', 'Push every crate onto a circle. You can only push, never pull, and only one crate at a time. Move with the arrow keys, or swipe on a phone. Stuck? Press <kbd>R</kbd> or tap Reset to start the level again.', boxlogic]
};

const box = document.createElement('dialog');
box.className = 'game';
box.setAttribute('aria-labelledby', 'game-h');
box.innerHTML = '<div class="game-head"><div><h2 id="game-h"></h2><p></p></div><button class="game-x" type="button">Close</button></div><div class="game-body"></div><p class="game-found"></p>';
document.body.append(box);
const body = box.querySelector('.game-body');
box.querySelector('.game-x').onclick = () => box.close();
box.addEventListener('close', () => body.replaceChildren());
box.addEventListener('keydown', e => e.stopPropagation());              // the arrows also turn the site's pages: keep them here
addEventListener('hashchange', () => box.open && box.close());

document.addEventListener('click', e => {
  const key = e.target.closest('[data-game]')?.dataset.game;
  if (!key) return;
  const [title, how, play] = GAMES[key], all = Object.keys(GAMES);
  const found = new Set(load('found').split(',').filter(k => all.includes(k))).add(key);
  save('found', [...found]);
  box.querySelector('h2').textContent = title;
  box.querySelector('.game-head p').innerHTML = how;
  box.querySelector('.game-found').textContent = found.size === all.length ? 'You found them all.' : `${found.size} of ${all.length} found. Every profile hides at least one.`;
  box.showModal();
  const root = body.appendChild(document.createElement('div'));
  play(root);
  (root.tabIndex < 0 ? root.querySelector('button:enabled') : root).focus({ preventScroll: true });
});
})();
