-- 3attar : stock des commerçants et commandes à distance.
-- À coller dans SQL Editor puis Run (après schema.sql). Peut être relancé sans risque.

-- ============ Tables ============

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  price numeric(10,3),                    -- en dinars (3 décimales : millimes), facultatif
  unit text not null default '',          -- ex. « kg », « pièce », « litre »
  quantity integer not null default 0 check (quantity >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists products_shop_idx on public.products (shop_id, name);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops on delete cascade,
  client_id uuid not null references public.profiles on delete cascade,
  status text not null default 'nouvelle'
    check (status in ('nouvelle', 'acceptee', 'prete', 'terminee', 'refusee', 'annulee')),
  mode text not null default 'retrait' check (mode in ('retrait', 'livraison')),
  address text not null default '',
  note text not null default '',
  total numeric(10,3) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_shop_idx on public.orders (shop_id, created_at desc);
create index if not exists orders_client_idx on public.orders (client_id, created_at desc);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  product_id uuid references public.products on delete set null,
  name text not null,
  unit text not null default '',
  price numeric(10,3),
  quantity integer not null check (quantity > 0)
);
create index if not exists order_items_order_idx on public.order_items (order_id);

-- ============ Sécurité (RLS) ============

alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

drop policy if exists "products read" on public.products;
create policy "products read" on public.products for select using (true);
drop policy if exists "products insert" on public.products;
create policy "products insert" on public.products for insert to authenticated with check (public.is_shop_owner(shop_id));
drop policy if exists "products update" on public.products;
create policy "products update" on public.products for update to authenticated
  using (public.is_shop_owner(shop_id)) with check (public.is_shop_owner(shop_id));
drop policy if exists "products delete" on public.products;
create policy "products delete" on public.products for delete to authenticated using (public.is_shop_owner(shop_id));

-- Commandes : lecture par le client et le commerçant. Création et changements d'état
-- passent uniquement par les fonctions place_order et set_order_status ci-dessous.
drop policy if exists "orders read" on public.orders;
create policy "orders read" on public.orders for select to authenticated
  using (client_id = auth.uid() or public.is_shop_owner(shop_id));

drop policy if exists "order items read" on public.order_items;
create policy "order items read" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id
                 and (o.client_id = auth.uid() or public.is_shop_owner(o.shop_id))));

-- ============ Passer une commande ============
-- items : [{"product_id": "...", "quantity": 2}, ...]

