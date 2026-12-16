/* ImageCompare, from Bencho (bencho.dev). MIT licensed: bencho.dev/licence.
   Ported from React to plain JavaScript for this site. */
(() => {
/* ══ Image compare ════════════════════════════════════════
   One picture, two states of it, and a line to drag across.
   Left of the line is the raw shot, right of it the edit. Drag
   slowly and it stays where you leave it; flick it and it
   glides to the edge you threw it at.

   ── TWO PICTURES, ONE FRAME ─────────────────────────────
   The x-ray and the colour photograph are the same scene at the
   same size, so the two halves line up exactly and the line
   reads as seeing through the picture.

   ── THE LINE IS JELLY ───────────────────────────────────
   The knob is exactly where the finger is; the two ends of the
   line are not. They follow it on an under-damped spring, so a
   hard swing leaves them behind and the line bows into a curve,
   then wobbles straight when you stop. The before layer is cut
   along the SAME curve — clip-path: path(), in the block's own
   pixels — so the picture's edge bends with the line rather than
   the line bending over a straight cut.

   ── THE LAYERS DRIFT ────────────────────────────────────
   The back layer moves a few pixels against the line as it
   goes, so the wipe reads as two sheets with depth between them
   rather than a mask sliding over a flat picture. */

const W = 270;
const H = 360;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
window.ImageCompare = function (root, {
  /* show the Before and After tags */
  labels = true,
  corner = 20,
  /* two pictures of one scene, the same size and framing */
  before,
  after,
  w = W,
  h = H,
  tags = ["Before", "After"],
} = {}) {
  const r = clamp(corner, 0, 28);
  root.classList.add("cmp");
  root.style.cssText = `width:${w}px;height:${h}px;border-radius:${r}px`;
  for (const [k, v] of Object.entries({ role: "slider", tabindex: 0, "aria-label": "Image compare", "aria-valuemin": 0, "aria-valuemax": 100 })) root.setAttribute(k, v);
  /* the edit underneath, the raw shot on top, cut off at the line */
  root.innerHTML = `
    <img class="cmp-img cmp-after" alt="" draggable="false">
    <div class="cmp-before"><img class="cmp-img" alt="" draggable="false"></div>
    ${labels ? `<span class="cmp-tag"></span><span class="cmp-tag cmp-right"></span>` : ""}
    <svg class="cmp-line" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path/></svg>
    <span class="cmp-grip"><span class="cmp-knob"><svg width="16" height="10" viewBox="0 0 16 10" aria-hidden="true"><path d="M5 1 1 5l4 4M11 1l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span></span>`;
  const $ = (q) => root.querySelector(q);
  const layer = $(".cmp-before"), line = $(".cmp-line path"), grip = $(".cmp-grip"), tag = [...root.querySelectorAll(".cmp-tag")];
  $(".cmp-after").src = after;
  layer.firstChild.src = before;
  tag.forEach((t, i) => { t.textContent = tags[i]; });
  let p = 0.5, bend = 0;
  const cur = { current: 0.5 };
  const target = { current: null };
  /* the ends of the line, and how fast they are moving */
  const ends = { current: { x: 0.5, v: 0 } };
  const raf = { current: 0 };
  const drag = { current: null };
  const setHeld = (on) => root.toggleAttribute("data-held", on);

  /* one loop for both motions: the glide toward a target, and
     the ends catching up with the middle. It stops itself once
     everything is still. */
  const loop = () => {
    if (raf.current) return;
    let prev = performance.now();
    const step = (t) => {
      const dt = Math.min(0.033, (t - prev) / 1000);
      prev = t;
      if (target.current !== null) {
        cur.current += (target.current - cur.current) * (1 - Math.pow(0.0004, dt));
        if (Math.abs(target.current - cur.current) < 0.0005) { cur.current = target.current; target.current = null; }
      }
      /* the jelly: a spring from the ends to the middle, damped
         firmly enough that it flexes and settles without a wobble */
      const e = ends.current;
      e.v += ((cur.current - e.x) * 620 - e.v * 44) * dt;
      e.x += e.v * dt;
      p = cur.current;
      bend = clamp((cur.current - e.x) * w * 0.5, -9, 9);
      draw();
      const still = target.current === null && Math.abs(cur.current - e.x) < 0.0006 && Math.abs(e.v) < 0.002;
      if (still) { e.x = cur.current; e.v = 0; bend = 0; draw(); raf.current = 0; return; }
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  };
  const glide = (to) => { target.current = to; loop(); };
  /* under the finger: the knob is drawn this frame, not the next —
     only the ends are left to the loop */
  const place = (v) => { target.current = null; cur.current = v; p = v; draw(); loop(); };

  const at = (cx) => {
    const r = root.getBoundingClientRect();
    return clamp((cx - r.left) / r.width, 0, 1);
  };

  const draw = () => {
    /* the line as a curve: ends at x - bend, and a control point at
       x + bend so the curve passes exactly through the knob */
    const x = p * w;
    const top = x - bend;
    const curve = `M ${top.toFixed(2)} 0 Q ${(x + bend).toFixed(2)} ${h / 2} ${top.toFixed(2)} ${h}`;
    const cut = `path("M 0 0 L ${top.toFixed(2)} 0 Q ${(x + bend).toFixed(2)} ${h / 2} ${top.toFixed(2)} ${h} L 0 ${h} Z")`;
    line.setAttribute("d", curve);
    layer.style.clipPath = cut;
    grip.style.left = `${x}px`;
    root.setAttribute("aria-valuenow", Math.round(p * 100));
    /* on or off, not a fade (2026-11-20): each label goes the moment
       the line reaches it, and comes back once the line has passed */
    tag[0]?.toggleAttribute("data-off", p < 0.3);
    tag[1]?.toggleAttribute("data-off", p > 0.7);
  };

  root.addEventListener("pointerdown", (e) => {
    try { root.setPointerCapture(e.pointerId); } catch { /* a scripted pointer */ }
    const v = at(e.clientX);
    drag.current = { v: 0, t: performance.now(), last: v };
    setHeld(true);
    glide(v);
  });
  root.addEventListener("pointermove", (e) => {
    const d = drag.current;
    if (!d) return;
    const v = at(e.clientX);
    const now = performance.now();
    d.v = (v - d.last) / Math.max(1, now - d.t);
    d.t = now;
    d.last = v;
    place(v);
  });
  root.addEventListener("pointerup", (e) => {
    const d = drag.current;
    drag.current = null;
    setHeld(false);
    try { root.releasePointerCapture(e.pointerId); } catch { /* never captured */ }
    /* a flick carries it to the edge it was thrown at */
    if (d && Math.abs(d.v) > 0.0025) glide(d.v > 0 ? 1 : 0);
  });
  root.addEventListener("pointercancel", () => { drag.current = null; setHeld(false); });
  root.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    /* the arrows also turn this site's pages: keep them here */
    e.preventDefault(); e.stopPropagation();
    glide(clamp((target.current ?? cur.current) + (e.key === "ArrowLeft" ? -0.1 : 0.1), 0, 1));
  });
  draw();
};
})();
