(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var root = document.documentElement;
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  var loader = $(".loader");
  function openShutter() {
    if (!loader) return;
    root.classList.add("shutter-open");
    root.classList.add("hero-go");
    setTimeout(function () { loader.remove(); root.classList.remove("has-loader"); }, 1100);
  }
  if (loader && root.classList.contains("has-loader")) {
    var opened = false;
    var go = function () { if (opened) return; opened = true; setTimeout(openShutter, 450); };
    if (document.readyState === "complete") go(); else addEventListener("load", go);
    setTimeout(go, 2500);
  } else {
    root.classList.add("hero-go");
    if (loader) loader.remove();
  }

  var tc = $("[data-timecode]");
  if (tc) {
    var t0 = Date.now();
    var pad = function (n) { return (n < 10 ? "0" : "") + n; };
    setInterval(function () {
      var s = Math.floor((Date.now() - t0) / 1000);
      tc.textContent = pad(Math.floor(s / 3600)) + ":" + pad(Math.floor(s / 60) % 60) + ":" + pad(s % 60);
    }, 500);
  }

  var bar = $("[data-progress]"), header = $("[data-header]"), lens = $("[data-lens]");
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      var h = root.scrollHeight - innerHeight;
      if (bar) bar.style.transform = "scaleX(" + (h > 0 ? Math.min(1, scrollY / h) : 0) + ")";
      if (header) header.classList.toggle("scrolled", scrollY > 24);
      if (lens && !reduce && scrollY < innerHeight * 1.2) lens.style.setProperty("--py", (scrollY * 0.16).toFixed(1) + "px");
      ticking = false;
    });
  }
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  if (reduce || !("IntersectionObserver" in window)) return;
  root.classList.add("fx");

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    });
  }, { threshold: 0.14, rootMargin: "0px 0px -6% 0px" });
  function watch(el, delay) {
    if (el.dataset.fx) return;
    el.dataset.fx = "1";
    el.classList.add("reveal");
    el.style.setProperty("--d", (delay || 0) + "ms");
    io.observe(el);
  }
  function scan() {
    document.querySelectorAll(".cat-head, .cat-empty, .info h2, .info-item, .footer-grid > *, .hero-stats, .order-head, .order-card, .gallery h2, .shot, .about-grid > *").forEach(function (el, i) { watch(el, (i % 3) * 90); });
    document.querySelectorAll(".cat .card").forEach(function (el, i) { watch(el, (i % 4) * 90); });
  }
  scan();
  new MutationObserver(scan).observe($("main"), { childList: true, subtree: true });

  if (matchMedia("(hover: hover)").matches) {
    document.addEventListener("pointermove", function (e) {
      var card = e.target.closest && e.target.closest(".card");
      document.querySelectorAll(".card.tilt").forEach(function (c) { if (c !== card) { c.classList.remove("tilt"); c.style.removeProperty("--rx"); c.style.removeProperty("--ry"); } });
      if (!card) return;
      var r = card.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      card.classList.add("tilt");
      card.style.setProperty("--ry", (x * 7).toFixed(2) + "deg");
      card.style.setProperty("--rx", (-y * 7).toFixed(2) + "deg");
    });
    var hero = $(".hero");
    if (hero && lens) hero.addEventListener("pointermove", function (e) {
      var r = hero.getBoundingClientRect();
      lens.style.setProperty("--mx", (((e.clientX - r.left) / r.width - 0.5) * 24).toFixed(1) + "px");
      lens.style.setProperty("--my", (((e.clientY - r.top) / r.height - 0.5) * 18).toFixed(1) + "px");
    });
  }

  document.addEventListener("cart:add", function (ev) {
    var btn = ev.detail && ev.detail.source, cart = $(".cart-button");
    if (!btn || !cart || !btn.animate) return;
    var a = btn.getBoundingClientRect(), b = cart.getBoundingClientRect();
    var flash = document.createElement("span");
    flash.className = "flash";
    flash.style.left = a.left + a.width / 2 + "px";
    flash.style.top = a.top + a.height / 2 + "px";
    document.body.appendChild(flash);
    setTimeout(function () { flash.remove(); }, 600);
    var dot = document.createElement("span");
    dot.className = "fly-dot";
    dot.style.left = a.left + a.width / 2 - 10 + "px";
    dot.style.top = a.top + a.height / 2 - 10 + "px";
    document.body.appendChild(dot);
    var dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    dot.animate([
      { transform: "translate(0,0) scale(1)", opacity: 1 },
      { transform: "translate(" + dx * 0.5 + "px," + (dy * 0.5 - 80) + "px) scale(1.2)", opacity: 1, offset: 0.5 },
      { transform: "translate(" + dx + "px," + dy + "px) scale(.3)", opacity: 0.2 }
    ], { duration: 800, easing: "cubic-bezier(.5,0,.3,1)" }).onfinish = function () { dot.remove(); };
  });
})();
