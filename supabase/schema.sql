create schema if not exists private;
grant usage on schema private to anon, authenticated;

create table if not exists public.xz_admins (
  email text primary key
);
alter table public.xz_admins enable row level security;

create or replace function private.xz_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.xz_admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function private.xz_is_admin() from public;
grant execute on function private.xz_is_admin() to anon, authenticated;

create table if not exists public.xz_settings (
  id int primary key default 1 check (id = 1),
  name text not null default 'Xəzər',
  descriptor text not null default 'Foto Video Studiası',
  hero_title text not null default 'Xatirələrin üçün hər şey bir yerdə',
  hero_text text not null default 'Çərçivələr, flash kartlar, disklər, printer rəngləri və albomlar. Seç, səbətə at, sifarişi WhatsApp ilə göndər.',
  whatsapp text not null default '994557650828',
  phone text not null default '+994 55 765 08 28',
  instagram text not null default '',
  address text not null default '',
  currency text not null default '₼',
  delivery_fee numeric(10,2) not null default 0,
  free_delivery_from numeric(10,2) not null default 0,
  info jsonb not null default '[
    {"title":"Sifariş","text":"Səbətə at, sifarişi WhatsApp ilə göndər. Biz təsdiqləyib sənə yazırıq."},
    {"title":"Çatdırılma","text":"Sifarişi təsdiqlədikdən sonra ünvana çatdırırıq."},
    {"title":"Ödəniş","text":"Məhsulu təhvil alanda nağd və ya kartla ödəyirsən."}
  ]'::jsonb,
  about text not null default '',
  hours text not null default '',
  map_query text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.xz_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.xz_categories (
  id text primary key,
  name text not null,
  blurb text not null default '',
  sort int not null default 0
);

create table if not exists public.xz_products (
  id uuid primary key default gen_random_uuid(),
  category_id text references public.xz_categories(id) on delete set null,
  name text not null,
  description text not null default '',
  price numeric(10,2) not null check (price >= 0),
  old_price numeric(10,2) check (old_price is null or old_price >= 0),
  images jsonb not null default '[]'::jsonb,
  is_new boolean not null default false,
  is_active boolean not null default true,
  in_stock boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists xz_products_category_idx on public.xz_products (category_id);

create table if not exists public.xz_gallery (
  id uuid primary key default gen_random_uuid(),
  url text not null,
  path text,
  caption text not null default '',
  sort int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.xz_settings enable row level security;
alter table public.xz_categories enable row level security;
alter table public.xz_products enable row level security;
alter table public.xz_gallery enable row level security;

drop policy if exists "xz admin ozunu gorur" on public.xz_admins;
create policy "xz admin ozunu gorur" on public.xz_admins for select to authenticated using (private.xz_is_admin());

drop policy if exists "xz settings oxu" on public.xz_settings;
create policy "xz settings oxu" on public.xz_settings for select to anon, authenticated using (true);
drop policy if exists "xz settings yaz" on public.xz_settings;
create policy "xz settings yaz" on public.xz_settings for update to authenticated using (private.xz_is_admin()) with check (private.xz_is_admin());

drop policy if exists "xz categories oxu" on public.xz_categories;
create policy "xz categories oxu" on public.xz_categories for select to anon, authenticated using (true);
drop policy if exists "xz categories yaz" on public.xz_categories;
create policy "xz categories yaz" on public.xz_categories for all to authenticated using (private.xz_is_admin()) with check (private.xz_is_admin());

drop policy if exists "xz products oxu" on public.xz_products;
create policy "xz products oxu" on public.xz_products for select to anon, authenticated using (is_active or private.xz_is_admin());
drop policy if exists "xz products yaz" on public.xz_products;
create policy "xz products yaz" on public.xz_products for all to authenticated using (private.xz_is_admin()) with check (private.xz_is_admin());

drop policy if exists "xz_gallery read" on public.xz_gallery;
create policy "xz_gallery read" on public.xz_gallery for select using (true);
drop policy if exists "xz_gallery admin write" on public.xz_gallery;
create policy "xz_gallery admin write" on public.xz_gallery for all to authenticated using (private.xz_is_admin()) with check (private.xz_is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('xezer-images', 'xezer-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "xz sekil yukle" on storage.objects;
create policy "xz sekil yukle" on storage.objects for insert to authenticated with check (bucket_id = 'xezer-images' and private.xz_is_admin());
drop policy if exists "xz sekil deyis" on storage.objects;
create policy "xz sekil deyis" on storage.objects for update to authenticated using (bucket_id = 'xezer-images' and private.xz_is_admin());
drop policy if exists "xz sekil sil" on storage.objects;
create policy "xz sekil sil" on storage.objects for delete to authenticated using (bucket_id = 'xezer-images' and private.xz_is_admin());

insert into public.xz_categories (id, name, blurb, sort) values
  ('cerceveler', 'Çərçivələr', 'Şəkillərin üçün taxta, metal və qızılı çərçivələr.', 1),
  ('flash-kartlar', 'Flash kartlar', 'Foto və video üçün sürətli yaddaş kartları.', 2),
  ('diskler', 'Disklər', 'Boş CD və DVD disklər, qeyd üçün hazır.', 3),
  ('printer-rengleri', 'Printer rəngləri', 'Çap üçün orijinal və uyğun rənglər.', 4),
  ('albomlar', 'Albomlar', 'Toy, ailə və uşaq xatirələri üçün albomlar.', 5),
  ('disk-qutulari', 'Disk qutuları', 'CD və DVD diskləriniz üçün qutular və zərflər.', 6),
  ('foto-kagizlar', 'Foto kağızlar', '10×15, 13×18, A4 ölçülərdə; 140, 180, 230 qram və digər növlər.', 7),
  ('microdrive', 'Yaddaş kartları', 'Fotoaparat və videokameralar üçün yaddaş kartları.', 8),
  ('batareya-ve-adapterler', 'Batareya və adapterlər', '', 9)
on conflict (id) do nothing;
