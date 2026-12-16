-- 3attar : schéma de la base Supabase
-- À coller tel quel dans Supabase > SQL Editor > New query, puis "Run".
-- Le script peut être relancé sans risque.

-- ============ Tables ============

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '',
  role text not null default 'client' check (role in ('client', 'commercant')),
  push_token text,
  created_at timestamptz not null default now()
);

create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles on delete cascade,
  name text not null,
  category text not null default 'epicerie',
  address text not null default '',
  city text not null default '',
  description text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  user_id uuid not null references public.profiles on delete cascade,
  shop_id uuid not null references public.shops on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, shop_id)
);

-- Annonces du commerçant ("Le pain est arrivé", promo, arrivage…)
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

-- Une conversation = un client + un commerce
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops on delete cascade,
  client_id uuid not null references public.profiles on delete cascade,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (shop_id, client_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations on delete cascade,
  sender_id uuid not null references public.profiles on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists announcements_shop_idx on public.announcements (shop_id, created_at desc);
create index if not exists messages_conv_idx on public.messages (conversation_id, created_at);
create index if not exists subscriptions_shop_idx on public.subscriptions (shop_id);

-- ============ Profil créé automatiquement à l'inscription ============

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    case when new.raw_user_meta_data->>'role' = 'commercant' then 'commercant' else 'client' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Met à jour la date du dernier message
create or replace function public.touch_conversation()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  return new;
end $$;

drop trigger if exists on_message_created on public.messages;
create trigger on_message_created after insert on public.messages
  for each row execute function public.touch_conversation();

-- ============ Sécurité (RLS) ============

alter table public.profiles enable row level security;
alter table public.shops enable row level security;
alter table public.subscriptions enable row level security;
alter table public.announcements enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

create or replace function public.is_shop_owner(p_shop uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.shops where id = p_shop and owner_id = auth.uid());
$$;

create or replace function public.is_conversation_member(p_conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.conversations c
    join public.shops s on s.id = c.shop_id
    where c.id = p_conv and (c.client_id = auth.uid() or s.owner_id = auth.uid())
  );
$$;

-- Profils : lisibles par les utilisateurs connectés, modifiables par leur titulaire
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated using (true);
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Commerces : visibles par tous (page du QR code), gérés par leur propriétaire commerçant
drop policy if exists "shops read" on public.shops;
create policy "shops read" on public.shops for select using (true);
drop policy if exists "shops insert" on public.shops;
create policy "shops insert" on public.shops for insert to authenticated
  with check (owner_id = auth.uid()
    and exists (select 1 from public.profiles where id = auth.uid() and role = 'commercant'));
drop policy if exists "shops update" on public.shops;
create policy "shops update" on public.shops for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "shops delete" on public.shops;
create policy "shops delete" on public.shops for delete to authenticated using (owner_id = auth.uid());

-- Abonnements : chacun gère les siens ; le commerçant voit ses abonnés
drop policy if exists "subs read" on public.subscriptions;
create policy "subs read" on public.subscriptions for select to authenticated
  using (user_id = auth.uid() or public.is_shop_owner(shop_id));
drop policy if exists "subs insert" on public.subscriptions;
create policy "subs insert" on public.subscriptions for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "subs delete" on public.subscriptions;
create policy "subs delete" on public.subscriptions for delete to authenticated using (user_id = auth.uid());

-- Annonces : visibles par tous, publiées par le commerçant
drop policy if exists "ann read" on public.announcements;
create policy "ann read" on public.announcements for select using (true);
drop policy if exists "ann insert" on public.announcements;
create policy "ann insert" on public.announcements for insert to authenticated with check (public.is_shop_owner(shop_id));
drop policy if exists "ann delete" on public.announcements;
create policy "ann delete" on public.announcements for delete to authenticated using (public.is_shop_owner(shop_id));

-- Conversations : le client et le commerçant concernés
drop policy if exists "conv read" on public.conversations;
create policy "conv read" on public.conversations for select to authenticated
  using (client_id = auth.uid() or public.is_shop_owner(shop_id));
drop policy if exists "conv insert" on public.conversations;
create policy "conv insert" on public.conversations for insert to authenticated with check (client_id = auth.uid());

-- Messages : seulement les membres de la conversation
drop policy if exists "msg read" on public.messages;
create policy "msg read" on public.messages for select to authenticated using (public.is_conversation_member(conversation_id));
drop policy if exists "msg insert" on public.messages;
create policy "msg insert" on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_conversation_member(conversation_id));

-- ============ Temps réel (chat et annonces en direct) ============

do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.announcements;
exception when duplicate_object then null; end $$;

-- ============ Notifications push (téléphone fermé) ============
-- Envoie une notification Expo aux abonnés quand une annonce est publiée,
-- et au destinataire quand un message arrive. Sans jeton enregistré, rien n'est envoyé.

create extension if not exists pg_net with schema extensions;

create or replace function public.push_send(tokens text[], title text, body text, data jsonb)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare payload jsonb;
begin
  tokens := array_remove(tokens, null);
  if tokens is null or array_length(tokens, 1) is null then return; end if;
  select jsonb_agg(jsonb_build_object('to', t, 'title', title, 'body', body, 'data', data, 'sound', 'default'))
    into payload from unnest(tokens) t;
  perform net.http_post(
    url := 'https://exp.host/--/api/v2/push/send',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := payload
  );
end $$;

create or replace function public.notify_announcement()
returns trigger language plpgsql security definer set search_path = public as $$
declare shop_name text; tokens text[];
begin
  select name into shop_name from public.shops where id = new.shop_id;
  select array_agg(p.push_token) into tokens
    from public.subscriptions s join public.profiles p on p.id = s.user_id
    where s.shop_id = new.shop_id and p.push_token is not null;
  perform public.push_send(tokens, shop_name, new.body, jsonb_build_object('shopId', new.shop_id));
  return new;
end $$;

drop trigger if exists on_announcement_push on public.announcements;
create trigger on_announcement_push after insert on public.announcements
  for each row execute function public.notify_announcement();

create or replace function public.notify_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare c record; recipient uuid; token text; sender_name text;
begin
  select conv.client_id, s.owner_id, s.name as shop_name into c
    from public.conversations conv join public.shops s on s.id = conv.shop_id
    where conv.id = new.conversation_id;
  recipient := case when new.sender_id = c.client_id then c.owner_id else c.client_id end;
  select push_token into token from public.profiles where id = recipient;
  select case when new.sender_id = c.owner_id then c.shop_name else full_name end
    into sender_name from public.profiles where id = new.sender_id;
  perform public.push_send(array[token], sender_name, new.body,
    jsonb_build_object('conversationId', new.conversation_id));
  return new;
end $$;

drop trigger if exists on_message_push on public.messages;
create trigger on_message_push after insert on public.messages
  for each row execute function public.notify_message();

-- ============ Accès aux fonctions ============
-- Fonctions internes (déclencheurs, envoi des push) : personne ne doit pouvoir les appeler par l'API
revoke execute on function public.push_send(text[], text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.touch_conversation() from public, anon, authenticated;
revoke execute on function public.notify_announcement() from public, anon, authenticated;
revoke execute on function public.notify_message() from public, anon, authenticated;
-- Fonctions utilisées par les règles d'accès : seulement pour les utilisateurs connectés
revoke execute on function public.is_shop_owner(uuid) from public, anon;
revoke execute on function public.is_conversation_member(uuid) from public, anon;
grant execute on function public.is_shop_owner(uuid) to authenticated;
grant execute on function public.is_conversation_member(uuid) to authenticated;
