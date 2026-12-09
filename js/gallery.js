/* Featured Work deck.
 *
 * A fanned card deck: the focused card sits forward, its neighbours angle away behind it.
 * Cards are DOM buttons so links, focus and screen readers all behave; only the transform
 * changes on navigation, so moving through the deck costs one style recalc per card.
 *
 * Card art is drawn procedurally (see card-art.js) rather than using screenshots we do
 * not have. Opening a card clones the matching panel the page already builds, so every
 * figure in the detail view is the real one and cannot drift from the page.
 */
import { C, tick, clamp, reduced, coarse } from "./tokens.js?v=20261209122023";
import { drawCardArt } from "./card-art.js?v=20261209122023";

/* panel = index into the existing #panels list; null means the card carries its own copy */
export const DECK = [
  { panel: null, tag: "Product", name: "Yves OS", line: "A whole product, start to finish — <b>and the LLM bits are actually evaluated.</b>", art: "orbit", flag: "live",
    href: "https://yvesos.com", cta: "Visit yvesos.com ↗",
    blurb: "A productivity and intelligence system I designed and built end to end — the "
         + "project where the data science has to survive contact with real users.",
    body: [
      "Yves OS turns scattered personal and work signals into something that can be acted on: "
      + "behavioural analytics workflows that track how work actually gets done, LLM-generated "
      + "recommendations and summaries, and engagement metrics surfaced through dashboards.",
      "The part I care about most is evaluation. Generated output is scored against defined "
      + "quality criteria rather than shipped on the assumption that it reads well, because "
      + "'the summary looked fine' is not a measurement — and an LLM feature with no evaluation "
      + "harness is a liability pointed at your users.",
      "It is also the clearest answer to what I am like to work with across a whole product: "
      + "scoping, modelling, interface, and the judgement calls about what not to automate."
    ],
    stack: ["Python", "LLM evaluation", "Behavioural analytics", "Dashboards", "Product design"] },

  { panel: 0, tag: "Market Modelling", name: "Football Market Model", line: "I tried to beat the bookies' closing line. <b>I lost</b> — and measuring by how much is the point.", art: "ball" },
  { panel: 1, tag: "Causal Inference", name: "Uplift Targeting", line: "The clever causal model lost to the <b>boring</b> one. Here's why that happened.", art: "envelope" },
  { panel: 2, tag: "NLP at scale", name: "Review Intelligence", line: "648,000 reviews, 17,000 a second — and the complaints a star rating hides.", art: "stars" },
  { panel: 3, tag: "Public Sector", name: "Road Casualty Targeting", line: "Same accuracy as guessing. <b>Completely different</b> value once you rank by risk.", art: "road" },
  { panel: 4, tag: "ML Research", name: "Double Descent", line: "More parameters made it worse, then <b>better than ever</b>. Textbook says that's impossible.", art: "curve" },
  { panel: 5, tag: "Predictive", name: "Customer Lifetime Value", line: "Who's worth the marketing budget, ranked — on 1.07 million transactions.", art: "coin" },
  { panel: 6, tag: "Classification", name: "Customer Churn + Dashboard", line: "Who's about to leave, and <b>why</b> — with a dashboard you can click.", art: "door" },
  { panel: 7, tag: "Generative AI", name: "Enterprise RAG Assistant", line: "The retrieval layer that stops an LLM making things up.", art: "docs" },
  { panel: 8, tag: "Recommender", name: "E-Commerce Recommender", line: "Recommendations, checked honestly against <b>just showing the bestsellers</b>.", art: "grid" },
];

/* ---- swipe feedback ------------------------------------------------------------- *
 * A short synthesised tick rather than an audio file: no asset to load, no autoplay
 * policy to fight, and it is built lazily on the first real interaction because an
 * AudioContext created before a user gesture starts suspended.
 */
let actx = null;
function tickSound() {
  if (reduced()) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === "suspended") actx.resume();
    const t = actx.currentTime;
    const o = actx.createOscillator(), g = actx.createGain(), f = actx.createBiquadFilter();
    o.type = "triangle";
    o.frequency.setValueAtTime(660, t);
    o.frequency.exponentialRampToValueAtTime(240, t + 0.085);
    f.type = "bandpass"; f.frequency.value = 900; f.Q.value = 0.8;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.055, t + 0.008);   // quiet: it is punctuation
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    o.connect(f); f.connect(g); g.connect(actx.destination);
    o.start(t); o.stop(t + 0.14);
  } catch { /* no audio available - the deck still works */ }
}
function haptic(ms = 8) {
  if (!reduced() && navigator.vibrate) { try { navigator.vibrate(ms); } catch {} }
}

