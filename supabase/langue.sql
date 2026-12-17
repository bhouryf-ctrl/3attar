-- Langue de chaque utilisateur (fr = français, tn = tunisien) : l'appli l'enregistre,
-- et la fonction push s'en sert pour les textes des notifications de commande.
alter table public.profiles add column if not exists lang text not null default 'fr';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_lang_check') then
    alter table public.profiles add constraint profiles_lang_check check (lang in ('fr', 'tn'));
  end if;
end $$;
