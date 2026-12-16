-- 3attar : notifications quand l'appli est fermée (Firebase), via la fonction Edge « push ».
-- À coller dans SQL Editor puis Run (après schema.sql et stock-commandes.sql). Relançable sans risque.

-- Événements déjà envoyés (une notification par événement). Réservé au serveur : aucune règle d'accès.
create table if not exists public.push_events (
  key text primary key,
  created_at timestamptz not null default now()
);
alter table public.push_events enable row level security;

-- Demande l'envoi à la fonction Edge (asynchrone : n'alourdit pas l'enregistrement)
create or replace function public.push_event(p_kind text, p_id uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform net.http_post(
    url := 'https://ylayadusyhmrlmoflqae.supabase.co/functions/v1/push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      -- clé publique « anon » du projet (la même que dans l'appli)
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlsYXlhZHVzeWhtcmxtb2ZscWFlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc0MTAxNjcsImV4cCI6MjExMjk4NjE2N30.oQmJmMhQxyXNWptUyJ1VGbcStL5gO35kaeAd_Uw4-4Q'
    ),
    body := jsonb_build_object('kind', p_kind, 'id', p_id)
  );
end $$;

create or replace function public.notify_announcement()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.push_event('announcement', new.id);
  return new;
end $$;

create or replace function public.notify_message()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.push_event('message', new.id);
  return new;
end $$;

create or replace function public.notify_new_order(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.push_event('order_new', p_order);
end $$;

create or replace function public.notify_order_status(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.push_event('order_status', p_order);
end $$;

-- L'ancien envoi par le service Expo n'est plus utilisé
drop function if exists public.push_send(text[], text, text, jsonb);

-- Fonctions internes : pas d'appel direct par l'API
revoke execute on function public.push_event(text, uuid) from public, anon, authenticated;
revoke execute on function public.notify_announcement() from public, anon, authenticated;
revoke execute on function public.notify_message() from public, anon, authenticated;
revoke execute on function public.notify_new_order(uuid) from public, anon, authenticated;
revoke execute on function public.notify_order_status(uuid) from public, anon, authenticated;

select 'ok' as resultat;
