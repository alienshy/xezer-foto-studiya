window.SUPABASE_URL = "https://cutaudohdznqemigbazu.supabase.co";
window.SUPABASE_KEY = "sb_publishable_y0pWny5zLqSuvcJHzZtyGg_kMBYt2Uq";

window.STORE = {
  name: "Xəzər",
  descriptor: "Foto Video Studiası",
  heroTitle: "Xatirələrin üçün hər şey bir yerdə",
  heroText: "Çərçivələr, flash kartlar, disklər, printer rəngləri və albomlar. Seç, səbətə at, sifarişi WhatsApp ilə göndər.",
  whatsapp: "994557650828",
  phone: "+994 55 765 08 28",
  instagram: "",
  address: "",
  currency: "₼",
  deliveryFee: 0,
  freeDeliveryFrom: 0,
  info: []
};

window.isSupabaseConfigured = function () {
  return /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(window.SUPABASE_URL || "") && !!window.SUPABASE_KEY;
};
