import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { Button, Card, Screen, styles } from '../../components/ui';
import { useSession } from '../../lib/session';
import { supabase } from '../../lib/supabase';
import { LangPicker } from '../../components/LangPicker';
import { t } from '../../lib/i18n';

export default function Profile() {
  const { session, profile, myShop } = useSession();
  const isMerchant = profile?.role === 'commercant';

  return (
    <Screen>
      <Card>
        <Text style={styles.title}>{profile?.full_name || t('Mon compte')}</Text>
        <Text style={styles.muted}>{session?.user.email}</Text>
        <Text style={[styles.muted, { marginTop: 4 }]}>{isMerchant ? t('Commerçant') : t('Client')}</Text>
      </Card>

      {isMerchant && (
        <View style={{ marginBottom: 12 }}>
          <Button
            title={myShop ? t('Gérer « {name} » (annonces, QR code)', { name: myShop.name }) : t('Créer ma boutique')}
            onPress={() => router.push('/my-shop')}
          />
        </View>
      )}

      <Button title={t('📷 Scanner le QR code d’un commerce')} variant="secondary" onPress={() => router.push('/scan')} />

      <Card style={{ marginTop: 16 }}>
        <Text style={[styles.label, { marginBottom: 8 }]}>{t('Langue')}</Text>
        <LangPicker />
      </Card>

      <Button
        title={t('Se déconnecter')}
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
