(function () {
  const DEFAULTS = window.STORE || {};

  function mapSettings(s) {
    if (!s) return { ...DEFAULTS };
    return {
      ...DEFAULTS,
      name: s.name || DEFAULTS.name,
      descriptor: s.descriptor ?? DEFAULTS.descriptor,
      heroTitle: s.hero_title || DEFAULTS.heroTitle,
      heroText: s.hero_text || DEFAULTS.heroText,
      whatsapp: (s.whatsapp || DEFAULTS.whatsapp || "").replace(/\D/g, ""),
      phone: s.phone || "",
      instagram: (s.instagram || "").replace(/^@/, ""),
      address: s.address || "",
      currency: s.currency || "₼",
      deliveryFee: Number(s.delivery_fee ?? 0),
      freeDeliveryFrom: Number(s.free_delivery_from ?? 0),
      about: s.about || "",
      hours: s.hours || "",
      mapQuery: (s.map_query || "").trim(),
      info: Array.isArray(s.info) ? s.info : []
    };
  }

  function mapProduct(p) {
    const images = (Array.isArray(p.images) ? p.images : []).map((x) => x && x.url).filter(Boolean);
    return {
      id: p.id,
      name: p.name,
      description: p.description || "",
      category: p.category_id || "",
      price: Number(p.price),
      oldPrice: p.old_price != null ? Number(p.old_price) : null,
      images,
      isNew: !!p.is_new,
      inStock: p.in_stock !== false
    };
  }

  window.loadStoreData = async function () {
    const base = window.SUPABASE_URL.replace(/\/+$/, "") + "/rest/v1/";
    const headers = { apikey: window.SUPABASE_KEY, Accept: "application/json" };
    const get = async (path) => {
      const res = await fetch(base + path, { headers });
      if (!res.ok) throw new Error(`${path}: ${res.status}`);
      return res.json();
    };
    const [settings, categories, products, gallery] = await Promise.all([
      get("xz_settings?select=*&id=eq.1"),
      get("xz_categories?select=id,name,blurb,sort&order=sort.asc,name.asc"),
      get("xz_products?select=*&is_active=eq.true&order=sort.asc,created_at.desc"),
      get("xz_gallery?select=id,url,caption&order=sort.asc,created_at.desc").catch(() => [])
    ]);
    return {
      store: mapSettings(settings[0]),
      categories: categories.map((c) => ({ id: c.id, name: c.name, blurb: c.blurb || "" })),
      products: products.map(mapProduct),
      gallery
    };
  };
})();
