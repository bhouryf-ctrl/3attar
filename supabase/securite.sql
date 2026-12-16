-- 3attar : restreint l'accès aux fonctions internes (à coller dans SQL Editor, puis Run).
-- Peut être relancé sans risque. Déjà inclus à la fin de schema.sql.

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
