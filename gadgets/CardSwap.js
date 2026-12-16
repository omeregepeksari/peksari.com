/* CardSwap, from Bencho (bencho.dev). MIT licensed: bencho.dev/licence.
   Ported from React to plain JavaScript for this site. */
(() => {
/* ══ Card swap ════════════════════════════════════════════
   A stack of photo cards in depth, each a step further back and up
   to the right, slanted. Press the front card, or drag and fling it,
   and it goes straight to the back while the rest step forward.
   With Auto on it also does that by itself every few seconds,
   pausing while a pointer is on the stack.

   ── A CARD IS ITS SLOT ──────────────────────────────────
   The order is the only state: which card is in front, which is
   behind it. A slot is a fixed transform, so moving a card is
   changing its slot and letting the transition carry it — the card
   sent back takes the back slot's paint order AT ONCE and travels
   there behind the others. That needs the paint order to be the
   z-index and not the depth, so the stage is flat (no preserve-3d)
   and the perspective sits on the stage itself, aimed at the
   block's middle as it was when it sat on .csw. */

const W = 360;
const H = 350;
const CW = 196;
const CH = 246;
const STEP_X = 34;
const STEP_Y = 26;
const STEP_Z = 70;


const slot = (k) =>
  `translate3d(${k * STEP_X}px, ${-k * STEP_Y}px, ${-k * STEP_Z}px) skewY(6deg)`;

window.CardSwap = function (root, {
  /* the cards, front first: { id, title, src } */
  cards = [],
  /* off by default: a stack that reshuffles itself on a timer is a
     thing that keeps moving while you are reading the page */
  auto = false,
  /* seconds between swaps, when it is on */
  every = 4,
} = {}) {
  let order = cards.map((c) => c.id), timer = 0;
  const els = { current: {} };
  const st = { current: { hover: false, drag: null } };
  root.classList.add("csw");
  root.style.cssText = `width:${W}px;height:${H}px`;
  root.innerHTML = `<div class="csw-stage" style="width:${CW}px;height:${CH}px"></div>`;

  /* the slot is a variable the stylesheet turns into the
     transform; the drag writes the transform itself, which
     wins until it is cleared */
  const place = () => {
    for (const c of cards) {
      const k = order.indexOf(c.id), el = els.current[c.id];
      el.style.zIndex = cards.length - k;
      el.style.setProperty("--t", slot(k));
      el.toggleAttribute("data-front", k === 0);
    }
  };

  /* send the front card to the back: it takes the back slot now, from
     wherever it is — the front slot, or where a drag left it */
  /* every card goes back to its slot: no drag survives a swap, so a
     card can never be left holding where a hand once put it */
  const settle = () => {
    for (const el of Object.values(els.current)) if (el) { el.style.transition = ""; el.style.transform = ""; }
  };

  const swap = () => {
    settle();
    order = [...order.slice(1), order[0]];
    place();
    tick();
  };

  /* ── the drag ────────────────────────────────────────────
     Only the card that was grabbed moves, and the window hears the
     gesture, so it cannot be lost off the edge of the block or picked
     up by a card the pointer passes over. A real press takes over from
     a scripted one. Past a little way the card is on a rubber band, so
     a long drag cannot carry it out of the block. */
  const unhook = { current: () => {} };
  const grab = (e, id, front) => {
    const s = st.current;
    if (s.drag && e.isTrusted && !s.drag.real) { unhook.current(); s.drag = null; settle(); }
    if (!front || s.drag || e.button !== 0) return;
    const el = e.currentTarget;
    s.drag = { id, real: e.isTrusted, pid: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, t: performance.now() };
    el.style.transition = "none";
    const rub = (d) => 160 * Math.tanh(d / 160);
    const mine = (ev) => !!s.drag && ev.pointerId === s.drag.pid && ev.isTrusted === s.drag.real;
    const mv = (ev) => {
      if (!mine(ev) || !s.drag) return;
      const d = s.drag;
      d.dx = ev.clientX - d.x;
      d.dy = ev.clientY - d.y;
      const x = rub(d.dx), y = rub(d.dy);
      el.style.transform = `${slot(0)} translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(x * 0.05).toFixed(2)}deg)`;
    };
    const up = (ev) => {
      if (!mine(ev) || !s.drag) return;
      const d = s.drag;
      s.drag = null;
      unhook.current();
      const far = Math.hypot(d.dx, d.dy);
      const quick = far / Math.max(1, performance.now() - d.t) > 0.6;
      /* a press, or a drag far or quick enough: to the back */
      if (ev.type !== "pointercancel" && (far < 6 || far > 70 || (quick && far > 24))) { swap(); return; }
      /* not far enough: it springs back into the front slot */
      settle();
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    unhook.current = () => {
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      unhook.current = () => {};
    };
  };

  /* the timer: one swap every few seconds, unless a hand is on it */
  const tick = () => {
    window.clearInterval(timer);
    if (!auto) return;
    timer = window.setInterval(() => {
      if (!st.current.hover && !st.current.drag && !document.hidden) swap();
    }, Math.max(1.5, every) * 1000);
  };

  for (const c of cards) {
    const el = els.current[c.id] = document.createElement("div");
    el.className = "csw-card";
    el.innerHTML = `<img class="csw-photo" alt="" draggable="false"><div class="csw-tag" lang="tr"></div>`;
    el.firstChild.src = c.src;
    el.lastChild.textContent = c.title;
    el.addEventListener("pointerdown", (e) => grab(e, c.id, order[0] === c.id));
    root.firstChild.append(el);
  }
  root.addEventListener("pointerenter", () => { st.current.hover = true; });
  root.addEventListener("pointerleave", () => { st.current.hover = false; });
  place();
  tick();
};
})();
