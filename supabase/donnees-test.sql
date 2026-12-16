-- 3attar : deux comptes commerçants de test, avec leur boutique et quelques annonces.
-- À coller dans SQL Editor puis Run. Peut être relancé sans risque (rien n'est créé deux fois).
--   epicerie@3attar.test     / 3attar2026  → Épicerie Ben Salah
--   boulangerie@3attar.test  / 3attar2026  → Boulangerie El Amal

create extension if not exists pgcrypto with schema extensions;

do $$
declare
  u record;
begin
  for u in
    select * from (values
      ('11111111-1111-4111-8111-111111111111'::uuid, 'epicerie@3attar.test', 'Épicerie Ben Salah'),
      ('22222222-2222-4222-8222-222222222222'::uuid, 'boulangerie@3attar.test', 'Boulangerie El Amal')
    ) as t(id, email, full_name)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
      extensions.crypt('3attar2026', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', u.full_name, 'role', 'commercant'),
      now(), now(), '', '', '', ''
    ) on conflict (id) do nothing;

    insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values (
      gen_random_uuid(), u.id, u.id::text, 'email',
      jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
      now(), now(), now()
    ) on conflict do nothing;
  end loop;
end $$;

-- Le profil est normalement créé par le déclencheur ; on s'assure qu'il existe bien en commerçant
insert into public.profiles (id, full_name, role) values
  ('11111111-1111-4111-8111-111111111111', 'Épicerie Ben Salah', 'commercant'),
  ('22222222-2222-4222-8222-222222222222', 'Boulangerie El Amal', 'commercant')
on conflict (id) do update set role = 'commercant';

insert into public.shops (id, owner_id, name, category, address, city, description) values
  ('aaaaaaaa-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111',
   'Épicerie Ben Salah', 'epicerie', 'Rue de Marseille', 'Tunis',
   'Épicerie du quartier : produits frais, lait, conserves, produits d’entretien. Ouvert 7h–22h.'),
  ('bbbbbbbb-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222',
   'Boulangerie El Amal', 'boulangerie', 'Avenue Habib Bourguiba', 'Tunis',
   'Pain chaud matin et soir, baguettes, tabouna, viennoiseries.')
on conflict (id) do nothing;

insert into public.announcements (shop_id, body, created_at)
select * from (values
  ('aaaaaaaa-1111-4111-8111-111111111111'::uuid, '🥛 Le lait est arrivé', now() - interval '3 hours'),
  ('aaaaaaaa-1111-4111-8111-111111111111'::uuid, '🍅 Arrivage de légumes frais', now() - interval '1 hour'),
  ('bbbbbbbb-2222-4222-8222-222222222222'::uuid, '🥖 Le pain est arrivé !', now() - interval '30 minutes')
) as a(shop_id, body, created_at)
where not exists (select 1 from public.announcements x where x.shop_id = a.shop_id and x.body = a.body);

select p.full_name, u.email, s.name as boutique
from public.profiles p join auth.users u on u.id = p.id left join public.shops s on s.owner_id = p.id
where p.role = 'commercant';