export class Gallery {
  constructor({ deck, prev, next, hint, panelsHost, overlay }) {
    this.deck = deck; this.hint = hint; this.panelsHost = panelsHost; this.overlay = overlay;
    this.i = 0;                                   // open on Yves OS
    this.cards = DECK.map((p, idx) => this._card(p, idx));
    this.cards.forEach(c => deck.appendChild(c));
    prev?.addEventListener("click", () => this.go(this.i - 1));
    next?.addEventListener("click", () => this.go(this.i + 1));

    let wheelLock = 0;
    deck.addEventListener("wheel", e => {
      const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : (e.shiftKey ? e.deltaY : 0);
      if (!dx) return;
      e.preventDefault();
      const now = performance.now();
      if (now < wheelLock) return;
      wheelLock = now + 260;
      this.go(this.i + (dx > 0 ? 1 : -1));
    }, { passive: false });
    deck.addEventListener("keydown", e => {
      if (e.key === "ArrowLeft") { e.preventDefault(); this.go(this.i - 1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); this.go(this.i + 1); }
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this.open(this.i); }
    });
    this._swipe(deck);
    this._holo(deck);
    this._animate();
    addEventListener("resize", () => this.layout(), { passive: true });
    this.layout();
  }

  _card(p, idx) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "card"; b.dataset.i = idx;
    b.setAttribute("role", "option");
    b.setAttribute("aria-label", `${p.name}. ${p.tag}. Open project details.`);
    b.innerHTML = `<span class="holo" aria-hidden="true"></span>
      <span class="ctag">${String(idx + 1).padStart(2, "0")} ${p.tag}</span>
      ${p.flag ? `<span class="cflag">${p.flag}</span>` : ""}
      <canvas class="cviz" aria-hidden="true"></canvas>
      <span class="cfoot"><span class="cname">${p.name}</span><span class="cmark">KN</span></span>`;
    b.addEventListener("click", () => (idx === this.i ? this.open(idx) : this.go(idx)));
    return b;
  }

  /* The sheen follows the pointer across the deck, so the foil reads as a surface
     catching the light rather than as an animation playing on a loop. */
  _holo(el) {
    if (coarse()) return;
    el.addEventListener("pointermove", e => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--hx", ((e.clientX - r.left) / r.width * 100).toFixed(1) + "%");
      el.style.setProperty("--hy", ((e.clientY - r.top) / r.height * 100).toFixed(1) + "%");
    }, { passive: true });
  }

  _swipe(el) {
    let x0 = null;
    el.addEventListener("pointerdown", e => { x0 = e.clientX; }, { passive: true });
    el.addEventListener("pointerup", e => {
      if (x0 === null) return;
      const dx = e.clientX - x0; x0 = null;
      if (Math.abs(dx) > 42) this.go(this.i + (dx < 0 ? 1 : -1));
    }, { passive: true });
  }

  /* the deck is a wheel: past the last card you continue onto the first */
  go(n) {
    const len = DECK.length;
    const next = ((n % len) + len) % len;
    if (next !== this.i) { tickSound(); haptic(8); }
    this.i = next;
    this.layout();
  }

  layout() {
    const narrow = innerWidth < 860;
    const step = narrow ? 92 : 148;
    const len = DECK.length, half = len / 2;
    this.cards.forEach((c, idx) => {
      // shortest signed distance around the wheel, so cards wrap to the near side
      const d = ((idx - this.i + half + len) % len) - half;
      const ad = Math.abs(d);
      const vis = ad <= (narrow ? 2 : 3);
      c.style.display = vis ? "flex" : "none";
      if (!vis) return;
      const x = d * step * (1 - Math.min(ad, 4) * .06);
      const y = ad * (narrow ? 12 : 16);
      const rot = d * (narrow ? 4 : 5.5);
      const sc = ad === 0 ? 1.18 : 1 - ad * .07;
      c.style.transform =
        `translate(-50%,-50%) translate3d(${x}px,${y}px,0) rotate(${rot}deg) scale(${sc})`;
      c.style.zIndex = String(40 - ad);
      c.style.opacity = ad === 0 ? "1" : String(Math.max(.58, 1 - ad * .13));
      // a card that just lost focus is frozen mid-motion, so redraw its rest pose
      if (c.classList.contains("is-active") && ad !== 0) {
        const cv = c.querySelector(".cviz");
        if (cv && cv.clientWidth) drawCardArt(cv, DECK[idx].art, idx + 1, 0);
      }
      c.classList.toggle("is-active", ad === 0);
      c.setAttribute("aria-selected", ad === 0 ? "true" : "false");
      c.tabIndex = ad === 0 ? 0 : -1;
      this._paint(c, idx);
    });
    if (this.hint) {
      const p = DECK[this.i];
      this.hint.textContent =
        `${String(this.i + 1).padStart(2, "0")} / ${String(DECK.length).padStart(2, "0")}`
        + `  ·  ${p.name}  ·  open for detail`;
    }
    this.onChange?.(this.i);
  }

  /* Draw once a card has a real size. The previous version latched `drawn` even when the
     canvas measured 0x0 - a card laid out while hidden kept a blank canvas for good,
     which is why some cards showed nothing at all. */
  _paint(c, idx) {
    if (c.dataset.drawn) return;
    const cv = c.querySelector(".cviz");
    if (!cv || !cv.clientWidth || !cv.clientHeight) return;   // retry on the next layout
    if (drawCardArt(cv, DECK[idx].art, idx + 1, 0)) c.dataset.drawn = "1";
  }

  /* The focused card's art is alive - satellites orbit, the road runs, the envelope
     climbs. Only ever one canvas at a time, capped at 24fps: the motion is slow enough
     that more frames buy nothing, and the deck already shares one ticker that stops
     dead when the tab is hidden. Reduced-motion users get the still frame. */
  _animate() {
    if (reduced()) return;
    let last = 0;
    tick((dt, now) => {
      if (now - last < 42) return;                 // ~24fps is plenty for this motion
      last = now;
      const card = this.cards[this.i];
      if (!card || card.style.display === "none") return;
      const r = this.deck.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;   // off screen: do not burn frames
      const cv = card.querySelector(".cviz");
      if (cv && cv.clientWidth) drawCardArt(cv, DECK[this.i].art, this.i + 1, now / 1000);
    });
  }

  /* detail: the card stays on screen beside its write-up, so you never lose your place */
  open(idx) {
    const p = DECK[idx];
    const body = this.overlay.querySelector(".pdet-body");
    const aside = this.overlay.querySelector(".pdet-aside");
    body.textContent = "";
    // Open first: a display:none overlay has no layout, so canvases measure 0x0 and
    // transitions have no start value to run from. Everything below depends on this.
    this.overlay.classList.add("open");
    if (aside) {
      aside.innerHTML = `<div class="pdet-cardart">
          <span class="holo" aria-hidden="true"></span>
          <span class="ctag">${String(idx + 1).padStart(2, "0")} ${p.tag}</span>
          <canvas aria-hidden="true"></canvas>
          <span class="cfoot"><span class="cname">${p.name}</span><span class="cmark">KN</span></span>
        </div>`;
      void aside.offsetWidth;                       // force layout, then measure for real
      drawCardArt(aside.querySelector("canvas"), p.art, idx + 1);
    }

    if (p.panel !== null && this.panelsHost) {
      const src = this.panelsHost.querySelector(`.panel[data-i="${p.panel}"]`);
      if (src) {
        const clone = src.cloneNode(true);
        clone.classList.remove("reveal");
        body.appendChild(clone);
        // Originals animate on scroll; a clone never gets that, so fire it here - using
        // the page's own animator rather than a second copy, which previously knew about
        // bars and paths only and left every heatmap, cluster field and network a flat
        // block of colour. The clone also inherits the "already animated" flags, so they
        // have to be cleared or the animator skips the very thing we cloned it for.
        clone.querySelectorAll("[data-done], [data-heatgrid], [data-clusters], [data-net]")
          .forEach(el => delete el.dataset.done);
        // Paint synchronously after a forced reflow rather than inside rAF. A throttled
        // or stalled rAF - a background tab, low-power mode, an embedded webview - would
        // otherwise leave the charts blank, and a chart that never draws is a worse
        // failure than one that does not animate. The reflow is what makes the CSS
        // transitions run from their start values; the stagger is plain setTimeout.
        void clone.offsetWidth;
        window.__animateViz?.(clone);
        // .series and .vbars are handled by __animateViz above - deliberately not
        // duplicated here, because the last copy of this logic drifted out of sync.
      }
    }
    if (!body.childNodes.length) {
      body.innerHTML = `<div class="kick">${p.tag} · 2026</div>
        <h3 class="disp">${p.name}</h3>
        <p>${p.blurb || ""}</p>
        ${(p.body || []).map(t => `<p>${t}</p>`).join("")}
        ${p.stack ? `<div class="pstack">${p.stack.map(t => `<span>${t}</span>`).join("")}</div>` : ""}
        ${p.href ? `<a class="go" data-mag href="${p.href}" target="_blank" rel="noopener">${p.cta || "Open ↗"}</a>` : ""}`;
    }
    document.body.style.overflow = "hidden";
    this.overlay.querySelector(".pdet-close")?.focus();
    this.onOpen?.(idx, p);
  }

  close() {
    this.overlay.classList.remove("open");
    document.body.style.overflow = "";
    this.cards[this.i]?.focus();
    this.onClose?.();
  }
}
