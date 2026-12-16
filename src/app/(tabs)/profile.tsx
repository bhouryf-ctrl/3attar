import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { Button, Card, Screen, styles } from '../../components/ui';
import { useSession } from '../../lib/session';
import { supabase } from '../../lib/supabase';

export default function Profile() {
  const { session, profile, myShop } = useSession();
  const isMerchant = profile?.role === 'commercant';

  return (
    <Screen>
      <Card>
        <Text style={styles.title}>{profile?.full_name || 'Mon compte'}</Text>
        <Text style={styles.muted}>{session?.user.email}</Text>
        <Text style={[styles.muted, { marginTop: 4 }]}>{isMerchant ? 'Commerçant' : 'Client'}</Text>
      </Card>

      {isMerchant && (
        <View style={{ marginBottom: 12 }}>
          <Button
            title={myShop ? `Gérer « ${myShop.name} » (annonces, QR code)` : 'Créer ma boutique'}
            onPress={() => router.push('/my-shop')}
          />
        </View>
      )}

      <Button title="📷 Scanner le QR code d’un commerce" variant="secondary" onPress={() => router.push('/scan')} />

      <Button
        title="Se déconnecter"
        variant="ghost"
        style={{ marginTop: 24 }}
        onPress={async () => {
          await supabase.auth.signOut();
          router.replace('/login');
        }}
      />
    </Screen>
  );
}