create or replace function public.place_order(p_shop uuid, p_items jsonb, p_mode text, p_address text, p_note text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_order uuid;
  v_item jsonb;
  v_product public.products%rowtype;
  v_qty integer;
  v_total numeric(10,3) := 0;
  v_count integer := 0;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_mode not in ('retrait', 'livraison') then raise exception 'Mode invalide'; end if;
  if p_mode = 'livraison' and coalesce(trim(p_address), '') = '' then
    raise exception 'Adresse de livraison obligatoire';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Commande vide';
  end if;

  insert into public.orders (shop_id, client_id, mode, address, note)
  values (p_shop, auth.uid(), p_mode, left(coalesce(p_address, ''), 300), left(coalesce(p_note, ''), 1000))
  returning id into v_order;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty is null or v_qty <= 0 or v_qty > 999 then raise exception 'Quantité invalide'; end if;
    select * into v_product from public.products
      where id = (v_item->>'product_id')::uuid and shop_id = p_shop;
    if not found then raise exception 'Produit introuvable dans ce commerce'; end if;
    if v_product.quantity < v_qty then
      raise exception 'Stock insuffisant pour « % » (reste %)', v_product.name, v_product.quantity;
    end if;
    insert into public.order_items (order_id, product_id, name, unit, price, quantity)
    values (v_order, v_product.id, v_product.name, v_product.unit, v_product.price, v_qty);
    v_total := v_total + coalesce(v_product.price, 0) * v_qty;
    v_count := v_count + 1;
  end loop;

  update public.orders set total = v_total where id = v_order;
  perform public.notify_new_order(v_order);
  return v_order;
end $$;

-- ============ Changer l'état d'une commande ============
-- Commerçant : nouvelle → acceptee | refusee ; acceptee → prete ; prete → terminee.
-- Client : nouvelle → annulee.
-- Le stock est retiré quand le commerçant accepte la commande.

create or replace function public.set_order_status(p_order uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare
  o public.orders%rowtype;
  is_owner boolean;
  it record;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Commande introuvable'; end if;
  is_owner := public.is_shop_owner(o.shop_id);

  if is_owner and (
       (o.status = 'nouvelle' and p_status in ('acceptee', 'refusee')) or
       (o.status = 'acceptee' and p_status in ('prete', 'refusee')) or
       (o.status = 'prete' and p_status = 'terminee')) then
    null;
  elsif o.client_id = auth.uid() and o.status = 'nouvelle' and p_status = 'annulee' then
    null;
  else
    raise exception 'Changement d''état non autorisé';
  end if;

  if p_status = 'acceptee' then
    for it in select * from public.order_items where order_id = p_order and product_id is not null loop
      update public.products
        set quantity = greatest(quantity - it.quantity, 0), updated_at = now()
        where id = it.product_id;
    end loop;
  end if;

  update public.orders set status = p_status, updated_at = now() where id = p_order;
  perform public.notify_order_status(p_order);
end $$;

-- ============ Notifications push ============

create or replace function public.notify_new_order(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
declare o record; token text;
begin
  select ord.id, ord.total, ord.mode, p.full_name as client_name, s.owner_id
    into o from public.orders ord
    join public.profiles p on p.id = ord.client_id
    join public.shops s on s.id = ord.shop_id
    where ord.id = p_order;
  select push_token into token from public.profiles where id = o.owner_id;
  perform public.push_send(array[token], '🛒 Nouvelle commande',
    coalesce(nullif(o.client_name, ''), 'Un client') ||
      case when o.mode = 'livraison' then ' (livraison)' else ' (retrait)' end,
    jsonb_build_object('orderId', p_order));
end $$;

create or replace function public.notify_order_status(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
declare o record; token text; msg text;
begin
  select ord.status, ord.client_id, s.name as shop_name, s.owner_id
    into o from public.orders ord join public.shops s on s.id = ord.shop_id
    where ord.id = p_order;
  msg := case o.status
    when 'acceptee' then 'Votre commande est acceptée ✅'
    when 'prete' then 'Votre commande est prête 🛍️'
    when 'terminee' then 'Commande terminée, merci !'
    when 'refusee' then 'Votre commande a été refusée ❌'
    when 'annulee' then 'Commande annulée par le client'
  end;
  if o.status = 'annulee' then
    select push_token into token from public.profiles where id = o.owner_id;
  else
    select push_token into token from public.profiles where id = o.client_id;
  end if;
  perform public.push_send(array[token], o.shop_name, msg, jsonb_build_object('orderId', p_order));
end $$;

-- ============ Droits sur les fonctions ============

revoke execute on function public.place_order(uuid, jsonb, text, text, text) from public, anon;
grant execute on function public.place_order(uuid, jsonb, text, text, text) to authenticated;
revoke execute on function public.set_order_status(uuid, text) from public, anon;
grant execute on function public.set_order_status(uuid, text) to authenticated;
revoke execute on function public.notify_new_order(uuid) from public, anon, authenticated;
revoke execute on function public.notify_order_status(uuid) from public, anon, authenticated;

-- ============ Temps réel ============

do $$ begin
  alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.products;
exception when duplicate_object then null; end $$;

-- ============ Produits de démonstration pour les deux commerces de test ============

insert into public.products (shop_id, name, price, unit, quantity)
select * from (values
  ('aaaaaaaa-1111-4111-8111-111111111111'::uuid, 'Lait demi-écrémé 1 L', 1.350, 'bouteille', 24),
  ('aaaaaaaa-1111-4111-8111-111111111111'::uuid, 'Œufs', 0.300, 'pièce', 120),
  ('aaaaaaaa-1111-4111-8111-111111111111'::uuid, 'Huile d''olive 1 L', 18.500, 'bouteille', 10),
  ('aaaaaaaa-1111-4111-8111-111111111111'::uuid, 'Tomates', 1.800, 'kg', 30),
  ('aaaaaaaa-1111-4111-8111-111111111111'::uuid, 'Harissa 380 g', 2.400, 'boîte', 0),
  ('aaaaaaaa-1111-4111-8111-111111111111'::uuid, 'Couscous fin 1 kg', 1.900, 'paquet', 15),
  ('bbbbbbbb-2222-4222-8222-222222222222'::uuid, 'Baguette', 0.200, 'pièce', 80),
  ('bbbbbbbb-2222-4222-8222-222222222222'::uuid, 'Pain tabouna', 0.500, 'pièce', 25),
  ('bbbbbbbb-2222-4222-8222-222222222222'::uuid, 'Croissant', 0.700, 'pièce', 30),
  ('bbbbbbbb-2222-4222-8222-222222222222'::uuid, 'Pain complet', 0.900, 'pièce', 0)
) as v(shop_id, name, price, unit, quantity)
where exists (select 1 from public.shops s where s.id = v.shop_id)
  and not exists (select 1 from public.products p where p.shop_id = v.shop_id and p.name = v.name);

select 'ok' as resultat;

-- Le commerçant peut aussi ouvrir la discussion avec un client (par ex. depuis une commande)
drop policy if exists "conv insert" on public.conversations;
create policy "conv insert" on public.conversations for insert to authenticated
  with check (client_id = auth.uid() or (public.is_shop_owner(shop_id) and exists (
    select 1 from public.orders o where o.shop_id = conversations.shop_id and o.client_id = conversations.client_id)));
