/* Card art.
 *
 * Each card gets one bold, legible object - a ball, a road, a rating, a curve - rather
 * than a miniature chart. At 200px wide a chart is unreadable decoration; an object is
 * recognisable in peripheral vision and tells you what the project is about before you
 * read the title. The technical detail belongs in the panel you open, not on the lid.
 *
 * Everything is drawn on the same pixel grid as the rest of the site so the deck still
 * reads as one world, and every routine is deterministic in `seed` - a card redrawn on
 * resize is identical, which matters because these are rendered once and cached.
 */
import { C } from "./tokens.js?v=20261209122023";

const rng = n => () => (n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

/* A tiny grid painter shared by every renderer. */
function painter(c, cell) {
  return (gx, gy, col, a = 1) => {
    if (a <= 0) return;
    c.globalAlpha = a; c.fillStyle = col;
    c.fillRect(Math.round(gx) * cell, Math.round(gy) * cell, cell * .88, cell * .88);
  };
}
const disc = (put, cx, cy, r, col, a = 1) => {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++)
    if (x * x + y * y <= r * r) put(cx + x, cy + y, col, a);
};
const ring = (put, cx, cy, r, col, a = 1, w = 1) => {
  for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
    const d = Math.sqrt(x * x + y * y);
    if (d <= r + w * .5 && d >= r - w * .5) put(cx + x, cy + y, col, a);
  }
};

/* Each renderer takes `t`, a time in seconds. Motion is deliberately small - these are
   200px lids on a card, so anything energetic reads as noise. Only the focused card is
   ever re-rendered; the rest are drawn once and left alone. */
