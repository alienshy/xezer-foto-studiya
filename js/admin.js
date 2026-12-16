(function () {
  "use strict";

  const BUCKET = "xezer-images";
  const MAX_IMAGE_SIDE = 1400;
  const MAX_UPLOAD_MB = 15;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const escapeHtml = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const money = (n) => `${Number(n).toLocaleString("az-AZ")} ₼`;
  const uid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

  function show(view) {
    $$("[data-view]").forEach((el) => { el.hidden = el.dataset.view !== view; });
  }

  let toastTimer = null;
  function toast(text) {
    const el = $("[data-toast]");
    el.textContent = text;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
  }

  function friendlyError(err) {
    const msg = (err && (err.message || err.error_description || String(err))) || "";
    if (/Invalid login credentials/i.test(msg)) return "Email və ya parol yanlışdır.";
    if (/Email not confirmed/i.test(msg)) return "Bu email hələ təsdiqlənməyib. Supabase-də istifadəçini təsdiqlə.";
    if (/row-level security|permission denied|not authorized|Unauthorized/i.test(msg)) return "Bu əməliyyat üçün icazən yoxdur. Admin hesabı ilə daxil olduğundan əmin ol.";
    if (/Failed to fetch|NetworkError|network/i.test(msg)) return "İnternet bağlantısı alınmadı. Bağlantını yoxla və yenidən cəhd et.";
    if (/foreign key/i.test(msg)) return "Bu kateqoriyada məhsul var. Əvvəlcə məhsulları başqa kateqoriyaya keçir.";
    if (/duplicate key/i.test(msg)) return "Bu adda kateqoriya artıq var.";
    if (/Payload too large|exceeded the maximum/i.test(msg)) return "Şəkil çox böyükdür. Daha kiçik şəkil seç.";
    return "Xəta baş verdi: " + msg;
  }

  if (!window.isSupabaseConfigured() || !window.supabase) {
    show("setup");
    return;
  }

  const sb = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true }
  });

  const state = {
    products: [],
    categories: [],
    settings: null,
    search: "",
    editing: null
  };

  const loginForm = $("[data-login-form]");
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errorBox = $("[data-login-error]");
    const button = $("[data-login-button]");
    const email = loginForm.elements.email.value.trim();
    const password = loginForm.elements.password.value;
    if (!email || !password) {
      errorBox.textContent = "Email və parolu yaz.";
      errorBox.hidden = false;
      return;
    }
    errorBox.hidden = true;
    button.disabled = true;
    button.textContent = "Yoxlanılır…";
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    button.disabled = false;
    button.textContent = "Daxil ol";
    if (error) {
      errorBox.textContent = friendlyError(error);
      errorBox.hidden = false;
      return;
    }
    loginForm.reset();
    await enter(data.session);
  });

  $$("[data-signout]").forEach((b) => b.addEventListener("click", async () => {
    await sb.auth.signOut();
    show("login");
  }));

  const passwordDialog = $("[data-password-dialog]");
  const passwordForm = $("[data-password-form]");
  const passwordError = $("[data-password-error]");

  function showPasswords(visible) {
    passwordForm.elements.password.type = visible ? "text" : "password";
    passwordForm.elements.repeat.type = visible ? "text" : "password";
  }

  function passwordMessage(err) {
    const msg = (err && err.message) || "";
    if (/different from the old/i.test(msg)) return "Yeni parol köhnə paroldan fərqli olmalıdır.";
    if (/weak|easy to guess|at least/i.test(msg)) return "Bu parol çox zəifdir. Daha uzun və çətin parol yaz.";
    if (/reauthentication|session/i.test(msg)) return "Giriş köhnəlib, parol dəyişmədi. Hələ çıxış etmə.";
    return friendlyError(err);
  }

  $("[data-password-open]").addEventListener("click", async () => {
    passwordForm.reset();
    showPasswords(false);
    passwordError.hidden = true;
    const { data } = await sb.auth.getSession();
    passwordForm.elements.username.value = data.session ? data.session.user.email : "";
    passwordDialog.showModal();
  });
  $("[data-password-cancel]").addEventListener("click", () => passwordDialog.close());
  $("[data-password-show]").addEventListener("change", (e) => showPasswords(e.target.checked));

  passwordForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const password = passwordForm.elements.password.value;
    const fail = (text) => { passwordError.textContent = text; passwordError.hidden = false; };
    passwordError.hidden = true;
    if (password.length < 8) return fail("Parol ən azı 8 simvol olmalıdır.");
    if (password !== passwordForm.elements.repeat.value) return fail("İki parol eyni deyil.");
    const button = $("[data-password-save]");
    button.disabled = true;
    const { error } = await sb.auth.updateUser({ password });
    button.disabled = false;
    if (error) return fail(passwordMessage(error));
    passwordForm.reset();
    passwordDialog.close();
    toast("Parol dəyişdirildi");
  });

  async function enter(session) {
    const email = session.user.email;
    const { data, error } = await sb.from("xz_admins").select("email").limit(1);
    if (error || !data || data.length === 0) {
      $("[data-noaccess-email]").textContent = email;
      show("noaccess");
      return;
    }
    show("app");
    await Promise.all([loadCategories(), loadSettings(), loadGallery()]);
    await loadProducts();
  }

  $$("[data-tab]").forEach((tab) => tab.addEventListener("click", () => {
    $$("[data-tab]").forEach((t) => t.setAttribute("aria-selected", t === tab));
    $$("[data-panel]").forEach((p) => { p.hidden = p.dataset.panel !== tab.dataset.tab; });
  }));

  async function loadProducts() {
    const { data, error } = await sb.from("xz_products").select("*").order("sort", { ascending: true }).order("created_at", { ascending: false });
    if (error) { toast(friendlyError(error)); return; }
    state.products = data;
    renderProducts();
    renderCategories();
  }

  const categoryName = (id) => (state.categories.find((c) => c.id === id) || {}).name || "Kateqoriyasız";

  const PLACEHOLDER = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="8" y="12" width="32" height="24" rx="4" fill="none" stroke="#1FB27A" stroke-width="2"/><circle cx="24" cy="24" r="7" fill="none" stroke="#1FB27A" stroke-width="2"/><circle cx="24" cy="24" r="2.5" fill="#1FB27A"/></svg>';
  const firstImage = (p) => (Array.isArray(p.images) && p.images[0]) || null;
  function thumb(p) {
    const im = firstImage(p);
    return im ? `<img src="${escapeHtml(im.url)}" alt="" loading="lazy">` : PLACEHOLDER;
  }

  function renderProducts() {
    const q = state.search.trim().toLocaleLowerCase("az");
    const list = state.products.filter((p) => !q || p.name.toLocaleLowerCase("az").includes(q));
    const active = state.products.filter((p) => p.is_active).length;
    $("[data-product-count]").textContent = `${state.products.length} məhsul, ${active} saytda görünür`;
    $("[data-product-empty]").hidden = state.products.length > 0;
    $("[data-product-rows]").innerHTML = list.map((p) => `
      <li class="row product-row${p.is_active ? "" : " is-hidden"}">
        <div class="row-thumb">${thumb(p)}</div>
        <div class="row-main">
          <p class="row-title">${escapeHtml(p.name)}${p.is_new ? ' <span class="pill">Yeni</span>' : ""}${p.in_stock === false ? ' <span class="pill">Stokda yoxdur</span>' : ""}</p>
          <p class="muted">${escapeHtml(categoryName(p.category_id))}${Array.isArray(p.images) && p.images.length ? ` · ${p.images.length} şəkil` : " · şəkil yoxdur"}</p>
        </div>
        <div class="row-price">
          <strong>${money(p.price)}</strong>
          ${p.old_price ? `<s class="muted">${money(p.old_price)}</s>` : ""}
        </div>
        <button type="button" class="status" data-toggle="${p.id}" aria-pressed="${p.is_active}">
          ${p.is_active ? "Saytda" : "Gizli"}
        </button>
        <div class="row-actions">
          <button type="button" class="button button-outline small" data-edit="${p.id}">Redaktə et</button>
          <button type="button" class="link-danger" data-delete="${p.id}">Sil</button>
        </div>
      </li>`).join("");
  }

  $("[data-product-search]").addEventListener("input", (e) => { state.search = e.target.value; renderProducts(); });

  $("[data-product-rows]").addEventListener("click", async (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    if (btn.dataset.edit) openProduct(state.products.find((p) => p.id === btn.dataset.edit));
    if (btn.dataset.delete) deleteProduct(state.products.find((p) => p.id === btn.dataset.delete));
    if (btn.dataset.toggle) {
      const p = state.products.find((x) => x.id === btn.dataset.toggle);
      btn.disabled = true;
      const { error } = await sb.from("xz_products").update({ is_active: !p.is_active }).eq("id", p.id);
      if (error) { toast(friendlyError(error)); btn.disabled = false; return; }
      p.is_active = !p.is_active;
      renderProducts();
      toast(p.is_active ? `“${p.name}” saytda göstərilir` : `“${p.name}” saytdan gizlədildi`);
    }
  });

  const productDialog = $("[data-product-dialog]");
  const productForm = $("[data-product-form]");

  function fillCategorySelect(selected) {
    $("[data-category-select]").innerHTML =
      '<option value="">Kateqoriyasız</option>' +
      state.categories.map((c) => `<option value="${escapeHtml(c.id)}"${c.id === selected ? " selected" : ""}>${escapeHtml(c.name)}</option>`).join("");
  }

  const MAX_IMAGES = 8;

  function renderGallery() {
    const imgs = state.editing.images;
    $("[data-gallery]").innerHTML = imgs.map((im, i) => `
      <li class="g-item${i === 0 ? " is-main" : ""}">
        <img src="${escapeHtml(im.url)}" alt="Şəkil ${i + 1}">
        ${i === 0 ? '<span class="g-badge">Əsas</span>' : ""}
        <div class="g-tools">
          <button type="button" data-g-left="${i}" ${i === 0 ? "disabled" : ""} aria-label="Sola keçir">←</button>
          <button type="button" data-g-right="${i}" ${i === imgs.length - 1 ? "disabled" : ""} aria-label="Sağa keçir">→</button>
          <button type="button" data-g-del="${i}" aria-label="Şəkli sil">✕</button>
        </div>
      </li>`).join("");
    $("[data-gallery-empty]").hidden = imgs.length > 0;
    $("[data-image-button-label]").textContent = imgs.length ? "Şəkil əlavə et" : "Şəkil seç";
    $("[data-image-input]").disabled = imgs.length >= MAX_IMAGES;
  }

  function openProduct(row) {
    state.editing = {
      row: row || null,
      images: row && Array.isArray(row.images) ? row.images.map((x) => ({ url: x.url, path: x.path })) : [],
      removedPaths: []
    };
    productForm.reset();
    $$(".field-error", productForm).forEach((el) => el.classList.remove("show"));
    $("[data-product-error]").hidden = true;
    $("[data-image-error]").classList.remove("show");
    $("[data-product-dialog-title]").textContent = row ? "Məhsulu redaktə et" : "Yeni məhsul";
    const f = productForm.elements;
    const maxSort = state.products.reduce((m, p) => Math.max(m, p.sort || 0), 0);
    f.name.value = row ? row.name : "";
    f.price.value = row ? row.price : "";
    f.old_price.value = row && row.old_price != null ? row.old_price : "";
    f.sort.value = row ? row.sort : maxSort + 1;
    f.description.value = row ? row.description : "";
    f.is_active.checked = row ? row.is_active : true;
    f.is_new.checked = row ? row.is_new : true;
    f.in_stock.checked = row ? row.in_stock !== false : true;
    fillCategorySelect(row ? row.category_id : (state.categories[0] || {}).id);
    renderGallery();
    productDialog.showModal();
    f.name.focus();
  }

  function closeProduct() {
    if (state.editing) state.editing.images.forEach((im) => { if (im.blob) URL.revokeObjectURL(im.url); });
    state.editing = null;
    productDialog.close();
  }

  $("[data-new-product]").addEventListener("click", () => openProduct(null));
  $$("[data-close-dialog]").forEach((b) => b.addEventListener("click", closeProduct));
  productDialog.addEventListener("cancel", (e) => { e.preventDefault(); closeProduct(); });
  productForm.addEventListener("input", (e) => {
    const err = e.target.name && productForm.querySelector(`[data-error="${e.target.name}"]`);
    if (err) err.classList.remove("show");
  });

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Şəkil oxunmadı")); };
      img.src = url;
    });
  }

  async function prepareImage(file) {
    const img = await loadImage(file);
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const webp = canvas.toDataURL("image/webp").startsWith("data:image/webp");
    const type = webp ? "image/webp" : "image/jpeg";
    const blob = await new Promise((r) => canvas.toBlob(r, type, 0.85));
    if (!blob) throw new Error("Şəkil çevrilmədi");
    return { blob, type, ext: webp ? "webp" : "jpg", url: URL.createObjectURL(blob) };
  }

  $("[data-image-input]").addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    const err = $("[data-image-error]");
    err.classList.remove("show");
    const ed = state.editing;
    let skipped = 0;
    for (const file of files) {
      if (ed.images.length >= MAX_IMAGES) { skipped++; continue; }
      if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > MAX_UPLOAD_MB * 1024 * 1024) { skipped++; continue; }
      try { ed.images.push(await prepareImage(file)); } catch (ex) { skipped++; }
    }
    e.target.value = "";
    renderGallery();
    if (skipped) {
      err.textContent = `${skipped} şəkil əlavə olunmadı. Format JPG, PNG və ya WEBP olmalı, ölçüsü ${MAX_UPLOAD_MB} MB-dan kiçik olmalı, bir məhsula ən çox ${MAX_IMAGES} şəkil əlavə olunur.`;
      err.classList.add("show");
    }
  });

  $("[data-gallery]").addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    const imgs = state.editing.images;
    const d = btn.dataset;
    if (d.gLeft !== undefined) { const i = +d.gLeft; [imgs[i - 1], imgs[i]] = [imgs[i], imgs[i - 1]]; }
    if (d.gRight !== undefined) { const i = +d.gRight; [imgs[i + 1], imgs[i]] = [imgs[i], imgs[i + 1]]; }
    if (d.gDel !== undefined) {
      const [gone] = imgs.splice(+d.gDel, 1);
      if (gone.blob) URL.revokeObjectURL(gone.url); else if (gone.path) state.editing.removedPaths.push(gone.path);
    }
    renderGallery();
  });

  productForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = productForm.elements;
    const errors = { name: !f.name.value.trim(), price: f.price.value === "" || Number(f.price.value) < 0 };
    $$("[data-error]", productForm).forEach((el) => el.classList.toggle("show", !!errors[el.dataset.error]));
    if (errors.name) return f.name.focus();
    if (errors.price) return f.price.focus();

    const ed = state.editing;
    const saveBtn = $("[data-save-product]");
    const errorBox = $("[data-product-error]");
    errorBox.hidden = true;
    saveBtn.disabled = true;
    const newCount = ed.images.filter((im) => im.blob).length;
    saveBtn.textContent = newCount ? "Şəkillər yüklənir…" : "Saxlanılır…";
    const uploaded = [];

    try {
      const finalImages = [];
      for (const im of ed.images) {
        if (!im.blob) { finalImages.push({ url: im.url, path: im.path }); continue; }
        const path = `products/${uid()}.${im.ext}`;
        const { error } = await sb.storage.from(BUCKET).upload(path, im.blob, { contentType: im.type, cacheControl: "31536000", upsert: false });
        if (error) throw error;
        uploaded.push(path);
        finalImages.push({ url: sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl, path });
      }

      const payload = {
        name: f.name.value.trim(),
        price: Number(f.price.value),
        old_price: f.old_price.value === "" ? null : Number(f.old_price.value),
        category_id: f.category_id.value || null,
        sort: f.sort.value === "" ? 0 : parseInt(f.sort.value, 10),
        description: f.description.value.trim(),
        is_active: f.is_active.checked,
        is_new: f.is_new.checked,
        in_stock: f.in_stock.checked,
        images: finalImages
      };

      const query = ed.row
        ? sb.from("xz_products").update(payload).eq("id", ed.row.id)
        : sb.from("xz_products").insert(payload);
      const { error } = await query;
      if (error) throw error;

      if (ed.removedPaths.length) await sb.storage.from(BUCKET).remove(ed.removedPaths);
      const wasNew = !ed.row;
      closeProduct();
      await loadProducts();
      toast(wasNew ? `“${payload.name}” əlavə olundu` : `“${payload.name}” yadda saxlandı`);
    } catch (err) {
      if (uploaded.length) await sb.storage.from(BUCKET).remove(uploaded);
      errorBox.textContent = friendlyError(err);
      errorBox.hidden = false;
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = "Yadda saxla";
    }
  });

  const confirmDialog = $("[data-confirm-dialog]");
  function confirmAction(title, text, okLabel = "Sil") {
    $("[data-confirm-title]").textContent = title;
    $("[data-confirm-text]").textContent = text;
    $("[data-confirm-ok]").textContent = okLabel;
    confirmDialog.showModal();
    return new Promise((resolve) => {
      const done = (val) => {
        confirmDialog.close();
        $("[data-confirm-ok]").removeEventListener("click", ok);
        $("[data-confirm-cancel]").removeEventListener("click", cancel);
        confirmDialog.removeEventListener("cancel", cancel);
        resolve(val);
      };
      const ok = () => done(true);
      const cancel = (e) => { if (e) e.preventDefault(); done(false); };
      $("[data-confirm-ok]").addEventListener("click", ok);
      $("[data-confirm-cancel]").addEventListener("click", cancel);
      confirmDialog.addEventListener("cancel", cancel);
    });
  }

  async function deleteProduct(p) {
    const yes = await confirmAction(`“${p.name}” silinsin?`, "Məhsul və onun şəkli birdəfəlik silinəcək. Bunu geri qaytarmaq olmur. Yalnız gizlətmək istəyirsənsə, “Saytda” düyməsinə bas.");
    if (!yes) return;
    const { error } = await sb.from("xz_products").delete().eq("id", p.id);
    if (error) { toast(friendlyError(error)); return; }
    const paths = (Array.isArray(p.images) ? p.images : []).map((x) => x.path).filter(Boolean);
    if (paths.length) await sb.storage.from(BUCKET).remove(paths);
    await loadProducts();
    toast(`“${p.name}” silindi`);
  }

  async function loadCategories() {
    const { data, error } = await sb.from("xz_categories").select("*").order("sort").order("name");
    if (error) { toast(friendlyError(error)); return; }
    state.categories = data;
    renderCategories();
    fillQuickCats();
  }

  function slugify(name) {
    const map = { ə: "e", ı: "i", ş: "s", ç: "c", ğ: "g", ö: "o", ü: "u", İ: "i" };
    const base = name.trim().toLocaleLowerCase("az").replace(/[əışçğöüİ]/g, (c) => map[c] || c)
      .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "kateqoriya";
    let slug = base, n = 2;
    while (state.categories.some((c) => c.id === slug)) slug = `${base}-${n++}`;
    return slug;
  }

  function renderCategories() {
    const counts = {};
    state.products.forEach((p) => { counts[p.category_id] = (counts[p.category_id] || 0) + 1; });
    $("[data-category-rows]").innerHTML = state.categories.map((c) => `
      <li class="row category-row">
        <label class="field"><span class="visually-hidden">Ad</span><input type="text" value="${escapeHtml(c.name)}" data-cat-name="${escapeHtml(c.id)}" maxlength="40"></label>
        <label class="field cat-blurb"><span class="visually-hidden">Qısa təsvir</span><input type="text" value="${escapeHtml(c.blurb || "")}" data-cat-blurb="${escapeHtml(c.id)}" maxlength="120" placeholder="Bölmənin qısa təsviri"></label>
        <label class="field sort-field"><span>Sıra</span><input type="number" value="${c.sort}" data-cat-sort="${escapeHtml(c.id)}" step="1"></label>
        <p class="muted">${counts[c.id] || 0} məhsul</p>
        <div class="row-actions">
          <button type="button" class="button button-outline small" data-cat-save="${escapeHtml(c.id)}">Yadda saxla</button>
          <button type="button" class="link-danger" data-cat-delete="${escapeHtml(c.id)}">Sil</button>
        </div>
      </li>`).join("") || '<li class="empty-note">Hələ kateqoriya yoxdur.</li>';
  }

  $("[data-add-category]").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = e.target.elements.name;
    const name = input.value.trim();
    if (!name) return input.focus();
    const sort = state.categories.reduce((m, c) => Math.max(m, c.sort || 0), 0) + 1;
    const { error } = await sb.from("xz_categories").insert({ id: slugify(name), name, sort });
    if (error) { toast(friendlyError(error)); return; }
    input.value = "";
    await loadCategories();
    toast(`“${name}” kateqoriyası əlavə olundu`);
  });

  $("[data-category-rows]").addEventListener("click", async (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    if (btn.dataset.catSave) {
      const id = btn.dataset.catSave;
      const name = $(`[data-cat-name="${CSS.escape(id)}"]`).value.trim();
      const sort = parseInt($(`[data-cat-sort="${CSS.escape(id)}"]`).value, 10) || 0;
      const blurb = $(`[data-cat-blurb="${CSS.escape(id)}"]`).value.trim();
      if (!name) { toast("Kateqoriyanın adı boş ola bilməz."); return; }
      const { error } = await sb.from("xz_categories").update({ name, sort, blurb }).eq("id", id);
      if (error) { toast(friendlyError(error)); return; }
      await loadCategories();
      renderProducts();
      toast("Kateqoriya yadda saxlandı");
    }
    if (btn.dataset.catDelete) {
      const c = state.categories.find((x) => x.id === btn.dataset.catDelete);
      const count = state.products.filter((p) => p.category_id === c.id).length;
      const text = count
        ? `Bu kateqoriyada ${count} məhsul var. Silsən, onlar “Kateqoriyasız” qalacaq, amma saytda görünməyə davam edəcək.`
        : "Kateqoriya birdəfəlik silinəcək.";
      if (!(await confirmAction(`“${c.name}” silinsin?`, text))) return;
      const { error } = await sb.from("xz_categories").delete().eq("id", c.id);
      if (error) { toast(friendlyError(error)); return; }
      await loadCategories();
      await loadProducts();
      toast(`“${c.name}” silindi`);
    }
  });

  const settingsForm = $("[data-settings-form]");

  function infoRow(item = { title: "", text: "" }) {
    return `
      <div class="info-row">
        <label class="field"><span>Başlıq</span><input type="text" data-info-title value="${escapeHtml(item.title)}" maxlength="40"></label>
        <label class="field"><span>Mətn</span><textarea data-info-text rows="2" maxlength="200">${escapeHtml(item.text)}</textarea></label>
        <button type="button" class="link-danger" data-remove-info>Sil</button>
      </div>`;
  }

  async function loadSettings() {
    const { data, error } = await sb.from("xz_settings").select("*").eq("id", 1).maybeSingle();
    if (error) { toast(friendlyError(error)); return; }
    state.settings = data || {};
    const s = state.settings;
    const f = settingsForm.elements;
    ["name", "descriptor", "hero_title", "hero_text", "whatsapp", "phone", "instagram", "address", "map_query", "about", "hours", "delivery_fee", "free_delivery_from"]
      .forEach((k) => { if (f[k]) f[k].value = s[k] ?? ""; });
    $("[data-info-editor]").innerHTML = (Array.isArray(s.info) ? s.info : []).map(infoRow).join("");
    $$("[data-brand]").forEach((el) => { el.textContent = s.name || "Admin panel"; });
  }

  $("[data-add-info]").addEventListener("click", () => {
    $("[data-info-editor]").insertAdjacentHTML("beforeend", infoRow());
    const rows = $$(".info-row");
    rows[rows.length - 1].querySelector("input").focus();
  });
  $("[data-info-editor]").addEventListener("click", (e) => {
    if (e.target.closest("[data-remove-info]")) e.target.closest(".info-row").remove();
  });

  settingsForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = settingsForm.elements;
    const whatsapp = f.whatsapp.value.replace(/\D/g, "");
    const waBad = whatsapp && (whatsapp.length < 10 || whatsapp.length > 15);
    $('[data-error="whatsapp"]').classList.toggle("show", !!waBad);
    if (waBad) return f.whatsapp.focus();
    if (!f.name.value.trim()) return f.name.focus();

    const info = $$(".info-row").map((row) => ({
      title: row.querySelector("[data-info-title]").value.trim(),
      text: row.querySelector("[data-info-text]").value.trim()
    })).filter((i) => i.title || i.text);

    const payload = {
      name: f.name.value.trim(),
      descriptor: f.descriptor.value.trim(),
      hero_title: f.hero_title.value.trim(),
      hero_text: f.hero_text.value.trim(),
      whatsapp,
      phone: f.phone.value.trim(),
      instagram: f.instagram.value.trim().replace(/^@/, ""),
      address: f.address.value.trim(),
      map_query: f.map_query.value.trim(),
      about: f.about.value.trim(),
      hours: f.hours.value.trim(),
      delivery_fee: Number(f.delivery_fee.value || 0),
      free_delivery_from: Number(f.free_delivery_from.value || 0),
      info,
      updated_at: new Date().toISOString()
    };
    const btn = settingsForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    const { error } = await sb.from("xz_settings").update(payload).eq("id", 1);
    btn.disabled = false;
    const errorBox = $("[data-settings-error]");
    if (error) { errorBox.textContent = friendlyError(error); errorBox.hidden = false; return; }
    errorBox.hidden = true;
    f.whatsapp.value = whatsapp;
    await loadSettings();
    toast("Mağaza məlumatları yadda saxlandı");
  });

  const quickForm = $("[data-quick-form]");
  const quick = { images: [], category: "" };
  function fillQuickCats() {
    const sel = $("[data-quick-cat]");
    const keep = quick.category || sel.value;
    sel.innerHTML = state.categories.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join("");
    if (keep && state.categories.some((c) => c.id === keep)) sel.value = keep;
  }
  $("[data-quick-cat]").addEventListener("change", (e) => { quick.category = e.target.value; });
  function renderQuickThumbs() {
    $("[data-quick-thumbs]").innerHTML = quick.images.map((im, i) =>
      `<div class="q-thumb"><img src="${escapeHtml(im.url)}" alt=""><button type="button" data-q-del="${i}" aria-label="Şəkli sil">&times;</button></div>`).join("");
  }
  async function addQuickFiles(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    const err = $("[data-quick-error]");
    err.hidden = true;
    let bad = 0;
    for (const file of files) {
      if (quick.images.length >= MAX_IMAGES) { bad++; continue; }
      try { quick.images.push(await prepareImage(file)); } catch (ex) { bad++; }
    }
    renderQuickThumbs();
    if (bad) { err.textContent = `${bad} şəkil əlavə olunmadı. JPG, PNG və ya WEBP olmalıdır.`; err.hidden = false; }
  }
  $("[data-quick-camera]").addEventListener("change", addQuickFiles);
  $("[data-quick-files]").addEventListener("change", addQuickFiles);
  $("[data-quick-thumbs]").addEventListener("click", (e) => {
    const b = e.target.closest("[data-q-del]");
    if (!b) return;
    const [gone] = quick.images.splice(+b.dataset.qDel, 1);
    URL.revokeObjectURL(gone.url);
    renderQuickThumbs();
  });
  quickForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = quickForm.elements;
    const err = $("[data-quick-error]");
    err.hidden = true;
    const fail = (m, el) => { err.textContent = m; err.hidden = false; if (el) el.focus(); };
    if (!f.category_id.value) return fail("Bölmə seç.");
    if (!f.name.value.trim()) return fail("Məhsulun adını yaz.", f.name);
    if (f.price.value === "" || Number(f.price.value) < 0) return fail("Qiyməti yaz.", f.price);
    const btn = $("[data-quick-save]");
    btn.disabled = true;
    btn.textContent = quick.images.length ? "Şəkillər yüklənir…" : "Saxlanılır…";
    const uploaded = [];
    try {
      const images = [];
      for (const im of quick.images) {
        const path = `products/${uid()}.${im.ext}`;
        const up = await sb.storage.from(BUCKET).upload(path, im.blob, { contentType: im.type, cacheControl: "31536000", upsert: false });
        if (up.error) throw up.error;
        uploaded.push(path);
        images.push({ url: sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl, path });
      }
      const maxSort = state.products.reduce((m, p) => Math.max(m, p.sort || 0), 0);
      const { error } = await sb.from("xz_products").insert({
        name: f.name.value.trim(), price: Number(f.price.value), category_id: f.category_id.value,
        description: f.description.value.trim(), is_active: true, is_new: f.is_new.checked, in_stock: f.in_stock.checked, sort: maxSort + 1, images
      });
      if (error) throw error;
      quick.images.forEach((im) => URL.revokeObjectURL(im.url));
      quick.images = [];
      renderQuickThumbs();
      f.name.value = ""; f.price.value = ""; f.description.value = ""; f.is_new.checked = true; f.in_stock.checked = true;
      toast("Məhsul saytda göstərilir");
      await loadProducts();
      f.name.focus();
    } catch (ex) {
      if (uploaded.length) await sb.storage.from(BUCKET).remove(uploaded);
      fail(friendlyError(ex));
    } finally {
      btn.disabled = false;
      btn.textContent = "Saytda göstər";
    }
  });

  async function loadGallery() {
    const { data, error } = await sb.from("xz_gallery").select("*").order("sort", { ascending: true }).order("created_at", { ascending: false });
    if (error) { toast(friendlyError(error)); return; }
    state.gallery = data;
    renderGalleryTab();
  }
  function renderGalleryTab() {
    const list = state.gallery || [];
    $("[data-gallery-empty]").hidden = list.length > 0;
    $("[data-gallery-rows]").innerHTML = list.map((g, i) => `
      <li class="row product-row">
        <div class="thumb"><img src="${escapeHtml(g.url)}" alt="" loading="lazy"></div>
        <div class="row-main"><input class="g-caption" type="text" maxlength="80" placeholder="Şəkil adı (istəyə bağlı)" value="${escapeHtml(g.caption)}" data-g-caption="${g.id}"></div>
        <div class="row-actions">
          <button type="button" class="button button-outline" data-gt-up="${i}" ${i === 0 ? "disabled" : ""} aria-label="Yuxarı">↑</button>
          <button type="button" class="button button-outline" data-gt-down="${i}" ${i === list.length - 1 ? "disabled" : ""} aria-label="Aşağı">↓</button>
          <button type="button" class="button button-danger" data-gt-del="${g.id}">Sil</button>
        </div>
      </li>`).join("");
  }
  $("[data-gallery-input]").addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    const errBox = $("[data-gallery-error]");
    errBox.hidden = true;
    let bad = 0, done = 0;
    let sort = (state.gallery || []).reduce((m, g) => Math.max(m, g.sort || 0), 0);
    for (const file of files) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > MAX_UPLOAD_MB * 1024 * 1024) { bad++; continue; }
      try {
        toast(`Yüklənir… ${done + 1}/${files.length}`);
        const im = await prepareImage(file);
        const path = `gallery/${uid()}.${im.ext}`;
        const up = await sb.storage.from(BUCKET).upload(path, im.blob, { contentType: im.type, cacheControl: "31536000", upsert: false });
        if (up.error) throw up.error;
        const url = sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
        const ins = await sb.from("xz_gallery").insert({ url, path, sort: ++sort });
        if (ins.error) { await sb.storage.from(BUCKET).remove([path]); throw ins.error; }
        done++;
      } catch (ex) { bad++; errBox.textContent = friendlyError(ex); errBox.hidden = false; }
    }
    if (bad && errBox.hidden) { errBox.textContent = `${bad} şəkil əlavə olunmadı. Format JPG, PNG və ya WEBP olmalıdır.`; errBox.hidden = false; }
    await loadGallery();
    if (done) toast(`${done} şəkil əlavə olundu`);
  });
  $("[data-gallery-rows]").addEventListener("change", async (e) => {
    const id = e.target.dataset.gCaption;
    if (!id) return;
    const { error } = await sb.from("xz_gallery").update({ caption: e.target.value.trim() }).eq("id", id);
    toast(error ? friendlyError(error) : "Saxlandı");
  });
  $("[data-gallery-rows]").addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const list = state.gallery;
    const swap = async (i, k) => {
      const a = list[i], c = list[k];
      await Promise.all([sb.from("xz_gallery").update({ sort: c.sort }).eq("id", a.id), sb.from("xz_gallery").update({ sort: a.sort }).eq("id", c.id)]);
      await loadGallery();
    };
    if (b.dataset.gtUp !== undefined) { const i = +b.dataset.gtUp; if (list[i].sort === list[i - 1].sort) list[i].sort = list[i - 1].sort + 1; await swap(i, i - 1); }
    if (b.dataset.gtDown !== undefined) { const i = +b.dataset.gtDown; if (list[i].sort === list[i + 1].sort) list[i].sort = list[i + 1].sort - 1; await swap(i, i + 1); }
    if (b.dataset.gtDel) {
      if (!(await confirmAction("Şəkli sil", "Bu şəkil qalereyadan silinəcək. Geri qaytarmaq olmur.", "Sil"))) return;
      const g = list.find((x) => x.id === b.dataset.gtDel);
      const { error } = await sb.from("xz_gallery").delete().eq("id", g.id);
      if (error) { toast(friendlyError(error)); return; }
      if (g.path) await sb.storage.from(BUCKET).remove([g.path]);
      await loadGallery();
      toast("Şəkil silindi");
    }
  });

  (async function boot() {
    const { data } = await sb.auth.getSession();
    if (data && data.session) await enter(data.session);
    else show("login");
    sb.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") show("login"); });
  })();
})();
