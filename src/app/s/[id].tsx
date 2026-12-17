import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { Button, Loading, Screen, styles } from '../../components/ui';
import { useSession } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { t } from '../../lib/i18n';

/**
 * Lien du QR code d'un commerce : abonne directement l'utilisateur connecté
 * (après connexion ou inscription s'il ne l'est pas), puis ouvre la page du commerce.
 */
export default function JoinShop() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, loading } = useSession();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading || !session || !id) return;
    (async () => {
      const { data: shop } = await supabase.from('shops').select('id').eq('id', id).maybeSingle();
      if (!shop) {
        setError(t('Ce QR code ne correspond à aucun commerce.'));
        return;
      }
      const { error } = await supabase
        .from('subscriptions')
        .upsert({ shop_id: id, user_id: session.user.id }, { onConflict: 'user_id,shop_id', ignoreDuplicates: true });
      if (error) setError(error.message);
      else router.replace(`/shop/${id}`);
    })();
  }, [id, session, loading]);

  if (loading) return <Loading />;
  if (!session) return <Redirect href={{ pathname: '/login', params: { next: `/s/${id}` } }} />;
  if (error)
    return (
      <Screen>
        <Text style={styles.body}>{error}</Text>
        <Button title={t('Retour à l’accueil')} style={{ marginTop: 16 }} onPress={() => router.replace('/(tabs)')} />
      </Screen>
    );
  return <Loading />;
}