const ART = {
  /* Yves OS - a core with things in orbit around it. A system, not a chart. */
  orbit(put, cols, rows, rnd, t) {
    const cx = cols >> 1, cy = (rows >> 1) - 1;
    ring(put, cx, cy, Math.round(cols * .40), C.char, .55);
    ring(put, cx, cy, Math.round(cols * .27), C.pinkLo, .75);
    disc(put, cx, cy, Math.round(cols * .105), C.pink);
    disc(put, cx, cy, Math.round(cols * .155), C.pinkDim, .32);
    const sats = [[.40, -0.5, .30], [.40, 2.3, .30], [.27, 1.1, -.46], [.27, 3.9, -.46]];
    sats.forEach(([r, a0, spd], i) => {
      const R = cols * r, a = a0 + t * spd;
      disc(put, Math.round(cx + Math.cos(a) * R), Math.round(cy + Math.sin(a) * R * .72),
           i < 2 ? 2 : 1, i < 2 ? C.pink : C.pinkDim);
    });
    disc(put, cx, cy, Math.round(cols * .105) + 1, C.pink, .18 + .14 * Math.sin(t * 1.9));
  },

  /* Football market model - a ball mid-flight with the arc it came in on. */
  ball(put, cols, rows, rnd, t) {
    const bob = Math.sin(t * 1.6) * rows * .035;
    const cx = Math.round(cols * .56), cy = Math.round(rows * .44 + bob), r = Math.round(cols * .21);
    for (let i = 0; i < 34; i++) {          // the arc, fading behind the ball
      const u = i / 33;
      const x = cx - (1 - u) * cols * .62;
      const y = cy + Math.sin(u * Math.PI) * -rows * .17 + (1 - u) * rows * .30;
      put(x, y, u > .75 ? C.pink : C.pinkLo, .20 + u * .55);
    }
    disc(put, cx, cy, r, C.pinkDim, .95);
    ring(put, cx, cy, r, C.pink, 1, 1.6);
    // classic panel seams, so it reads as a football and not a dot
    disc(put, cx, cy, Math.round(r * .34), C.bg, 1);
    for (let k = 0; k < 5; k++) {
      const a = k * (Math.PI * 2 / 5) - .4;
      const px = cx + Math.cos(a) * r * .68, py = cy + Math.sin(a) * r * .68;
      disc(put, Math.round(px), Math.round(py), Math.max(1, Math.round(r * .17)), C.bg, .92);
    }
    for (let x = 0; x < cols; x++) put(x, rows - 3, C.char, .5);   // the ground
  },

  /* Road casualties - a road running to the horizon, one hazard lit up. */
  road(put, cols, rows, rnd, t) {
    const hx = cols / 2, hy = Math.round(rows * .30);
    for (let y = hy; y < rows; y++) {
      const u = (y - hy) / (rows - hy);
      const half = u * cols * .62;
      for (let x = Math.round(hx - half); x <= Math.round(hx + half); x++)
        put(x, y, C.char, .16 + u * .30);
      put(Math.round(hx - half), y, C.pinkLo, .5 + u * .4);        // verges
      put(Math.round(hx + half), y, C.pinkLo, .5 + u * .4);
      if (Math.floor(y - hy + t * 9) % 5 < 2 + u * 2) put(hx, y, C.pink, .35 + u * .6);
    }
    const wy = Math.round(hy + (rows - hy) * .52);
    disc(put, Math.round(hx + cols * .20), wy, 2, C.pink);          // the hazard
    disc(put, Math.round(hx + cols * .20), wy, 4, C.pink, .14 + .16 * Math.sin(t * 3.1));
  },

  /* Review intelligence - a row of rating stars, the last one wrong. */
  stars(put, cols, rows, rnd, t) {
    // A real five-pointed star: build the ten vertices, then rasterise by
    // point-in-polygon. The cheap "modulate the radius by cos(2.5 * theta)" trick
    // gives a flower, not a star - the lobes are round where a star has straight edges.
    const star = (cx, cy, r, col, a) => {
      const pts = [];
      for (let k = 0; k < 10; k++) {
        const ang = -Math.PI / 2 + k * Math.PI / 5;
        const rr = k % 2 ? r * .40 : r;
        pts.push([Math.cos(ang) * rr, Math.sin(ang) * rr]);
      }
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
        let inside = false;
        for (let i = 0, j = 9; i < 10; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j];
          if ((yi > y) !== (yj > y) &&
              x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) put(cx + x, cy + y, col, a);
      }
    };
    const r = Math.round(cols * .165), gap = Math.round(cols * .325);
    const x0 = Math.round(cols / 2 - gap), y0 = Math.round(rows * .33);
    for (let i = 0; i < 3; i++)
      star(x0 + i * gap, y0, r, i < 2 ? C.pink : C.pinkDim,
           i < 2 ? 1 : .34 + .22 * (0.5 + 0.5 * Math.sin(t * 2.4)));
    // a speech bubble underneath: the review text the stars do not capture
    const bx = Math.round(cols * .20), by = Math.round(rows * .60);
    const bw = Math.round(cols * .60), bh = Math.round(rows * .22);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const edge = y === 0 || y === bh - 1 || x === 0 || x === bw - 1;
      put(bx + x, by + y, edge ? C.pinkLo : C.char, edge ? .85 : .40);
    }
    for (let k = 0; k < 3; k++) put(bx + 3 + k, by + bh + 1, C.pinkLo, .85);  // the tail
    for (let ln = 0; ln < 3; ln++) {
      const w = Math.round(bw * (ln === 2 ? .42 : .74));
      for (let x = 3; x < w; x++) put(bx + x, by + 3 + ln * 3, C.pink, ln === 0 ? .85 : .45);
    }
  },

  /* Uplift - one envelope lifts off, the rest stay put. The whole idea in one picture. */
  envelope(put, cols, rows, rnd, t) {
    const env = (ex, ey, w, h, col, a) => {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const edge = y === 0 || y === h - 1 || x === 0 || x === w - 1;
        put(ex + x, ey + y, edge ? col : C.char, edge ? a : a * .4);
      }
      for (let x = 1; x < w - 1; x++) {                     // the flap
        const y = Math.round(Math.min(x, w - 1 - x) * (h - 2) / (w / 2));
        put(ex + x, ey + Math.min(y, h - 2), col, a * .85);
      }
    };
    const w = Math.round(cols * .30), h = Math.round(rows * .15);
    env(Math.round(cols * .10), Math.round(rows * .66), w, h, C.pinkLo, .55);
    env(Math.round(cols * .58), Math.round(rows * .70), w, h, C.pinkLo, .55);
    const lift = Math.round(Math.sin(t * 1.5) * rows * .03);
    const ey = Math.round(rows * .30) + lift;
    env(Math.round(cols * .34), ey, w, h, C.pink, 1);       // the one that worked
    for (let i = 0; i < 9; i++) {                           // its exhaust
      const s = Math.max(0, 3 - Math.floor(i / 2));
      const a = (.5 - i * .05) * (.65 + .35 * Math.sin(t * 7 - i * .9));
      for (let x = -s; x <= s; x++)
        put(Math.round(cols * .34) + (w >> 1) + x, ey + h + 1 + i, C.pink, a);
    }
  },

  /* Double descent - the curve itself. Down, a spike, then down past where it started. */
  curve(put, cols, rows, rnd, t) {
    // risk(u): high when underfit, a classical dip, the spike at the interpolation
    // threshold, then the second descent finishing below the classical best.
    const risk = u =>
      0.78 * Math.exp(-u / 0.085)                            // underfitting, decaying
      + 0.34                                                 // floor
      + 0.86 * Math.exp(-Math.pow((u - 0.46) / 0.045, 2))    // the spike
      - 0.30 * (1 - Math.exp(-Math.pow((u - 0.46) / 0.30, 2) * 0 - (u > 0.46 ? (u - 0.46) / 0.22 : 0)));
    const W = cols - 5;
    const ys = [];
    for (let i = 0; i < W; i++) {
      const v = Math.min(.97, Math.max(.05, risk(i / (W - 1))));
      ys.push(Math.round((1 - v) * (rows - 9)) + 4);
    }
    const ux = Math.round(.46 * (W - 1));                     // the threshold marker
    for (let y = 3; y < rows - 3; y += 3) put(2 + ux, y, C.char, .5);
    for (let x = 2; x < cols - 2; x++) put(x, rows - 3, C.char, .45);
    const head = Math.floor(((t * .34) % 1) * W);
    for (let i = 0; i < W; i++) {
      const hot = Math.abs(i - ux) < W * .05 || Math.abs(i - head) < 2;
      // join consecutive samples, or a steep section comes out as disconnected dots
      const y0 = ys[i], y1 = ys[Math.min(W - 1, i + 1)];
      const a = Math.min(y0, y1), b = Math.max(y0, y1);
      for (let y = a; y <= b; y++)
        put(2 + i, y, hot ? C.pink : C.pinkDim, y === y0 ? 1 : .8);
      put(2 + i, b + 1, hot ? C.pinkDim : C.pinkLo, .55);
      if (hot) put(2 + i, a - 1, C.pink, .4);
    }
  },

  /* Churn - a door, and the people going through it. */
  door(put, cols, rows, rnd, t) {
    const dw = Math.round(cols * .34), dh = Math.round(rows * .50);
    const dx = Math.round(cols * .14), dy = Math.round(rows * .28);
    for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
      const edge = y === 0 || x === 0 || x === dw - 1;
      put(dx + x, dy + y, edge ? C.pink : C.char, edge ? 1 : .35);
    }
    disc(put, dx + dw - 3, dy + Math.round(dh * .55), 1, C.pink);
    for (let k = 0; k < 3; k++) {                            // figures walking out
      const fx = Math.round(cols * .60) + k * Math.round(cols * .13);
      const fy = Math.round(rows * .42) + k * 2;
      const col = k === 0 ? C.pink : k === 1 ? C.pinkDim : C.pinkLo;
      disc(put, fx, fy, 2, col, 1 - k * .22);
      for (let y = 1; y <= 6; y++) put(fx, fy + 2 + y, col, (1 - k * .22) * .8);
      put(fx - 1, fy + 10, col, .6); put(fx + 1, fy + 10, col, .6);
    }
  },

  /* CLV - value stacking up over time. */
  coin(put, cols, rows, rnd, t) {
    const n = 5, cw = Math.round(cols * .17);
    for (let i = 0; i < n; i++) {
      const stack = 1 + i;
      const cx = Math.round(cols * .16) + i * Math.round(cols * .17);
      for (let k = 0; k < stack; k++) {
        const cy = rows - 5 - k * 3;
        for (let x = -(cw >> 1); x <= (cw >> 1); x++) {
          put(cx + x, cy, i >= n - 2 ? C.pink : C.pinkDim, i >= n - 2 ? 1 : .8);
          put(cx + x, cy + 1, C.pinkLo, .55);
        }
      }
    }
    disc(put, Math.round(cols * .16) + 4 * Math.round(cols * .17), rows - 5 - 4 * 3,
         2, C.pink, .22 + .2 * Math.sin(t * 2.6));
    for (let i = 0; i < 16; i++) {                            // the trend above
      const u = i / 15;
      put(Math.round(cols * .14 + u * cols * .74),
          Math.round(rows * .34 - Math.pow(u, 1.6) * rows * .20), C.pink, .3 + u * .6);
    }
  },

  /* RAG - documents on the left, a retrieval core, an answer coming out. A second
     node-and-edge picture would have collided with the orbit card; this says "retrieval
     over your own documents", which is the part of RAG anyone actually cares about. */
  docs(put, cols, rows, rnd, t) {
    const dw = Math.round(cols * .26), dh = Math.round(rows * .20);
    for (let k = 2; k >= 0; k--) {
      const dx = 3 + k * 2, dy = Math.round(rows * .22) + k * Math.round(rows * .17);
      const col = k === 0 ? C.pink : k === 1 ? C.pinkDim : C.pinkLo;
      for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
        const edge = y === 0 || y === dh - 1 || x === 0 || x === dw - 1;
        put(dx + x, dy + y, edge ? col : C.char, edge ? 1 - k * .18 : .35);
      }
      for (let ln = 0; ln < 2; ln++)
        for (let x = 2; x < dw - 2 - ln * 3; x++) put(dx + x, dy + 3 + ln * 3, col, .7 - k * .15);
    }
    const cx = Math.round(cols * .70), cy = rows >> 1;
    for (let x = Math.round(cols * .36); x < cx - 4; x++) put(x, cy, C.pinkLo, .75);  // retrieve
    put(cx - 6, cy - 1, C.pinkLo, .75); put(cx - 6, cy + 1, C.pinkLo, .75);
    const R = Math.round(cols * .13);                                   // the core
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++)
      if (Math.abs(x) + Math.abs(y) <= R) put(cx + x, cy + y, Math.abs(x) + Math.abs(y) > R - 2 ? C.pink : C.pinkDim, 1);
    const glow = .12 + .22 * (0.5 + 0.5 * Math.sin(t * 2.2));
    for (let y = -R - 2; y <= R + 2; y++) for (let x = -R - 2; x <= R + 2; x++)
      if (Math.abs(x) + Math.abs(y) <= R + 2 && Math.abs(x) + Math.abs(y) > R)
        put(cx + x, cy + y, C.pink, glow);
    for (let ln = 0; ln < 2; ln++)                                      // the answer
      for (let x = 0; x < Math.round(cols * .16) - ln * 3; x++)
        put(cx + R + 3 + x, cy - 1 + ln * 3, C.pink, .85 - ln * .25);
  },

  /* Recommender - a grid of items with a few picked out for you. */
  grid(put, cols, rows, rnd, t) {
    const gx = 4, gy = Math.round(rows * .18), cw = 4, n = Math.floor((cols - 8) / cw);
    const m = Math.floor((rows * .66) / cw);
    const hot = new Set([n + 2, n * 2 + 5, n * 3 + 1, n + 6]);
    for (let r = 0; r < m; r++) for (let cc = 0; cc < n; cc++) {
      const k = r * n + cc, on = hot.has(k);
      for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++)
        put(gx + cc * cw + x, gy + r * cw + y, on ? C.pink : C.char, on ? 1 : .34);
      if (on) disc(put, gx + cc * cw + 1, gy + r * cw + 1, 3, C.pink,
                   .07 + .13 * (0.5 + 0.5 * Math.sin(t * 2.1 + k)));
    }
  },
};

export const ART_KINDS = Object.keys(ART);

export function drawCardArt(cv, kind, seed, t = 0) {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const w = cv.clientWidth || 200, h = cv.clientHeight || 230;
  if (!w || !h) return false;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  const c = cv.getContext("2d");
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = C.bg; c.fillRect(0, 0, w, h);

  const cell = 5, cols = Math.ceil(w / cell), rows = Math.ceil(h / cell);
  const rnd = rng(seed * 977 + 7);
  const put = painter(c, cell);

  // the shared pixel field, so every card belongs to the same page
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++)
    if (rnd() > .94) put(x, y, C.char, .45);

  (ART[kind] || ART.orbit)(put, cols, rows, rnd, t);
  c.globalAlpha = 1;
  return true;
}
