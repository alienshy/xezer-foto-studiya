(function () {
  "use strict";

  let STORE = window.STORE || {};
  let PRODUCTS = [];
  let CATEGORIES = [];
  let GALLERY = [];
  const CART_KEY = "xezer-cart";
  const state = { query: "" };
  const opened = new Set();
  const FOLD_OVER = 10;
  const moreLabel = (open, n) => (open ? "Yığ" : `Hamısını göstər (${n})`);

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const escapeHtml = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const money = (n) => `${Number(n).toLocaleString("az-AZ", { maximumFractionDigits: 2 })} ${STORE.currency || "₼"}`;
  const byId = (id) => PRODUCTS.find((p) => p.id === id);
  const catById = (id) => CATEGORIES.find((c) => c.id === id);
  const norm = (s) => String(s || "").toLocaleLowerCase("az");

  const ICONS = {
    frame: '<rect x="6" y="8" width="36" height="32" rx="3"/><rect x="12" y="14" width="24" height="20" rx="1.5"/><path d="M14 31l7-8 5 6 4-4 4 6"/><circle cx="29" cy="19.5" r="2"/>',
    card: '<path d="M14 5h16l8 8v28a3 3 0 0 1-3 3H14a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z"/><path d="M18 11v7M23 11v7M28 11v7"/><rect x="17" y="28" width="14" height="9" rx="1.5"/>',
    disc: '<circle cx="24" cy="24" r="18"/><circle cx="24" cy="24" r="6"/><circle cx="24" cy="24" r="1.6" fill="currentColor"/><path d="M10 20a15 15 0 0 1 9-9"/>',
    ink: '<path d="M24 5c7 9 12 14 12 21a12 12 0 0 1-24 0c0-7 5-12 12-21Z"/><path d="M17 28a7 7 0 0 0 7 7"/>',
    album: '<rect x="8" y="8" width="32" height="34" rx="3"/><path d="M14 8v34"/><rect x="20" y="15" width="14" height="11" rx="1.5"/><path d="M20 33h14M20 37h9"/>',
    box: '<path d="M6 16 24 7l18 9v18L24 43 6 34Z"/><path d="M6 16l18 9 18-9M24 25v18"/>',
    paper: '<path d="M12 5h18l8 8v30H12Z"/><path d="M30 5v8h8"/><path d="M18 24h14M18 30h14M18 36h8"/>',
    tools: '<path d="M10 38 28 20"/><path d="M26 10a8 8 0 0 0 10 10l6 6-6 6-6-6a8 8 0 0 1-4-16Z"/><circle cx="12" cy="36" r="2.5"/>',
    camera: '<path d="M8 15h8l3-5h10l3 5h8a3 3 0 0 1 3 3v19a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V18a3 3 0 0 1 3-3Z"/><circle cx="24" cy="27" r="8"/><circle cx="24" cy="27" r="3"/>'
  };
  function iconKey(cat) {
    const t = norm((cat && (cat.id + " " + cat.name)) || "");
    if (/çərçiv|cerc/.test(t)) return "frame";
    if (/flash|kart|yaddaş/.test(t)) return "card";
    if (/qutu/.test(t)) return "box";
    if (/disk/.test(t)) return "disc";
    if (/printer|rəng|reng|mürəkkəb/.test(t)) return "ink";
    if (/albom/.test(t)) return "album";
    if (/qutu/.test(t)) return "box";
    if (/kağız|kagiz/.test(t)) return "paper";
    if (/xidm/.test(t)) return "tools";
    return "camera";
  }
  const icon = (cat, cls = "") =>
    `<svg class="${cls}" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[iconKey(cat)]}</svg>`;

  function loadCart() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CART_KEY) || "{}");
      return Object.fromEntries(Object.entries(parsed).filter(([id, q]) => byId(id) && byId(id).inStock && q > 0));
    } catch (e) { return {}; }
  }
  function saveCart() { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) { } }
  let cart = {};

  const cartCount = () => Object.values(cart).reduce((a, b) => a + b, 0);
  const subtotal = () => Object.entries(cart).reduce((sum, [id, q]) => sum + (byId(id) ? byId(id).price * q : 0), 0);
  const deliveryCost = (sub) => {
    if (sub === 0 || !(STORE.deliveryFee > 0)) return 0;
    if (STORE.freeDeliveryFrom > 0 && sub >= STORE.freeDeliveryFrom) return 0;
    return STORE.deliveryFee;
  };

  function heroTitleHtml(text) {
    return String(text).split(/\s+/).filter(Boolean).map((w, i) => `<span class="w"><span style="--i:${i}">${escapeHtml(w)}</span></span>`).join(" ");
  }

  function applyStoreInfo() {
    $$("[data-store]").forEach((el) => { el.textContent = STORE[el.dataset.store] ?? el.textContent; });
    const title = $("[data-hero-title]");
    if (title && title.dataset.text !== STORE.heroTitle) {
      title.dataset.text = STORE.heroTitle;
      title.setAttribute("aria-label", STORE.heroTitle);
      title.innerHTML = heroTitleHtml(STORE.heroTitle);
    }
    $("[data-year]").textContent = new Date().getFullYear();

    $("[data-info]").innerHTML = (STORE.info || [])
      .map((i) => `<div class="info-item"><dt>${escapeHtml(i.title)}</dt><dd>${escapeHtml(i.text)}</dd></div>`).join("");

    const contacts = [];
    if (STORE.phone) contacts.push(`<li><span>Telefon</span><a href="tel:${STORE.phone.replace(/[^\d+]/g, "")}">${escapeHtml(STORE.phone)}</a></li>`);
    if (STORE.whatsapp) contacts.push(`<li><span>WhatsApp</span><a href="https://wa.me/${STORE.whatsapp}" target="_blank" rel="noopener">Mesaj yaz</a></li>`);
    if (STORE.instagram) contacts.push(`<li><span>Instagram</span><a href="https://instagram.com/${STORE.instagram}" target="_blank" rel="noopener">@${escapeHtml(STORE.instagram)}</a></li>`);
    if (STORE.address) {
      const dest = encodeURIComponent(STORE.mapQuery || STORE.address);
      contacts.push(`<li><span>Ünvan</span><a href="https://www.google.com/maps/dir/?api=1&destination=${dest}" target="_blank" rel="noopener">${escapeHtml(STORE.address)}</a></li>`);
    }
    if (STORE.hours) contacts.push(`<li><span>İş saatları</span><span>${escapeHtml(STORE.hours)}</span></li>`);
    $("[data-contacts]").innerHTML = contacts.join("");

    const facts = [];
    if (STORE.hours) facts.push(`<div><dt>İş saatları</dt><dd>${escapeHtml(STORE.hours)}</dd></div>`);
    if (STORE.address) facts.push(`<div><dt>Ünvan</dt><dd>${escapeHtml(STORE.address)}</dd></div>`);
    if (STORE.phone) facts.push(`<div><dt>Telefon</dt><dd><a href="tel:${STORE.phone.replace(/[^\d+]/g, "")}">${escapeHtml(STORE.phone)}</a></dd></div>`);
    $("[data-about-facts]").innerHTML = facts.join("");
    const where = $("[data-where]");
    if (STORE.address) {
      $("[data-where-addr]").textContent = STORE.address;
      $("[data-where-hours]").textContent = STORE.hours ? `İş saatları: ${STORE.hours}` : "";
      where.hidden = false;
    } else where.hidden = true;
    const map = $("[data-map]");
    const mq = STORE.mapQuery || STORE.address;
    if (mq) {
      const q = encodeURIComponent(mq);
      if (map.dataset.q !== q) {
        map.dataset.q = q;
        map.innerHTML = `<iframe title="Xəritə" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=${q}&z=17&output=embed"></iframe>
          <span class="map-links"><a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${q}">İstiqamət al</a><a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${q}">Xəritədə aç</a></span>`;
      }
      map.hidden = false;
    } else map.hidden = true;
    $("#haqqimizda").hidden = !(STORE.about || facts.length);
    $("[data-store=\"about\"]").hidden = !STORE.about;

    $$("[data-order-wa]").forEach((el) => {
      if (STORE.whatsapp) { el.href = `https://wa.me/${STORE.whatsapp}?text=${encodeURIComponent(el.dataset.orderWa)}`; el.hidden = false; } else el.hidden = true;
    });

    const wa = $("[data-wa-float]");
    if (STORE.whatsapp) { wa.href = `https://wa.me/${STORE.whatsapp}`; wa.hidden = false; } else wa.hidden = true;
  }

  function renderNav() {
    const cats = CATEGORIES.filter((c) => PRODUCTS.some((p) => p.category === c.id) || true);
    $("[data-nav]").innerHTML = '<a class="pill pill-order" href="#sekil-sifaris"><span>Şəkil sifariş et</span></a>' + cats
      .map((c) => `<a class="pill" href="#cat-${escapeHtml(c.id)}" data-spy="${escapeHtml(c.id)}">${icon(c, "pill-icon")}<span>${escapeHtml(c.name)}</span></a>`).join("")
      + (GALLERY.length ? '<a class="pill pill-extra" href="#qalereya"><span>Qalereya</span></a>' : "")
      + '<a class="pill pill-extra" href="#haqqimizda"><span>Ünvan və iş saatları</span></a>';
    const names = CATEGORIES.map((c) => escapeHtml(c.name));
    const strip = names.map((n) => `<span class="frame-cell"><i class="spr"></i>${n}<i class="spr"></i></span>`).join("");
    $("[data-reel]").innerHTML = (strip + strip + strip + strip);
  }

  function cardHtml(p) {
    const cat = catById(p.category);
    const media = p.images.length
      ? `<img class="m1" src="${escapeHtml(p.images[0])}" alt="${escapeHtml(p.name)}" loading="lazy" decoding="async">${p.images[1] ? `<img class="m2" src="${escapeHtml(p.images[1])}" alt="" loading="lazy" decoding="async">` : ""}`
      : `<span class="art">${icon(cat, "art-icon")}</span>`;
    const off = p.oldPrice && p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
    const q = cart[p.id] || 0;
    const out = !p.inStock;
    return `
      <article class="card${out ? " is-out" : ""}" data-id="${p.id}">
        <button class="card-media" type="button" data-open="${p.id}" aria-label="Ətraflı bax: ${escapeHtml(p.name)}">
          ${media}
          ${out ? '<span class="badge out">Stokda yoxdur</span>' : p.isNew ? '<span class="badge">Yeni</span>' : ""}
          ${off ? `<span class="badge off">−${off}%</span>` : ""}
          <span class="card-view">Ətraflı bax</span>
        </button>
        <div class="card-body">
          <h3 class="card-name">${escapeHtml(p.name)}</h3>
          ${p.description ? `<p class="card-desc">${escapeHtml(p.description)}</p>` : ""}
          <div class="card-foot">
            <p class="price"><strong>${money(p.price)}</strong>${p.oldPrice && p.oldPrice > p.price ? `<s>${money(p.oldPrice)}</s>` : ""}</p>
            ${out ? '<button class="add" type="button" disabled><span>Stokda yoxdur</span></button>' : `<button class="add" type="button" data-add="${p.id}" aria-label="Səbətə at: ${escapeHtml(p.name)}">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
              <span data-add-label>${q ? `Səbətdə ${q}` : "Səbətə at"}</span>
            </button>`}
          </div>
        </div>
      </article>`;
  }

  function renderSections() {
    const q = norm(state.query.trim());
    let shown = 0;
    const html = CATEGORIES.map((c, i) => {
      const all = PRODUCTS.filter((p) => p.category === c.id);
      const list = q ? all.filter((p) => norm(p.name + " " + p.description).includes(q)) : all;
      if (q && list.length === 0) return "";
      shown += list.length;
      const foldable = !q && list.length > FOLD_OVER;
      const open = opened.has(c.id);
      const more = foldable
        ? `<div class="more-row"><button type="button" class="button button-ghost more-button" data-more="${escapeHtml(c.id)}" aria-expanded="${open}">${moreLabel(open, list.length)}</button></div>` : "";
      const body = list.length
        ? `<div class="grid${foldable && !open ? " folded" : ""}">${list.map(cardHtml).join("")}</div>${more}`
        : `<p class="cat-empty">Bu bölməyə məhsullar tezliklə əlavə olunacaq.</p>`;
      return `
        <section class="cat ${i % 2 ? "cat-dark" : "cat-light"}" id="cat-${escapeHtml(c.id)}" data-cat="${escapeHtml(c.id)}" aria-labelledby="h-${escapeHtml(c.id)}">
          <div class="container">
            <header class="cat-head">
              <span class="cat-icon">${icon(c)}</span>
              <div class="cat-titles">
                <h2 id="h-${escapeHtml(c.id)}">${escapeHtml(c.name)}</h2>
                ${c.blurb ? `<p>${escapeHtml(c.blurb)}</p>` : ""}
              </div>
              <span class="cat-count">${all.length} məhsul</span>
            </header>
            ${body}
          </div>
        </section>`;
    }).join("");
    $("[data-sections]").innerHTML = html;
    $("[data-noresult]").hidden = !(q && shown === 0);
    observeSections();
  }

  function updateCardButtons() {
    $$(".card").forEach((card) => {
      const q = cart[card.dataset.id] || 0;
      const label = $("[data-add-label]", card);
      if (label) label.textContent = q ? `Səbətdə ${q}` : "Səbətə at";
      $(".add", card).classList.toggle("in-cart", q > 0);
    });
  }

  function toggleCategory(button) {
    const id = button.dataset.more;
    const section = button.closest(".cat");
    const open = !opened.has(id);
    if (open) opened.add(id); else opened.delete(id);
    $(".grid", section).classList.toggle("folded", !open);
    button.setAttribute("aria-expanded", open);
    button.textContent = moreLabel(open, $$(".card", section).length);
    if (!open) section.scrollIntoView({ block: "start" });
  }

  let spy = null;
  function observeSections() {
    if (spy) spy.disconnect();
    if (!("IntersectionObserver" in window)) return;
    spy = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const id = e.target.dataset.cat;
        $$(".pill").forEach((p) => {
          const on = p.dataset.spy === id;
          p.classList.toggle("active", on);
          if (on) p.setAttribute("aria-current", "true"); else p.removeAttribute("aria-current");
          if (on && p.scrollIntoView) {
            const row = p.parentElement;
            if (row.scrollWidth > row.clientWidth) row.scrollTo({ left: p.offsetLeft - 24, behavior: "smooth" });
          }
        });
      });
    }, { rootMargin: "-35% 0px -60% 0px" });
    $$(".cat").forEach((s) => spy.observe(s));
  }

  const thumbHtml = (p) => p.images.length
    ? `<img src="${escapeHtml(p.images[0])}" alt="">`
    : icon(catById(p.category), "cart-ico");

  function renderCart() {
    const entries = Object.entries(cart).filter(([id]) => byId(id));
    $("[data-cart-count]").textContent = cartCount();
    $("[data-cart-items]").innerHTML = entries.map(([id, q]) => {
      const p = byId(id);
      return `
        <li class="cart-item">
          <div class="cart-thumb">${thumbHtml(p)}</div>
          <div>
            <p class="cart-name">${escapeHtml(p.name)}</p>
            <p class="cart-price">${money(p.price)}</p>
            <div class="qty" role="group" aria-label="${escapeHtml(p.name)} sayı">
              <button type="button" data-dec="${id}" aria-label="Bir dənə azalt">−</button>
              <span aria-live="polite">${q}</span>
              <button type="button" data-inc="${id}" aria-label="Bir dənə artır">+</button>
            </div>
          </div>
          <button type="button" class="remove" data-remove="${id}">Sil</button>
        </li>`;
    }).join("");
    const sub = subtotal();
    const del = deliveryCost(sub);
    $("[data-cart-empty]").hidden = entries.length > 0;
    $("[data-cart-summary]").hidden = entries.length === 0;
    $("[data-subtotal]").textContent = money(sub);
    $("[data-delivery-row]").hidden = !(STORE.deliveryFee > 0);
    $("[data-delivery]").textContent = del === 0 ? "Pulsuz" : money(del);
    $("[data-total]").textContent = money(sub + del);
    const hint = $("[data-free-hint]");
    if (STORE.deliveryFee > 0 && STORE.freeDeliveryFrom > 0 && sub > 0 && sub < STORE.freeDeliveryFrom) {
      hint.textContent = `Pulsuz çatdırılma üçün daha ${money(STORE.freeDeliveryFrom - sub)} məbləğində məhsul əlavə et.`;
      hint.hidden = false;
    } else hint.hidden = true;
  }

  function setQty(id, q) {
    if (q <= 0) delete cart[id]; else cart[id] = q;
    saveCart();
    renderCart();
    updateCardButtons();
  }

  function addToCart(id, source) {
    if (!byId(id) || !byId(id).inStock) return;
    setQty(id, (cart[id] || 0) + 1);
    const badge = $(".cart-count");
    badge.classList.remove("bump"); void badge.offsetWidth; badge.classList.add("bump");
    document.dispatchEvent(new CustomEvent("cart:add", { detail: { source } }));
    toast(`“${byId(id).name}” səbətə əlavə olundu`);
  }

  const drawer = $("#cart");
  const backdrop = $("[data-backdrop]");
  let lastFocus = null;
  function openCart() {
    lastFocus = document.activeElement;
    backdrop.hidden = false;
    drawer.setAttribute("aria-hidden", "false");
    requestAnimationFrame(() => { drawer.classList.add("open"); backdrop.classList.add("open"); });
    document.body.classList.add("no-scroll");
    drawer.focus();
  }
  function closeCart() {
    drawer.classList.remove("open");
    backdrop.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
    document.body.classList.remove("no-scroll");
    setTimeout(() => { backdrop.hidden = true; }, 250);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  const pd = $("[data-pd]");
  function openProduct(id) {
    const p = byId(id);
    if (!p) return;
    const cat = catById(p.category);
    const off = p.oldPrice && p.oldPrice > p.price;
    const thumbs = p.images.length > 1
      ? `<div class="pd-thumbs">${p.images.map((u, i) => `<button type="button" class="pd-thumb${i === 0 ? " on" : ""}" data-pd-img="${i}" aria-label="${i + 1}-ci şəkil"><img src="${escapeHtml(u)}" alt=""></button>`).join("")}</div>` : "";
    const main = p.images.length
      ? `<img class="pd-main-img" src="${escapeHtml(p.images[0])}" alt="${escapeHtml(p.name)}" data-pd-main>`
      : `<span class="art">${icon(cat, "art-icon")}</span>`;
    const ask = STORE.whatsapp
      ? `<a class="button button-ghost-dark" target="_blank" rel="noopener" href="https://wa.me/${STORE.whatsapp}?text=${encodeURIComponent(`Salam! ${p.name} haqqında sual var.`)}">WhatsApp-da soruş</a>` : "";
    $("[data-pd-body]").innerHTML = `
      <div class="pd-media"><div class="pd-stage">${main}</div>${thumbs}</div>
      <div class="pd-info">
        <p class="pd-cat">${escapeHtml(cat ? cat.name : "")}</p>
        <h2 id="pd-title">${escapeHtml(p.name)}</h2>
        <p class="price big"><strong>${money(p.price)}</strong>${off ? `<s>${money(p.oldPrice)}</s>` : ""}</p>
        ${p.description ? `<p class="pd-desc">${escapeHtml(p.description)}</p>` : ""}
        <div class="pd-actions">
          ${p.inStock ? `<button class="button button-primary" type="button" data-add="${p.id}">Səbətə at</button>` : '<button class="button button-primary" type="button" disabled>Stokda yoxdur</button>'}
          ${ask}
        </div>
      </div>`;
    pd._images = p.images;
    if (typeof pd.showModal === "function") pd.showModal(); else pd.setAttribute("open", "");
    document.body.classList.add("no-scroll");
  }
  function closeProduct() {
    if (typeof pd.close === "function") pd.close(); else pd.removeAttribute("open");
    document.body.classList.remove("no-scroll");
  }
  pd.addEventListener("close", () => document.body.classList.remove("no-scroll"));
  pd.addEventListener("click", (e) => { if (e.target === pd) closeProduct(); });

  const dialog = $("[data-checkout-dialog]");
  const form = $("[data-checkout-form]");

  function openCheckout() {
    const sub = subtotal();
    $("[data-checkout-total]").textContent = money(sub + deliveryCost(sub));
    $("[data-form-error]").hidden = true;
    closeCart();
    if (typeof dialog.showModal === "function") dialog.showModal(); else dialog.setAttribute("open", "");
    const first = form.querySelector("input");
    if (first) first.focus();
  }
  function closeCheckout() { if (typeof dialog.close === "function") dialog.close(); else dialog.removeAttribute("open"); }

  function validate(data) {
    const errors = {};
    if (data.name.trim().length < 3) errors.name = true;
    if (data.phone.replace(/\D/g, "").length < 9) errors.phone = true;
    $$("[data-error]", form).forEach((el) => {
      const bad = !!errors[el.dataset.error];
      el.classList.toggle("show", bad);
      form.elements[el.dataset.error].setAttribute("aria-invalid", bad);
    });
    return Object.keys(errors);
  }
  form.addEventListener("input", (e) => {
    const err = e.target.name && form.querySelector(`[data-error="${e.target.name}"]`);
    if (err) { err.classList.remove("show"); e.target.removeAttribute("aria-invalid"); }
  });

  function orderMessage(data) {
    const sub = subtotal();
    const del = deliveryCost(sub);
    const lines = Object.entries(cart).filter(([id]) => byId(id)).map(([id, q]) => {
      const p = byId(id);
      return `• ${p.name} × ${q} = ${money(p.price * q)}`;
    });
    const out = [
      `Salam! ${STORE.name} ${STORE.descriptor} saytından sifariş:`, "",
      ...lines, "",
      `Məhsullar: ${money(sub)}`
    ];
    if (STORE.deliveryFee > 0) out.push(`Çatdırılma: ${del === 0 ? "pulsuz" : money(del)}`);
    out.push(`Cəmi: ${money(sub + del)}`, "", `Ad: ${data.name.trim()}`, `Telefon: ${data.phone.trim()}`);
    if (data.address.trim()) out.push(`Ünvan: ${data.address.trim()}`);
    if (data.note.trim()) out.push(`Qeyd: ${data.note.trim()}`);
    return out.join("\n");
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    const bad = validate(data);
    if (bad.length) { form.elements[bad[0]].focus(); return; }
    const errorBox = $("[data-form-error]");
    if (!STORE.whatsapp) {
      errorBox.textContent = "WhatsApp nömrəsi qeyd olunmayıb, sifariş göndərilə bilmir.";
      errorBox.hidden = false;
      return;
    }
    window.open(`https://wa.me/${STORE.whatsapp}?text=${encodeURIComponent(orderMessage(data))}`, "_blank", "noopener");
    cart = {};
    saveCart();
    renderCart();
    updateCardButtons();
    form.reset();
    closeCheckout();
    toast("Sifariş WhatsApp-da açıldı. Mesajı göndərməyi unutma.");
  });

  let toastTimer = null;
  function toast(text) {
    const el = $("[data-toast]");
    el.textContent = text;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  document.addEventListener("click", (e) => {
    const t = e.target.closest("button, [data-backdrop], a.pill");
    if (!t) return;
    if (t.dataset.open) openProduct(t.dataset.open);
    else if (t.dataset.more) toggleCategory(t);
    else if (t.dataset.add) addToCart(t.dataset.add, t);
    else if (t.dataset.inc) setQty(t.dataset.inc, cart[t.dataset.inc] + 1);
    else if (t.dataset.dec) setQty(t.dataset.dec, cart[t.dataset.dec] - 1);
    else if (t.dataset.remove) setQty(t.dataset.remove, 0);
    else if (t.dataset.pdImg !== undefined) {
      const i = +t.dataset.pdImg;
      const main = $("[data-pd-main]");
      if (main && pd._images[i]) { main.src = pd._images[i]; main.classList.remove("swap"); void main.offsetWidth; main.classList.add("swap"); }
      $$(".pd-thumb").forEach((b, k) => b.classList.toggle("on", k === i));
    }
    else if (t.matches(".cart-button")) openCart();
    else if (t.matches("[data-close-cart], [data-backdrop]")) closeCart();
    else if (t.matches("[data-checkout]")) openCheckout();
    else if (t.matches("[data-close-checkout]")) closeCheckout();
    else if (t.matches("[data-close-pd]")) closeProduct();
    else if (t.matches("[data-clear-search]")) { state.query = ""; $("[data-search]").value = ""; renderSections(); }
  });
  $("[data-search]").addEventListener("input", (e) => { state.query = e.target.value; renderSections(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && drawer.classList.contains("open")) closeCart();
  });

  function renderGallery() {
    const sec = $("[data-gallery-section]");
    sec.hidden = GALLERY.length === 0;
    $("[data-gallery-grid]").innerHTML = GALLERY.map((g, i) => `
      <button type="button" class="shot" data-shot="${i}" aria-label="${escapeHtml(g.caption || "Şəkli böyüt")}">
        <img src="${escapeHtml(g.url)}" alt="${escapeHtml(g.caption || "")}" loading="lazy" decoding="async">
        ${g.caption ? `<span>${escapeHtml(g.caption)}</span>` : ""}
      </button>`).join("");
  }
  const lightbox = $("[data-lightbox]");
  document.addEventListener("click", (e) => {
    const shot = e.target.closest("[data-shot]");
    if (shot) {
      const g = GALLERY[+shot.dataset.shot];
      $("[data-lightbox-img]").src = g.url;
      $("[data-lightbox-img]").alt = g.caption || "";
      if (typeof lightbox.showModal === "function") lightbox.showModal();
    } else if (e.target.closest("[data-close-lightbox]") || e.target === lightbox) lightbox.close();
  });

  function injectProductSchema() {
    try {
      const old = document.getElementById("ld-products");
      if (old) old.remove();
      const base = location.origin + "/";
      const items = PRODUCTS.map((p, i) => ({
        "@type": "ListItem", position: i + 1,
        item: {
          "@type": "Product", name: p.name,
          description: p.description || `${p.name}, Xəzər Foto Video Studiası, Lənkəran`,
          category: (catById(p.category) || {}).name || undefined,
          image: p.images.length ? p.images : undefined,
          offers: { "@type": "Offer", priceCurrency: "AZN", price: String(p.price), url: base + "#cat-" + p.category,
            availability: p.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock", itemCondition: "https://schema.org/NewCondition" }
        }
      }));
      const s = document.createElement("script");
      s.type = "application/ld+json"; s.id = "ld-products";
      s.textContent = JSON.stringify({ "@context": "https://schema.org", "@type": "ItemList", name: "Məhsullar", itemListElement: items });
      document.head.appendChild(s);
    } catch (e) { }
  }

  function countUp(el, to) {
    el.dataset.countTo = to;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = to; return; }
    const start = performance.now(), dur = 1400;
    const tick = (now) => {
      const k = Math.min(1, (now - start) / dur);
      el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  async function init() {
    applyStoreInfo();
    $("[data-load-error]").hidden = true;
    $("[data-state]") && ($("[data-state]").textContent = "Məhsullar yüklənir…");
    try {
      const data = await window.loadStoreData();
      STORE = data.store;
      PRODUCTS = data.products;
      CATEGORIES = data.categories;
      GALLERY = data.gallery || [];
      cart = loadCart();
      applyStoreInfo();
      renderNav();
      renderSections();
      renderGallery();
      injectProductSchema();
      renderCart();
      countUp($('[data-stat="cats"]'), CATEGORIES.length);
      countUp($('[data-stat="products"]'), PRODUCTS.length);
      document.dispatchEvent(new CustomEvent("store:ready"));
    } catch (err) {
      console.error("Məlumat yüklənmədi:", err);
      $("[data-sections]").innerHTML = "";
      $("[data-load-error]").hidden = false;
    }
  }
  $("[data-retry]").addEventListener("click", init);
  renderCart();
  init();
})();
